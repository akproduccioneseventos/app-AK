import { readData, writeData } from '@/lib/data-service';
import { mutarDocumentoConTransaccion } from '@/lib/generic-json-store';

/**
 * Las cosas que la app promete hacer SOLA, y cuando paso cada una por ultima vez.
 *
 * **Por que existe este archivo.** El 20 de agosto de 2026 el dueno pregunto por
 * que el blog no publicaba. Aparecio que habia cuatro tareas automaticas escritas
 * y **ninguna tenia quien la disparara**: ni el blog, ni el guardado diario de los
 * numeros de las redes, ni la publicacion de los posteos programados, ni los
 * recordatorios de cuota vencida. Las cuatro compilaban, tenian pruebas en verde,
 * y no habian corrido nunca.
 *
 * Las auditorias no lo agarraron porque preguntaban **"esta programado?"**, y la
 * respuesta era si. Nunca preguntaron **"esto paso alguna vez?"**.
 *
 * Este archivo cambia la pregunta. Cada tarea se anota aca, y cada vez que corre
 * de verdad deja su marca. Si una dice "nunca corrio", esta rota, por mas lindo
 * que este el codigo.
 *
 * **Regla: no se agrega una tarea automatica sin agregarla a esta lista.** Hay una
 * prueba que recorre `src/app/api/cron/` y falla si aparece una que no este.
 */

const ARCHIVO = 'tareas-automaticas.json';
const ESTADO_AL_ENTRAR_FILE = 'tareas-al-entrar-estado.json';

const CRON_ID_A_NOMBRE_ENTRAR: Record<string, string> = {
  'metricas-de-redes': 'metricas',
  'publicar-programados': 'posteos',
  'generate-blog-post': 'blog',
  'recordatorios-de-pago': 'recordatorios',
  'posicionamiento-diario': 'posicionamiento',
  'fiesta-proxima-revision': 'fiestas_vigilante',
  'prospectos-seguimiento': 'prospectos_seguimiento',
  'avisos-al-cliente': 'avisos_cliente',
  'recordar-invitacion-no-abierta': 'recordar_invitacion',
  'recordatorio-a-los-invitados': 'recordatorio_invitados',
  'asistente-proactivo': 'asistente_proactivo',
  'blog-suscriptores-mensual': 'blog_mensual',
};

import {
  ETIQUETA_ESTADO_TAREA,
  resumirTareasAutomaticas,
  tieneFalloPosteriorAlExito,
  type EstadoDeTarea,
  type EstadoDespertador,
  type EstadoTarea,
  type ResumenTareasAutomaticas,
  type TareaAutomatica,
} from '@/lib/automatico/resumen-tareas';

export {
  ETIQUETA_ESTADO_TAREA,
  resumirTareasAutomaticas,
  tieneFalloPosteriorAlExito,
  type EstadoDeTarea,
  type EstadoDespertador,
  type EstadoTarea,
  type ResumenTareasAutomaticas,
  type TareaAutomatica,
};

