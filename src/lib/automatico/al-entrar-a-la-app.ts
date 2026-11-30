import 'server-only';

import { readData, writeData } from '@/lib/data-service';
import { marcarCorrida } from '@/lib/automatico/tareas-automaticas';
import { getUruguayParts, hoyEnUruguay } from '@/lib/utils';
import {
  intentarAdquirirLock,
  liberarLock,
  renovarLock,
  type OrigenDisparo,
} from '@/lib/automatico/control-concurrencia';

/**
 * Las tareas que se ponen al dia desatendidas (despertador, visitas publicas o ingreso a la app).
 *
 * **Por que existe.** Las tareas automaticas necesitan que algo de afuera las
 * llame a cierta hora. Con el despertador en Google Cloud Functions y la red de seguridad
 * en las visitas de la web publica, la app corre sola sin depender de que nadie entre.
 *
 * ## Lo que NO entra aca, y es a proposito
 *
 * **Nada de esto le manda un mensaje a nadie.** Los recordatorios de cuota
 * **preparan** la lista de a quien reclamarle y la dejan en la bandeja de salida;
 * el mensaje sale cuando una persona lo toca, desde su propio WhatsApp. El dueno
 * usa su WhatsApp personal: **ningun bot contesta ni escribe solo**, y eso no
 * cambia.
 *
 * ## Por que es seguro repetirlas
 *
 * - El guardado de metricas **no guarda dos veces el mismo dia**.
 * - Los posteos programados sacan **solo los que ya vencieron**, con tope de tres
 *   por corrida.
 * - Las notas del blog respetan el intervalo de cadencia (1 nota cada 2 dias).
 * - **El candado de concurrencia se toma ANTES de trabajar**: si dos llamadas llegan
 *   a la vez, la segunda se retira inmediatamente sin duplicar trabajo ni gasto.
 */

const ESTADO_FILE = 'tareas-al-entrar-estado.json';

/** Cada cuanto se vuelve a intentar cada tarea, en milisegundos. */
const CADA_CUANTO = {
  metricas: 24 * 60 * 60 * 1000,
  posteos: 15 * 60 * 1000,
  blog: 48 * 60 * 60 * 1000,
  blog_mensual: 24 * 60 * 60 * 1000,
  recordatorios: 24 * 60 * 60 * 1000,
  posicionamiento: 24 * 60 * 60 * 1000,
  fiestas_vigilante: 24 * 60 * 60 * 1000,
  prospectos_seguimiento: 24 * 60 * 60 * 1000,
  avisos_cliente: 24 * 60 * 60 * 1000,
  recordar_invitacion: 24 * 60 * 60 * 1000,
  recordatorio_invitados: 24 * 60 * 60 * 1000,
  asistente_proactivo: 60 * 60 * 1000,
  muestra_auditor: 60 * 60 * 1000,
  clasificar_galeria_ia: 6 * 60 * 60 * 1000,
  empezar_2027: 24 * 60 * 60 * 1000,
  limpiar_pruebas: 24 * 60 * 60 * 1000,
} as const;

export type NombreDeTarea = keyof typeof CADA_CUANTO;

const MAPA_CRON_IDS: Record<NombreDeTarea, string> = {
  metricas: 'metricas-de-redes',
  posteos: 'publicar-programados',
  blog: 'generate-blog-post',
  blog_mensual: 'blog-suscriptores-mensual',
  recordatorios: 'recordatorios-de-pago',
  posicionamiento: 'posicionamiento-diario',
  fiestas_vigilante: 'fiesta-proxima-revision',
  prospectos_seguimiento: 'prospectos-seguimiento',
  avisos_cliente: 'avisos-al-cliente',
  recordar_invitacion: 'recordar-invitacion-no-abierta',
  recordatorio_invitados: 'recordatorio-a-los-invitados',
  asistente_proactivo: 'asistente-proactivo',
  muestra_auditor: 'fiesta-muestra-auditor',
  clasificar_galeria_ia: 'clasificar-galeria-ia',
  empezar_2027: 'empezar-2027',
  limpiar_pruebas: 'limpiar-pruebas',
};