export const TAREAS_AUTOMATICAS: TareaAutomatica[] = [
  {
    id: 'asistente-proactivo',
    nombre: 'Asistente proactivo 24/7',
    siNoCorre: 'El asistente no monitorea las fiestas, presupuestos, cobros ni clima para anticipar errores y oportunidades.',
    cadaHoras: 1,
  },
  {
    id: 'generate-blog-post',
    nombre: 'Escribir las notas del blog',
    siNoCorre: 'No se publica ninguna nota nueva, y la web deja de sumar paginas por las que la gente la encuentra.',
    cadaHoras: 48, // 1 nota cada 2 días (alineado con SEO_INTERVAL_MS y al-entrar-a-la-app)
  },
  {
    id: 'blog-suscriptores-mensual',
    nombre: 'Resumen mensual del blog a suscriptores',
    siNoCorre: 'Los suscriptores activos no reciben el resumen mensual automático de las nuevas notas del blog.',
    cadaHoras: 24,
  },
  {
    id: 'avisos-al-cliente',
    nombre: 'Avisos automáticos al cliente',
    siNoCorre: 'Los clientes no reciben los avisos programados previos a su evento.',
    cadaHoras: 24,
  },
  {
    id: 'metricas-de-redes',
    nombre: 'Guardar los numeros de las redes',
    siNoCorre: 'Se pierde para siempre el historial de seguidores y alcance de esos dias: las plataformas no lo entregan hacia atras.',
    cadaHoras: 24,
  },
  {
    id: 'publicar-programados',
    nombre: 'Publicar los posteos programados',
    siNoCorre: 'Los posteos que se dejaron listos para una fecha no salen nunca.',
    cadaHoras: 1,
  },
  {
    id: 'recordatorios-de-pago',
    nombre: 'Avisar de las cuotas por vencer',
    siNoCorre: 'El cliente con una cuota vencida no recibe ningun aviso, y hay que perseguirlo a mano.',
    cadaHoras: 24,
  },
  {
    id: 'posicionamiento-diario',
    nombre: 'Revisar la salud de la web en Google',
    siNoCorre: 'Si una página pública queda rota o sin título, Google no la muestra y nadie se entera hasta que bajan las visitas.',
    cadaHoras: 24,
  },
  {
    id: 'fiesta-proxima-revision',
    nombre: 'Revisar pendientes de las fiestas próximas',
    siNoCorre: 'Las fiestas de las próximas semanas quedan sin verificar y no nos enteramos si falta mozos, menú o salón hasta el día del evento.',
    cadaHoras: 24,
  },
  {
    id: 'prospectos-seguimiento',
    nombre: 'Seguimiento de prospectos y presupuestos',
    siNoCorre: 'Los clientes que pidieron presupuesto no reciben seguimiento y se pierden ventas por falta de respuesta a tiempo.',
    cadaHoras: 24,
  },
  {
    id: 'recordatorio-a-los-invitados',
    nombre: 'Recordarle al invitado antes de la fiesta',
    siNoCorre: 'Los invitados confirmados no reciben la dirección, hora ni enlace a su invitación dos días antes ni el día de la fiesta.',
    cadaHoras: 24,
  },
  {
    id: 'recordar-invitacion-no-abierta',
    nombre: 'Recordar invitación a invitados que no la abrieron',
    siNoCorre: 'Los invitados que no abrieron la invitación a los 21 y 10 días antes del evento no reciben recordatorio.',
    cadaHoras: 24,
  },
];

import type { OrigenDisparo } from '@/lib/automatico/control-concurrencia';

export interface DetalleMarcaCorrida {
  fecha: string;
  origen?: OrigenDisparo;
}

type Marcas = Record<string, string | DetalleMarcaCorrida>;

/** Deja la marca de que la tarea corrio de verdad y quien la disparo. Se llama al terminar bien. */
export async function marcarCorrida(
  id: string,
  ahora: Date = new Date(),
  origen: OrigenDisparo = 'despertador',
): Promise<void> {
  try {
    await mutarDocumentoConTransaccion<Marcas>(ARCHIVO, {}, (marcas) => {
      const actual = marcas || {};
      return {
        ...actual,
        [id]: {
          fecha: ahora.toISOString(),
          origen,
        },
      };
    });

    await mutarDocumentoConTransaccion<any>(ESTADO_AL_ENTRAR_FILE, {}, (estadoAlEntrar) => {
      const estado = estadoAlEntrar || {};
      const ultimoFallo = { ...(estado.ultimoFallo || {}) };
      const nombreEntrar = CRON_ID_A_NOMBRE_ENTRAR[id] || id;
      if (ultimoFallo[nombreEntrar] || ultimoFallo[id]) {
        delete ultimoFallo[nombreEntrar];
        delete ultimoFallo[id];
        return { ...estado, ultimoFallo };
      }
      return estado;
    }).catch((e) => console.error('[tareas] no se pudo limpiar la marca de fallo', e));
  } catch {
    // Que falle la marca no puede tumbar la tarea que si corrio.
  }
}