interface EstadoDeTareas {
  /** Última vez que la tarea SALIÓ BIEN. */
  ultimaCorrida?: Partial<Record<NombreDeTarea, string>>;
  /** Último intento que falló, con qué. Frena el reintento una hora sin tocar `ultimaCorrida`. */
  ultimoFallo?: Partial<Record<NombreDeTarea, { fecha: string; error: string }>>;
}

/** Después de un fallo se reintenta a la hora, no al día siguiente (auditoría 66, AUTO02). */
const ESPERA_TRAS_FALLO_MS = 60 * 60 * 1000;

export interface ResultadoAlEntrar {
  corrio: NombreDeTarea[];
  omitidas: NombreDeTarea[];
  fallaron: Array<{ tarea: NombreDeTarea; error: string }>;
  omitidoPorConcurrencia?: boolean;
}

function leTocaCorrer(ultima: string | undefined, cadaCuantoMs: number, ahoraMs: number): boolean {
  if (!ultima) return true;
  const anterior = new Date(ultima).getTime();
  if (!Number.isFinite(anterior)) return true;
  return ahoraMs - anterior >= cadaCuantoMs;
}

function enHorarioRecordatoriosUruguay(ahora: Date): boolean {
  const fechaUy = hoyEnUruguay(ahora);
  if (!fechaUy) return false;
  const horaUy = getUruguayParts(ahora).hour % 24;
  return horaUy >= 9 && horaUy < 21;
}

/**
 * Corre las partes de una tarea juntas y dice la verdad sobre cómo salieron (Codex, auditoría 66,
 * AUTO02). Antes cada parte tragaba su error (`.catch(() => null)`) y la tarea quedada anotada como
 * corrida con las cuatro partes caídas; el reintento se postergaba 24 horas. Ahora corren todas,
 * y si alguna tiró o contestó `success: false`, la tarea entera se anota como fallida con cuáles.
 */
export function esFalla(valor: unknown): { fallo: boolean; motivo?: string } {
  if (!valor || typeof valor !== 'object') return { fallo: false };
  const v = valor as Record<string, any>;
  if (v.lecturaFallida === true || v.estado === 'error') return { fallo: true, motivo: v.error || v.motivo || 'Lectura fallida desde la base' };
  if (v.success === false) return { fallo: true, motivo: v.error || 'success: false' };
  if (v.ok === false) return { fallo: true, motivo: v.error || (Array.isArray(v.errores) && v.errores.length > 0 ? v.errores.join(', ') : 'ok: false') };
  if (v.corrio === false) return { fallo: true, motivo: v.motivo || 'corrio: false' };
  if (v.error && typeof v.error === 'string' && v.error.trim().length > 0) return { fallo: true, motivo: v.error };
  if (Array.isArray(v.agentesFallidos) && v.agentesFallidos.length > 0) {
    return {
      fallo: true,
      motivo: Array.isArray(v.errores) && v.errores.length > 0
        ? v.errores.join(', ')
        : `Agentes fallidos: ${v.agentesFallidos.join(', ')}`,
    };
  }
  if (Array.isArray(v.errores) && v.errores.length > 0) return { fallo: true, motivo: v.errores.join(', ') };
  if (Array.isArray(v.fallados) && v.fallados.length > 0) return { fallo: true, motivo: v.fallados.map((f: any) => f?.error || f?.id || 'fallo').join(', ') };
  if (typeof v.reservasFallidas === 'number' && v.reservasFallidas > 0) return { fallo: true, motivo: `${v.reservasFallidas} reservas fallidas` };
  if (Array.isArray(v.reservasFallidas) && v.reservasFallidas.length > 0) return { fallo: true, motivo: `${v.reservasFallidas.length} reservas fallidas` };
  if (v.seoError && typeof v.seoError === 'string' && v.seoError.trim().length > 0) return { fallo: true, motivo: v.seoError };
  if (v.seoSucceeded === false) return { fallo: true, motivo: v.seoError || 'seoSucceeded: false' };
  if (Array.isArray(valor)) {
    const elementosFallidos = valor
      .map((item) => ({ item, check: esFalla(item) }))
      .filter((entry) => entry.check.fallo);
    if (elementosFallidos.length > 0) {
      return {
        fallo: true,
        motivo: elementosFallidos
          .map((entry) => entry.check.motivo || (entry.item as any)?.agenteId || 'fallo')
          .join(', '),
      };
    }
  }
  return { fallo: false };
}