/** Deja constancia del último fallo de una tarea con su motivo. */
export async function marcarFallo(
  id: string,
  error: string,
  ahora: Date = new Date(),
): Promise<void> {
  try {
    await mutarDocumentoConTransaccion<any>(ESTADO_AL_ENTRAR_FILE, {}, (estadoAlEntrar) => {
      const estado = estadoAlEntrar || {};
      const ultimoFallo = { ...(estado.ultimoFallo || {}) };
      const nombreEntrar = CRON_ID_A_NOMBRE_ENTRAR[id] || id;
      ultimoFallo[nombreEntrar] = { fecha: ahora.toISOString(), error };
      return { ...estado, ultimoFallo };
    });
  } catch {
    // Que falle registrar el error no debe propagar excepción
  }
}

// Tipos y resumen re-exportados desde '@/lib/automatico/resumen-tareas'.

export async function estadoDeLasTareas(ahora: Date = new Date()): Promise<EstadoDeTarea[]> {
  const [marcas, estadoAlEntrar, sociales, settings, waConfig] = await Promise.all([
    readData<Marcas>(ARCHIVO, {}).catch(() => ({} as Marcas)),
    readData<{
      ultimaCorrida?: Record<string, string>;
      ultimoFallo?: Record<string, { fecha: string; error: string }>;
    }>(ESTADO_AL_ENTRAR_FILE, {}).catch(() => ({} as {
      ultimaCorrida?: Record<string, string>;
      ultimoFallo?: Record<string, { fecha: string; error: string }>;
    })),
    readData<any[]>('social-connections.json', []).catch(() => []),
    readData<any>('settings.json', {}).catch(() => ({})),
    readData<any>('whatsapp-business.json', {}).catch(() => ({})),
  ]);

  // Verificar conexión de WhatsApp según conexiones-estado (~186)
  const waConn = Array.isArray(sociales) ? sociales.find(c => c?.platform?.toLowerCase() === 'whatsapp' && c?.isConnected) : undefined;
  const waConectada = Boolean(waConn?.phoneNumber || waConfig?.isConnected || settings?.whatsappNumber);

  return TAREAS_AUTOMATICAS.map((tarea) => {
    const registro = marcas[tarea.id];
    const nombreEntrar = CRON_ID_A_NOMBRE_ENTRAR[tarea.id];

    // Última corrida buena
    let marca = typeof registro === 'string' ? registro : (registro && 'fecha' in registro ? registro.fecha : null);
    if (!marca && nombreEntrar && estadoAlEntrar?.ultimaCorrida?.[nombreEntrar]) {
      marca = estadoAlEntrar.ultimaCorrida[nombreEntrar];
    }

    const disparadoPor = typeof registro === 'object' && registro && 'origen' in registro && registro.origen ? registro.origen : 'despertador';

    // Último fallo
    const falloEntrar = nombreEntrar ? estadoAlEntrar?.ultimoFallo?.[nombreEntrar] : undefined;
    const falloDirecto = estadoAlEntrar?.ultimoFallo?.[tarea.id];
    const ultimoFallo = falloEntrar || falloDirecto || null;

    // Último intento
    let ultimoIntento: string | null = null;
    if (marca && ultimoFallo?.fecha) {
      ultimoIntento = new Date(ultimoFallo.fecha).getTime() > new Date(marca).getTime()
        ? ultimoFallo.fecha
        : marca;
    } else if (marca) {
      ultimoIntento = marca;
    } else if (ultimoFallo?.fecha) {
      ultimoIntento = ultimoFallo.fecha;
    }

    // Verificar conexiones faltantes
    let faltaConexion: string | null = null;
    const tareasWhatsApp = [
      'recordatorios-de-pago',
      'avisos-al-cliente',
      'recordatorio-a-los-invitados',
      'recordar-invitacion-no-abierta',
      'asistente-proactivo',
    ];

    if (tareasWhatsApp.includes(tarea.id)) {
      if (!waConectada) {
        faltaConexion = 'WhatsApp';
      }
    }

    const falloPosteriorAlExito = Boolean(
      ultimoFallo?.fecha &&
        (!marca || new Date(ultimoFallo.fecha).getTime() > new Date(marca).getTime()),
    );

    if (!marca) {
      const estadoSinMarca: EstadoTarea = falloPosteriorAlExito ? 'fallo_ultimo' : 'nunca';
      return {
        ...tarea,
        ultimaCorrida: null,
        ultimoIntento,
        ultimoFallo,
        faltaConexion,
        falloPosteriorAlExito,
        disparadoPor: null,
        estado: estadoSinMarca,
        horasDesdeLaUltima: null,
      };
    }

    const horas = (ahora.getTime() - new Date(marca).getTime()) / 3_600_000;
    // Si le falta la conexión requerida no está al día ni funcionando: queda no disponible.
    // Si falló después del último éxito, tampoco está al día: queda en 'fallo_ultimo'.
    // Si tiene conexión y no falló al final, se le da el doble del intervalo antes de marcarla atrasada.
    const estado: EstadoTarea = faltaConexion
      ? 'no-disponible'
      : falloPosteriorAlExito
        ? 'fallo_ultimo'
        : horas > tarea.cadaHoras * 2
          ? 'atrasada'
          : 'al-dia';

    return {
      ...tarea,
      ultimaCorrida: marca,
      ultimoIntento,
      ultimoFallo,
      faltaConexion,
      falloPosteriorAlExito,
      disparadoPor,
      estado,
      horasDesdeLaUltima: Math.round(horas),
    };
  });
}