export async function todasSalieron(partes: Record<string, () => Promise<unknown>>): Promise<unknown[]> {
  const nombres = Object.keys(partes);
  const resultados = await Promise.allSettled(nombres.map((n) => partes[n]()));
  const fallaron: string[] = [];
  resultados.forEach((r, i) => {
    const nombre = nombres[i];
    if (r.status === 'rejected') {
      fallaron.push(`${nombre} (${r.reason?.message || 'error desconocido'})`);
    } else {
      const check = esFalla(r.value);
      if (check.fallo) {
        fallaron.push(`${nombre} (${check.motivo || 'falló'})`);
      }
    }
  });
  if (fallaron.length > 0) {
    throw new Error(`No salió: ${fallaron.join(', ')}.`);
  }
  return resultados.map((r) => (r as PromiseFulfilledResult<unknown>).value);
}

/**
 * Pone al dia lo que este vencido.
 * Protegido con candado atómico para que múltiples visitas o llamadas concurrentes
 * ejecuten una sola vez.
 *
 * **Nunca tira un error hacia afuera**: si una tarea falla, se anota y se sigue
 * con la otra. Que falle poner al dia una metrica no puede romperle la pantalla a
 * nadie.
 */
export async function ponerAlDiaAlEntrar(
  ahora: Date = new Date(),
  origen: OrigenDisparo = 'app',
  opciones?: { soloLasQueNoMandan?: boolean },
): Promise<ResultadoAlEntrar> {
  const lockAdquirido = await intentarAdquirirLock(origen);
  if (!lockAdquirido) {
    return {
      corrio: [],
      omitidas: [],
      fallaron: [],
      omitidoPorConcurrencia: true,
    };
  }

  // Un trabajo largo renueva el candado cada minuto, para que no venza mientras sigue corriendo.
  const renovacion = setInterval(() => { void renovarLock(lockAdquirido); }, 60_000);
  try {
    const ahoraMs = ahora.getTime();
    const estado = await readData<EstadoDeTareas>(ESTADO_FILE, {});
    const ultimaCorrida = { ...(estado.ultimaCorrida || {}) };
    const ultimoFallo = { ...(estado.ultimoFallo || {}) };

    const resultado: ResultadoAlEntrar = { corrio: [], omitidas: [], fallaron: [] };

    const tareas: Array<{
      nombre: NombreDeTarea;
      correr: () => Promise<unknown>;
    }> = [
      {
        nombre: 'metricas',
        correr: async () => {
          const { guardarMetricasDelDia } = await import('@/lib/presencia-digital/guardado-diario');
          const { syncCommentsFromNetworks } = await import('@/lib/social-media/comments-backfill');
          return todasSalieron({
            'métricas del día': () => guardarMetricasDelDia(),
            'comentarios de las redes': () => syncCommentsFromNetworks(),
          });
        },
      },
      {
        nombre: 'posteos',
        correr: async () => {
          const { procesarPosteosProgramados } = await import('@/lib/presencia-digital/publicador');
          return procesarPosteosProgramados();
        },
      },
      {
        nombre: 'blog',
        correr: async () => {
          const { readData: readDataBlog } = await import('@/lib/data-service');
          const posts = await readDataBlog<any[]>('blog-posts.json', []);
          let ultimaFechaMs = 0;
          if (posts && posts.length > 0) {
            const fechas = posts
              .map((p: any) => (p.publishedAt ? new Date(p.publishedAt).getTime() : 0))
              .filter((t: number) => !Number.isNaN(t) && t > 0);
            ultimaFechaMs = fechas.length > 0 ? Math.max(...fechas) : 0;
            if (ultimaFechaMs > 0) {
              const diffMs = ahora.getTime() - ultimaFechaMs;
              if (diffMs > 4 * 24 * 60 * 60 * 1000) {
                const diasSinNota = Math.floor(diffMs / (24 * 60 * 60 * 1000));
                const { createNotification } = await import('@/lib/notifications/create-notification');
                // no-mira-el-resultado: es un aviso informativo; si no sale, vuelve a intentarse la próxima vez.
                await createNotification({
                  titulo: 'Blog sin publicaciones recientes',
                  mensaje: `Hace ${diasSinNota} días que no se publica una nueva nota en el blog.`,
                  tipo: 'aviso',
                  rolDestino: 'admin',
                  href: '/settings/contenido-publico',
                  icono: 'FileText',
                }).catch(() => null);
              }
            }
          }

          const cantPostsAntes = posts?.length ?? 0;
          const tocabaPorAntiguedad = ultimaFechaMs > 0 && ahora.getTime() - ultimaFechaMs > 48 * 60 * 60 * 1000;

          const { runMarketingAutomation } = await import('@/lib/marketing-automation');
          const res = await runMarketingAutomation({
            includeInstagram: false,
            includeRecontacto: false,
            ...(tocabaPorAntiguedad || cantPostsAntes === 0 ? { force: true } : {}),
          });
          if ((res as any)?.seoError || (res as any)?.seoSucceeded === false) {
            throw new Error((res as any)?.seoError || (res as any)?.motivo || (res as any)?.error || 'No se pudo publicar la nota del blog.');
          }
          if ((res as any)?.skipped === true) {
            return res;
          }

          const debeVerificarNotaNueva = tocabaPorAntiguedad || (res as any)?.ranSeo === true;
          if (debeVerificarNotaNueva) {
            const postsDespues = await readDataBlog<any[]>('blog-posts.json', []);
            const fechasDespues = (postsDespues || [])
              .map((p: any) => (p.publishedAt ? new Date(p.publishedAt).getTime() : 0))
              .filter((t: number) => !Number.isNaN(t) && t > 0);
            const nuevaMaxFecha = fechasDespues.length > 0 ? Math.max(...fechasDespues) : 0;
            const seAgregoNota = (postsDespues?.length ?? 0) > cantPostsAntes || nuevaMaxFecha > ultimaFechaMs;

            if (!seAgregoNota) {
              const motivo = (res as any)?.seoError || (res as any)?.motivo || (res as any)?.error || 'no se publicó ninguna nota';
              throw new Error(motivo);
            }
          }

          return res;
        },
      },
      {
        nombre: 'blog_mensual',
        correr: async () => {
          const { enviarResumenMensualBlogASuscriptores } = await import('@/lib/blog/suscriptores');
          return enviarResumenMensualBlogASuscriptores();
        },
      },
      {
        nombre: 'recordatorios',
        correr: async () => {
          const { ejecutarEscaneoDeRecordatorios } = await import('@/app/actions/invoices');
          const { checkAndCreateReunionReminders } = await import('@/app/actions/notifications');
          const { WHATSAPP_AUTOMATION_INTERNAL_TOKEN } = await import('@/lib/whatsapp/internal-token');
          return todasSalieron({
            'recordatorios de cuotas': () => ejecutarEscaneoDeRecordatorios(WHATSAPP_AUTOMATION_INTERNAL_TOKEN),
            'avisos de reuniones': () => checkAndCreateReunionReminders(WHATSAPP_AUTOMATION_INTERNAL_TOKEN),
          });
        },
      },
      {
        nombre: 'posicionamiento',
        correr: async () => {
          const { ejecutarRevisionPosicionamiento } = await import('@/lib/automatico/posicionamiento-diario');
          return ejecutarRevisionPosicionamiento(ahora, origen);
        },
      },
      {
        nombre: 'fiestas_vigilante',
        correr: async () => {
          const { ejecutarVigilanteFiestas } = await import('@/lib/agentes/motor-agentes');
          return ejecutarVigilanteFiestas(ahora);
        },
      },
      {
        nombre: 'prospectos_seguimiento',
        correr: async () => {
          const { ejecutarPerseguidorPresupuestos } = await import('@/lib/agentes/motor-agentes');
          return ejecutarPerseguidorPresupuestos(ahora);
        },
      },
      {
        nombre: 'avisos_cliente',
        correr: async () => {
          const { correrTareaAvisosAlCliente } = await import('@/lib/whatsapp/avisos-al-cliente');
          return correrTareaAvisosAlCliente();
        },
      },
      {
        nombre: 'recordatorio_invitados',
        correr: async () => {
          const { correrTareaRecordatorioInvitados } = await import('@/lib/invitaciones/recordatorio-invitados');
          return correrTareaRecordatorioInvitados();
        },
      },
      {
        nombre: 'recordar_invitacion',
        correr: async () => {
          const { correrTareaRecordarInvitacionNoAbierta } = await import('@/lib/invitaciones/recordatorio-no-abiertas');
          return correrTareaRecordarInvitacionNoAbierta(ahora);
        },
      },
      {
        nombre: 'asistente_proactivo',
        correr: async () => {
          const { ejecutarAgentesAutonomos } = await import('@/lib/agentes/motor-agentes');
          return ejecutarAgentesAutonomos(ahora);
        },
      },
      {
        nombre: 'muestra_auditor',
        correr: async () => {
          const { esSesionDeSoloLectura } = await import('@/lib/auth/solo-lectura');
          if (await esSesionDeSoloLectura()) {
            return { omitido: 'auditor_no_escribe' };
          }
          const { readData: readFiestas, writeData: writeFiestas } = await import('@/lib/data-service');
          const fiestas = await readFiestas<any[]>('fiestas.json', []);
          const idMuestra = 'fiesta_muestra_auditor';
          const existe = fiestas.some((f) => f.id === idMuestra);
          if (!existe) {
            const { buildAkDemoFiesta } = await import('@/lib/experience-ak/demo-fiesta-factory');
            const demo = buildAkDemoFiesta('xv');
            demo.id = idMuestra;
            demo.esMuestra = true;
            const fechaFutura = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
            demo.configuracion.fechaEvento = fechaFutura;
            demo.clientPortalSettings = {
              ...(demo.clientPortalSettings || {}),
              enabled: true,
              accessKey: 'muestra-auditor-key-fija',
            } as any;
            if (Array.isArray(demo.invitados)) {
              demo.invitados = demo.invitados.map((inv: any, idx: number) => ({
                ...inv,
                guestAccessToken: inv.guestAccessToken || `token-muestra-${idx + 1}`,
              }));
            }
            fiestas.push(demo);
            await writeFiestas('fiestas.json', fiestas);
            return { creada: idMuestra };
          }
          return { yaExiste: true };
        },
      },
      {
        nombre: 'clasificar_galeria_ia',
        correr: async () => {
          const { esSesionDeSoloLectura } = await import('@/lib/auth/solo-lectura');
          if (await esSesionDeSoloLectura()) {
            return { omitido: 'auditor_no_escribe' };
          }
          const { clasificarPendientesGaleriaIA } = await import('@/lib/automatico/clasificar-galeria-ia');
          return clasificarPendientesGaleriaIA({ ahora });
        },
      },
      {
        nombre: 'empezar_2027',
        correr: async () => {
          const { correrMigracionEmpezar2027 } = await import('@/lib/automatico/empezar-2027');
          return correrMigracionEmpezar2027({ ahora });
        },
      },
      {
        nombre: 'limpiar_pruebas',
        correr: async () => {
          const { correrLimpiezaDePruebas } = await import('@/lib/automatico/limpiar-pruebas');
          return correrLimpiezaDePruebas({ ahora });
        },
      },
    ];

    const soloLasQueNoMandan = Boolean(opciones?.soloLasQueNoMandan);
    const TAREAS_QUE_MANDAN_O_BORRAN = new Set<NombreDeTarea>([
      'avisos_cliente',
      'recordatorio_invitados',
      'recordar_invitacion',
      'blog_mensual',
      'empezar_2027',
      'limpiar_pruebas',
    ]);

    if (!soloLasQueNoMandan) {
      const { correrSincronizacionCuotasPagosUnaVez } = await import('@/lib/automatico/sincronizar-cuotas-pagos');
      await correrSincronizacionCuotasPagosUnaVez().catch(() => null);
    }

    for (const tarea of tareas) {
      if (soloLasQueNoMandan && TAREAS_QUE_MANDAN_O_BORRAN.has(tarea.nombre)) {
        resultado.omitidas.push(tarea.nombre);
        continue;
      }
      if (
        (tarea.nombre === 'recordatorio_invitados' || tarea.nombre === 'recordar_invitacion') &&
        !enHorarioRecordatoriosUruguay(ahora)
      ) {
        resultado.omitidas.push(tarea.nombre);
        continue;
      }
      if (tarea.nombre === 'empezar_2027' || tarea.nombre === 'limpiar_pruebas') {
        const { verifySession } = await import('@/lib/auth/session-token');
        const { esSesionDeAuditor, esSesionDeSoloLectura } = await import('@/lib/auth/solo-lectura');
        const { perfilDe } = await import('@/lib/auth/perfiles');
        const sesion = await verifySession().catch(() => ({ success: false as const }));
        const user = (sesion as any)?.user;
        const esDueno =
          sesion.success &&
          Boolean(user) &&
          perfilDe(user) === 'dueno' &&
          user.perfil !== 'auditor' &&
          user.role !== 'auditor' &&
          !(await esSesionDeAuditor()) &&
          !(await esSesionDeSoloLectura());
        if (!esDueno) {
          resultado.omitidas.push(tarea.nombre);
          continue;
        }
      }
      const fallo = ultimoFallo[tarea.nombre];
      const falloReciente = fallo && ahoraMs - new Date(fallo.fecha).getTime() < ESPERA_TRAS_FALLO_MS;
      if (falloReciente || !leTocaCorrer(ultimaCorrida[tarea.nombre], CADA_CUANTO[tarea.nombre], ahoraMs)) {
        resultado.omitidas.push(tarea.nombre);
        continue;
      }

      try {
        const res = await tarea.correr();
        const check = esFalla(res);
        if (check.fallo) {
          throw new Error(check.motivo || 'No se pudo completar la tarea.');
        }
        if (res && typeof res === 'object' && (res as { skipped?: unknown }).skipped === true) {
          resultado.omitidas.push(tarea.nombre);
          continue;
        }
        ultimaCorrida[tarea.nombre] = ahora.toISOString();
        delete ultimoFallo[tarea.nombre];
        resultado.corrio.push(tarea.nombre);
        await marcarCorrida(MAPA_CRON_IDS[tarea.nombre], ahora, origen);
      } catch (error: any) {
        const mensaje = error?.message || 'No se pudo completar la tarea.';
        ultimoFallo[tarea.nombre] = { fecha: ahora.toISOString(), error: mensaje };
        resultado.fallaron.push({ tarea: tarea.nombre, error: mensaje });
      }
    }

    if (resultado.corrio.length > 0 || resultado.fallaron.length > 0) {
      const { mutarDocumentoConTransaccion } = await import('@/lib/generic-json-store');
      const corridasNuevas = new Set<string>(resultado.corrio);
      const fallosNuevos = new Map<string, { fecha: string; error: string }>();
      for (const fallo of resultado.fallaron) {
        if (ultimoFallo[fallo.tarea]) {
          fallosNuevos.set(fallo.tarea, ultimoFallo[fallo.tarea]!);
        }
      }
      await mutarDocumentoConTransaccion<{ ultimaCorrida?: typeof ultimaCorrida; ultimoFallo?: typeof ultimoFallo }>(
        ESTADO_FILE,
        {},
        (actual) => {
          const baseCorrida = { ...(actual?.ultimaCorrida ?? {}) };
          const baseFallo = { ...(actual?.ultimoFallo ?? {}) };
          for (const nombre of corridasNuevas) {
            const k = nombre as NombreDeTarea;
            if (ultimaCorrida[k]) baseCorrida[k] = ultimaCorrida[k];
            delete baseFallo[k];
          }
          for (const [nombre, detalle] of fallosNuevos) {
            baseFallo[nombre as NombreDeTarea] = detalle;
          }
          return { ultimaCorrida: baseCorrida, ultimoFallo: baseFallo };
        },
      );
    }

    return resultado;
  } finally {
    clearInterval(renovacion);
    await liberarLock(lockAdquirido);
  }
}