// EstadoDespertador re-exportado desde '@/lib/automatico/resumen-tareas'.

/** Deja constancia de que el despertador externo/Google toco la puerta del despachador. */
export async function marcarToqueDespertador(ahora: Date = new Date()): Promise<void> {
  try {
    await mutarDocumentoConTransaccion<Marcas>(ARCHIVO, {}, (actual) => ({
      ...(actual || {}),
      __despertador_toque__: {
        fecha: ahora.toISOString(),
        origen: 'despertador',
      },
    }));
  } catch {
    // Si falla el guardado de la marca, no frena la ejecucion.
  }
}

/** Consulta cuando fue la ultima vez que el despertador toco la puerta. */
export async function estadoDelDespertador(ahora: Date = new Date()): Promise<EstadoDespertador> {
  try {
    const marcas = await readData<Marcas>(ARCHIVO, {}).catch(() => ({} as Marcas));
    const registro = marcas['__despertador_toque__'];
    const ultimoToque = typeof registro === 'string' ? registro : registro?.fecha || null;
    if (!ultimoToque) {
      return {
        ultimoToque: null,
        estado: 'nunca',
        minutosDesdeUltimoToque: null,
        mensaje: 'El despertador no está funcionando: nunca tocó la puerta.',
      };
    }

    const diffMinutos = Math.round((ahora.getTime() - new Date(ultimoToque).getTime()) / 60_000);
    // El despertador corre cada 15 min. Si pasan mas de 45 min (3 ciclos), se marca atrasado.
    if (diffMinutos > 45) {
      return {
        ultimoToque,
        estado: 'atrasado',
        minutosDesdeUltimoToque: diffMinutos,
        mensaje: `El despertador no está funcionando: no toca la puerta hace ${diffMinutos} minutos.`,
      };
    }

    return {
      ultimoToque,
      estado: 'activo',
      minutosDesdeUltimoToque: diffMinutos,
      mensaje: `El despertador está funcionando (último toque hace ${diffMinutos} min).`,
    };
  } catch {
    return {
      ultimoToque: null,
      estado: 'nunca',
      minutosDesdeUltimoToque: null,
      mensaje: 'El despertador no está funcionando: nunca tocó la puerta.',
    };
  }
}
