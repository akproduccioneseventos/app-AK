'use server';

import type { Presupuesto, ItemPresupuestado, PagoCliente, EstadoPago, PresupuestoSource } from '@/types/presupuesto';
import { buscarGemeloCargadoAMano, esEspejoDeFactura } from '@/lib/budget/pago-duplicado';
import { readDataConDetalle, readData, writeData, mutateDataItem } from '@/lib/data-service';
import { avanzarProspectoPorVenta } from '@/lib/crm/avanzar-por-venta';
// Nota: este archivo NO debe llamar a `saveInvoice` ni a `addPaymentToInvoice`.
// Esas dos esperan el turno del candado de facturas, y a su vez llaman de vuelta
// a los presupuestos: si el llamado va en ese sentido, la operacion se queda
// esperando un turno que nunca llega y la pantalla queda colgada para siempre.
// Habia un import de `saveInvoice` sin usar, listo para caer en la trampa.
import type { Invoice, InvoiceItem } from '@/types/invoice';
import { findLeadByBudgetOrCreate, getCrmStages, moveCrmLead } from './crm';
import { conTurnoCrm } from '@/lib/crm/turno-crm';
import { createNotification } from '@/lib/notifications/create-notification';
import { getServiciosEmpresa } from './servicios-empresa';
import { getMenus } from './menus-catering';
import type { ServicioEmpresa } from '@/types/empresa';
import type { FullMenu, MenuItem } from '@/types/catering';
import { getAllFiestas, saveFiesta, syncFiestaFromBudget } from './fiesta/fiesta.actions';
import { syncLaundryCosts } from './fiesta/costos.actions';
import { recalcularCostoItem } from '@/lib/calculations';
import { cuentaDelPresupuesto } from '@/lib/budget/recalcular-presupuesto';
import { parseBudgetText } from '@/lib/parse-budget-text';
import { isConfirmedClientPayment, normalizePresupuestoFinancials, roundMoney, validatePaymentAgainstBudget } from '@/lib/budget/financial-guardrails';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import { initialFiestaActualData, defaultModulosContratados } from '@/lib/fiesta-defaults';
import { triggerWhatsAppAutomation } from '@/lib/whatsapp-automation-engine';
import { normalizeUruguayPhone } from '@/lib/commercial/contact';
import * as logger from '@/lib/logger';
import { forceDeleteDocFromFirestore, forceDeleteCollectionFromFirestore } from '@/lib/firebase-sync';
import { verifySession } from '@/lib/auth/session-token';
import { PERMISOS, puede, PERFILES_DEL_EQUIPO } from '@/lib/auth/perfiles';
import { migrateVerifiedBudgetDates } from '@/lib/budget/verified-budget-date-migration';
import { AsyncMutex } from '@/lib/mutex';
import { mutarPresupuesto } from '@/lib/budget/mutar-presupuesto';
import { prepararSolicitudGuardado, crearPresupuestoSolicitado, confirmarSeguimientoSolicitud } from '@/lib/budget/solicitud-guardado';

import { sumarMomentoSimulador } from '@/lib/marketing/medicion-simulador';
import { requireAppSession, requirePermiso } from '@/lib/auth/require-session';
const presupuestosMutex = new AsyncMutex();
const fiestasDesdePresupuestoMutex = new AsyncMutex();
const PRESUPUESTOS_FILE = 'presupuestos.json';

function shouldDedupePaymentReference(referencia?: string): boolean {
  return !!referencia && (
    referencia.includes('Pago verificado desde Portal VIP')
    || referencia.startsWith('AK_SYNC:')
  );
}

function getFiestaSubjectName(input: {
  protagonista1Nombre?: string;
  protagonista2Nombre?: string;
  clienteNombre?: string;
  eventoTipo?: string;
}) {
  const protagonista1 = input.protagonista1Nombre?.trim();
  const protagonista2 = input.protagonista2Nombre?.trim();
  const cliente = input.clienteNombre?.trim();
  if (protagonista1 && protagonista2) return `${protagonista1} y ${protagonista2}`;
  if (protagonista1) return protagonista1;
  if (cliente) return cliente;
  if (input.eventoTipo === 'XV años') return 'la Quinceañera';
  if (input.eventoTipo === 'Boda') return 'los Novios';
  return 'el Agasajado';
}

function buildFiestaNameFromBudget(input: {
  protagonista1Nombre?: string;
  protagonista2Nombre?: string;
  clienteNombre?: string;
  eventoTipo?: string;
}) {
  const tipo = input.eventoTipo?.trim() || 'Evento';
  return `${tipo} de ${getFiestaSubjectName(input)}`;
}


/**
 * Qué parte de los presupuestos ve cada perfil (Codex, auditoría 66, 5/10/2026). Antes alcanzaba
 * cualquier sesión: el personal leía todos los presupuestos con los cobros y el saldo del cliente.
 * - Contabilidad (dueño, secretaria): completo.
 * - Organización sin contabilidad (el operador, "nada de plata"): los servicios para planificar,
 *   sin los cobros. Guardar igual conserva los cobros de la base (`los-cobros-no-se-pisan.ts`).
 * - El resto: nada.
 */
function nivelDePresupuestos(user: Parameters<typeof puede>[0]): 'completo' | 'operativo' | null {
  if (puede(user, PERMISOS.CONTABILIDAD)) return 'completo';
  if (puede(user, PERMISOS.ORGANIZACION)) return 'operativo';
  return null;
}
function sinCobros(p: Presupuesto): Presupuesto {
  const copia = { ...p, pagosCliente: [] };
  delete (copia as any).senia;
  delete (copia as any).saldo;
  return copia;
}

/**
 * Quién cambia un presupuesto (revisión de plata, 6/10/2026). Antes alcanzaba la sesión: el
 * personal podía armar, aceptar, facturar o archivar presupuestos. Cada acción pide el perfil
 * que la usa de verdad; devuelve la misma forma que `verifySession`.
 */
async function verifySessionConPermiso(...permisos: Array<(typeof PERMISOS)[keyof typeof PERMISOS]>) {
  const sesion = await verifySession();
  if (!sesion.success) return sesion;
  if (!permisos.some((p) => puede(sesion.user, p))) {
    return { ...sesion, success: false as const, error: 'Tu perfil no tiene acceso a esta parte de los presupuestos.' };
  }
  return sesion;
}

export type PresupuestosConTotal = {
  presupuestos: Presupuesto[];
  totalCount: number;
};

/** Returns all presupuestos. Pass includeArchived=true to include soft-deleted ones. */
export async function getPresupuestos(includeArchived = false): Promise<Presupuesto[]> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  const nivel = nivelDePresupuestos(auth.user);
  if (!nivel) throw new Error('Tu perfil no tiene acceso a los presupuestos.');
  // Pregunta 50: si la base no contestó, se avisa; "no hay presupuestos" haría que alguien los cargue de nuevo.
  const { valor: all, huboFalla } = await readDataConDetalle<Presupuesto[]>(PRESUPUESTOS_FILE, []);
  if (huboFalla && all.length === 0) throw new Error('No se pudieron leer los presupuestos. Probá de nuevo en un momento.');
  const visibles = includeArchived ? all : all.filter(p => !p.archived);
  return nivel === 'completo' ? visibles : visibles.map(sinCobros);
}

/** Devuelve los presupuestos visibles junto con el conteo total para no llamar dos veces desde la pantalla. */
export async function getPresupuestosConTotal(includeArchived = false): Promise<PresupuestosConTotal> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  const nivel = nivelDePresupuestos(auth.user);
  if (!nivel) throw new Error('Tu perfil no tiene acceso a los presupuestos.');
  const { valor: all, huboFalla } = await readDataConDetalle<Presupuesto[]>(PRESUPUESTOS_FILE, []);
  if (huboFalla && all.length === 0) throw new Error('No se pudieron leer los presupuestos. Probá de nuevo en un momento.');
  const visibles = includeArchived ? all : all.filter(p => !p.archived);
  const data = nivel === 'completo' ? visibles : visibles.map(sinCobros);
  return {
    presupuestos: data,
    totalCount: all.length,
  };
}

export async function repairVerifiedBudgetDates(_origen?: string): Promise<{ success: boolean; changedCount: number; error?: string }> {
  const auth = await verifySession();
  if (!auth.success) return { success: false, changedCount: 0, error: auth.error };
  if (!puede(auth.user, PERMISOS.CONTABILIDAD)) return { success: false, changedCount: 0, error: 'Tu perfil no puede corregir presupuestos.' };
  // Esta reparación corre sola al abrir una pantalla: con una sesión de sólo mirar (el auditor) no reescribe la lista
  // de presupuestos. Abrir una pantalla no puede cambiar plata a escondidas (auditoría 23/11/2026, hallazgo 2).
  const { esSesionDeSoloLectura } = await import('@/lib/auth/solo-lectura');
  if (await esSesionDeSoloLectura()) return { success: true, changedCount: 0 };

  try {
    // Adentro del turno: esta funcion reescribe la lista ENTERA de presupuestos. Sin turno, un
    // presupuesto que alguien guarda en ese mismo momento desaparece sin aviso.
    const { changedCount } = await presupuestosMutex.runExclusive(async () => {
    const all = await readData<Presupuesto[]>(PRESUPUESTOS_FILE, []);
    const { budgets, changedCount } = migrateVerifiedBudgetDates(all);
    if (changedCount > 0) {
      await writeData(PRESUPUESTOS_FILE, budgets);
      logger.info(`[Presupuesto] Se corrigieron ${changedCount} fechas documentales importadas.`);
    }
      return { changedCount };
    });
    return { success: true, changedCount };
  } catch (error) {
    logger.error('[Presupuesto] No se pudieron corregir las fechas importadas:', error);
    return {
      success: false,
      changedCount: 0,
      error: error instanceof Error ? error.message : 'No se pudieron corregir las fechas importadas.',
    };
  }
}

export async function getPresupuestoById(id: string, token?: string): Promise<Presupuesto | null> {
  if (!id) return null;

  // Validate operator session first. If there's an operator session, bypass token check.
  const { verifySession } = await import('@/lib/auth/session-token');
  const sessionAuth = await verifySession();

  let soloOperativo = false;
  // Con una sesión que no ve presupuestos (el cliente con su sesión del portal), vale igual el
  // enlace de ESE presupuesto: antes devolvía nada y el portal decía "falta el presupuesto"
  // (Codex 193, orden 210, A3). El enlace sólo abre su propio documento, nunca otro.
  const nivel = sessionAuth.success ? nivelDePresupuestos(sessionAuth.user) : null;
  if (nivel) {
    soloOperativo = nivel === 'operativo';
  } else if (!token) {
    return null;
  }

  let encontrado: Presupuesto | null = null;
  try {
    const { dbAdmin } = await import('@/lib/firebase/server');
    if (dbAdmin) {
      const doc = await dbAdmin.collection('presupuestos').doc(id).get();
      if (doc.exists) {
        const data = doc.data();
        if (data) delete data._syncedAt;
        encontrado = data as Presupuesto;
      }
    }
  } catch {
    // Keep the list-based reader as compatibility fallback.
  }

  if (!encontrado) {
    const presupuestos = await readData<Presupuesto[]>(PRESUPUESTOS_FILE, []);
    encontrado = presupuestos.find(p => p.id === id) || null;
  }

  if (!encontrado) return null;

  if (!nivel) {
    const { verifyBudgetToken } = await import('@/lib/auth/session-token');
    const isValidToken = await verifyBudgetToken(id, token!, encontrado.versionDeEnlace ?? 0);
    if (!isValidToken) {
      return null;
    }
  }

  const esSesionDelEquipo = sessionAuth.success && PERFILES_DEL_EQUIPO.includes((sessionAuth.user as any)?.perfil);
  if (token && !esSesionDelEquipo) {
    try {
      const nowIso = new Date().toISOString();
      const todayStr = nowIso.slice(0, 10);
      let primeraDelDia = false;

      const mut = await mutarPresupuesto(id, (actual) => {
        const prevIso = actual.vistoPorElClienteAt;
        const prevDay = prevIso ? prevIso.slice(0, 10) : '';
        primeraDelDia = prevDay !== todayStr;
        return {
          ...actual,
          vecesVisto: (actual.vecesVisto || 0) + 1,
          vistoPorElClienteAt: nowIso,
        };
      });

      if (mut.presupuesto) {
        encontrado = mut.presupuesto;
      } else {
        encontrado = {
          ...encontrado,
          vecesVisto: (encontrado.vecesVisto || 0) + 1,
          vistoPorElClienteAt: nowIso,
        };
      }

      if (primeraDelDia) {
        const nombreCliente =
          (encontrado as any).cliente?.nombre ||
          encontrado.clienteNombre ||
          'El cliente';
        // no-mira-el-resultado: aviso secundario al equipo; si no sale, el cliente igual ve su presupuesto
        await createNotification({
          titulo: 'Presupuesto abierto',
          mensaje: `${nombreCliente} abrió su presupuesto recién: buen momento para escribirle.`,
          href: `/presupuestos/${id}/ver`,
          link: `/presupuestos/${id}/ver`,
          modulo: 'presupuestos',
        }).catch(() => null);
      }
    } catch {
      // Si falla anotar la visita, la visita nunca puede tapar la pantalla del cliente
    }
  }

  return soloOperativo ? sinCobros(encontrado) : encontrado;
}

export async function getPresupuestoShareToken(
  id: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: 'No autorizado' };
  // El enlace abre el presupuesto con precios y cobros a quien lo tenga: lo genera contabilidad.
  if (!puede(auth.user, PERMISOS.CONTABILIDAD)) return { success: false, error: 'Tu perfil no puede compartir presupuestos.' };

  const presupuesto = await getPresupuestoById(id);
  if (!presupuesto) return { success: false, error: 'Presupuesto no encontrado' };

  const { generateBudgetToken } = await import('@/lib/auth/session-token');
  const token = presupuesto.versionDeEnlace
    ? await generateBudgetToken(id, presupuesto.versionDeEnlace)
    : await generateBudgetToken(id);
  return { success: true, token };
}

async function syncLinkedFiesta(presupuesto: Presupuesto) {
    try {
        const allFiestas = await getAllFiestas();
        const linkedFiesta = allFiestas.find(f => f.presupuestoId === presupuesto.id);
        if (linkedFiesta) {
            await syncFiestaFromBudget(linkedFiesta.id);
        }
    } catch (e) {
        console.error("Error auto-syncing fiesta from budget:", e);
    }
}

/**
 * EL UNICO CAMINO PARA CAMBIAR LOS COBROS DE UN PRESUPUESTO.
 *
 * Hasta el 23 de septiembre de 2026 cada funcion de cobros leia el presupuesto, le
 * agregaba o cambiaba un pago y guardaba **la lista entera**. Dos defectos, los dos de
 * plata:
 *
 *  1. Varias leian **afuera del turno** (confirmar, rechazar, borrar, el pago informado
 *     por el cliente): con dos operaciones a la vez, la segunda guardaba la lista vieja
 *     y **el primer cobro desaparecia**, aun en un solo servidor.
 *  2. El turno vive en la memoria de UN servidor, y la app puede correr en varios. Dos
 *     cobros en servidores distintos se pisaban igual.
 *
 * Ahora el cambio se hace adentro de una transaccion de la base, sobre el presupuesto
 * leido EN ESE MOMENTO: si otro lo cambio entre medio, la base repite la operacion con
 * el dato nuevo. Y el guardado general de presupuestos ya no puede pisar los cobros con
 * una lista vieja (`firebase-sync.ts`, "LOS COBROS NO SE PISAN").
 */
type CambioDeCobros =
  | { pagos: PagoCliente[] }
  | { error: string }
  | { sinCambios: true };

const SIN_BASE_DE_DATOS = () => process.env.AK_USE_LOCAL_JSON_ONLY === 'true';

async function cambiarCobrosDelPresupuesto(
  presupuestoId: string,
  cambiar: (presupuesto: Presupuesto) => CambioDeCobros,
): Promise<{ success: true; presupuesto: Presupuesto; cambio: boolean } | { success: false; error: string }> {
  const resultado = await presupuestosMutex.runExclusive(async () => {
    if (SIN_BASE_DE_DATOS()) {
      const presupuesto = (await getPresupuestos(true)).find((p) => p.id === presupuestoId);
      if (!presupuesto) return { success: false as const, error: 'Presupuesto no encontrado' };
      const cambio = cambiar(presupuesto);
      if ('error' in cambio) return { success: false as const, error: cambio.error };
      if ('sinCambios' in cambio) return { success: true as const, presupuesto, cambio: false, yaSincronizado: true };
      const guardado = await guardarPresupuestoSinTurno(
        { ...presupuesto, pagosCliente: cambio.pagos },
        { preserveStoredTotal: true },
      );
      if (!guardado.success || !guardado.presupuesto) {
        return { success: false as const, error: guardado.error || 'No se pudo guardar el cobro.' };
      }
      return { success: true as const, presupuesto: guardado.presupuesto, cambio: true, yaSincronizado: true };
    }

    let rechazo: string | undefined;
    let sinCambios: Presupuesto | undefined;
    const actualizado = await mutateDataItem<Presupuesto>(PRESUPUESTOS_FILE, 'presupuestos', presupuestoId, (actual) => {
      // La base puede repetir esta funcion si otro cambio el presupuesto: se limpia todo.
      rechazo = undefined;
      sinCambios = undefined;
      const presupuesto = { ...actual, id: actual.id || presupuestoId };
      const cambio = cambiar(presupuesto);
      if ('error' in cambio) { rechazo = cambio.error; return null; }
      if ('sinCambios' in cambio) { sinCambios = presupuesto; return null; }
      return normalizePresupuestoFinancials(
        { ...presupuesto, pagosCliente: cambio.pagos },
        { preserveStoredTotal: true },
      );
    });
    if (rechazo) return { success: false as const, error: rechazo };
    if (sinCambios) return { success: true as const, presupuesto: sinCambios, cambio: false, yaSincronizado: true };
    if (!actualizado) return { success: false as const, error: 'Presupuesto no encontrado' };
    return { success: true as const, presupuesto: actualizado, cambio: true, yaSincronizado: false };
  });

  if (resultado.success && resultado.cambio && !resultado.yaSincronizado) {
    await syncLinkedFiesta(resultado.presupuesto);
  }
  return resultado.success
    ? { success: true, presupuesto: resultado.presupuesto, cambio: resultado.cambio }
    : resultado;
}

export async function savePresupuesto(
  presupuestoData: Omit<Presupuesto, 'id'>,
  options?: { source?: PresupuestoSource, leadId?: string, preserveTotal?: boolean, operationId?: string }
): Promise<{ success: boolean, id?: string, error?: string, presupuesto?: Presupuesto, leadId?: string, avisoCrm?: string }> {
  const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD, PERMISOS.CRM, PERMISOS.ORGANIZACION);
  if (!auth.success) return { success: false, error: auth.error };
  if (presupuestoData.tipoAjusteAnual === 'simple') {
    const authContabilidad = await verifySessionConPermiso(PERMISOS.CONTABILIDAD);
    if (!authContabilidad.success) {
      return { success: false, error: 'Solo contabilidad puede cargar presupuestos con ajuste anual simple.' };
    }
  }
  const cantidadesInvitados = [presupuestoData.invitadosAdultos, presupuestoData.invitadosAdolescentes, presupuestoData.invitadosNinos];
  if (cantidadesInvitados.some((v) => v !== undefined && v !== null && (!Number.isInteger(Number(v)) || Number(v) < 0))) {
    return { success: false, error: 'La cantidad de invitados debe ser un número entero mayor o igual a 0.' };
  }
  // Pregunta 38 (auditoría 71): armar un presupuesto es de organización o comercial, pero nacer
  // con cobros adentro o ya Aceptado/Facturado es plata. Sin contabilidad, nace sin cobros y como
  // propuesta; los cobros y la aceptación tienen su camino, que pide contabilidad.
  if (!puede(auth.user, PERMISOS.CONTABILIDAD)) {
    const ESTADOS_DE_PROPUESTA: Presupuesto['estado'][] = ['Borrador', 'Pendiente Verificación', 'Enviado'];
    const { pagosCliente: _pagos, fechaFirmaContrato: _firma, ...sinPlata } = presupuestoData as Omit<Presupuesto, 'id'> & { fechaFirmaContrato?: string };
    presupuestoData = {
      ...sinPlata,
      estado: ESTADOS_DE_PROPUESTA.includes(presupuestoData.estado) ? presupuestoData.estado : 'Enviado',
    } as Omit<Presupuesto, 'id'>;
  }

  let solicitud: ReturnType<typeof prepararSolicitudGuardado> | undefined;
  if (options?.operationId !== undefined) {
    try {
      solicitud = prepararSolicitudGuardado(options.operationId, auth.user?.userId || '', {
        ...presupuestoData, source: options.source || 'manual', preserveTotal: Boolean(options.preserveTotal), leadId: options.leadId,
      });
    } catch (error) { return { success: false, error: error instanceof Error ? error.message : 'Intento de guardado invalido.' }; }
  }

  return await presupuestosMutex.runExclusive(async () => {
    let presupuestos = await getPresupuestos(true);

  const maxNumero = presupuestos.reduce((max, p) => Math.max(max, p.numero || 0), 0);
  const nuevoNumero = maxNumero + 1;

  const adultos = presupuestoData.invitadosAdultos || 0;
  const adolescentes = presupuestoData.invitadosAdolescentes || 0;
  const ninos = presupuestoData.invitadosNinos || 0;

  const validItems = presupuestoData.itemsPresupuestados.map(item => ({
    ...item,
    costoTotalItem: recalcularCostoItem(item, adultos, adolescentes, ninos),
  }));

  const subtotalBruto = validItems
    .filter(item => !item.esRegalo)
    .reduce((sum, item) => sum + item.costoTotalItem, 0);

  let totalConDescuento = subtotalBruto;
  if (presupuestoData.descuentoTipo && presupuestoData.descuentoValor && presupuestoData.descuentoValor > 0) {
    const desc = presupuestoData.descuentoTipo === 'porcentaje'
      ? (subtotalBruto * presupuestoData.descuentoValor) / 100
      : presupuestoData.descuentoValor;
    totalConDescuento = subtotalBruto - desc;
  }

  // When preserveTotal is true (e.g. when importing from text with a declared total),
  // honour the caller-provided totalConDescuento instead of recalculating from items,
  // so the saved value exactly matches what the user approved in the audit screen.
  const finalTotal = options?.preserveTotal && presupuestoData.totalConDescuento != null
    ? presupuestoData.totalConDescuento
    : Math.round(totalConDescuento);

  const presupuestoId = solicitud?.id || `pres_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  let nuevoPresupuesto: Presupuesto = normalizePresupuestoFinancials({
    ...presupuestoData,
    id: presupuestoId,
    numero: nuevoNumero,
    itemsPresupuestados: validItems,
    costoTotalEstimado: subtotalBruto,
    totalConDescuento: finalTotal,
    timestamp: new Date().toISOString(),
    estado: presupuestoData.estado || 'Enviado',
    leadId: options?.leadId,
    source: options?.source || 'manual',
  }, { preserveStoredTotal: options?.preserveTotal });

  if (solicitud) {
    try {
      const result = await crearPresupuestoSolicitado(nuevoPresupuesto, solicitud);
      nuevoPresupuesto = result.presupuesto;
      if (result.reused) return { success: true, id: presupuestoId,
        presupuesto: puede(auth.user, PERMISOS.CONTABILIDAD) ? nuevoPresupuesto : sinCobros(nuevoPresupuesto),
        leadId: nuevoPresupuesto.leadId,
        avisoCrm: result.seguimientoConfirmado ? undefined : 'El presupuesto esta guardado, pero el seguimiento comercial aun no esta confirmado. Revisalo antes de volver a contactar.' };
    } catch (error) { return { success: false, error: error instanceof Error ? error.message : 'No se pudo confirmar el guardado. Reintenta sin cambiar los datos.' }; }
  }

  // El presupuesto se guarda igual aunque falle el CRM, pero el aviso vuelve a
  // la pantalla: antes el equipo creia que el cliente habia quedado cargado en
  // el seguimiento y no estaba.
  let avisoCrm: string | undefined;
  try {
    const syncRes = await findLeadByBudgetOrCreate(nuevoPresupuesto);
    nuevoPresupuesto.leadId = syncRes.lead.id;
    if (solicitud) nuevoPresupuesto = await confirmarSeguimientoSolicitud(presupuestoId, syncRes.lead.id);
  } catch (crmError: any) {
    console.warn(`CRM Sync error during save: ${crmError.message}`);
    avisoCrm = 'El presupuesto se guardó, pero el cliente no se pudo cargar en el seguimiento comercial. Revisalo a mano.';
  }

  if (!solicitud) {
    presupuestos.push(nuevoPresupuesto);
    try {
      await writeData(PRESUPUESTOS_FILE, presupuestos);
      logger.info('[Presupuesto] Guardado exitoso:', presupuestoId, `#${nuevoNumero}`, nuevoPresupuesto.clienteNombre);
    } catch (writeError: any) {
      logger.error('[Presupuesto] Error al guardar:', writeError.message || writeError);
      return { success: false, error: 'No se pudo guardar el presupuesto. Intentá de nuevo.' };
    }
  }

  await syncLinkedFiesta(nuevoPresupuesto);

  // Notificación de negocio: nuevo presupuesto creado
  createNotification({
    titulo: 'Nuevo Presupuesto',
    mensaje: `Nuevo presupuesto #${nuevoPresupuesto.numero || nuevoNumero} creado para ${nuevoPresupuesto.clienteNombre}.`,
    href: `/presupuestos/${presupuestoId}/ver`,
    icono: 'ListChecks',
    tipo: 'info',
    entidadRelacionadaId: presupuestoId,
    rolDestino: 'admin',
  }).catch(err => console.warn('Error creating budget notification:', err));

  // Helper to resolve lead phone
  const phone = await (async () => {
    if ((nuevoPresupuesto as any).clienteTelefono) return normalizeUruguayPhone((nuevoPresupuesto as any).clienteTelefono);
    if (nuevoPresupuesto.leadId) {
      try {
        const leads = await readData<any[]>('crm-leads.json', []);
        const lead = leads.find((l) => l.id === nuevoPresupuesto.leadId);
        if (lead?.telefono) return normalizeUruguayPhone(lead.telefono);
      } catch {}
    }
    return '';
  })();

  // Automation: fire presupuesto_generado rules (non-blocking)
  triggerWhatsAppAutomation('presupuesto_generado', {
    targetId: nuevoPresupuesto.leadId || presupuestoId,
    targetName: nuevoPresupuesto.clienteNombre,
    targetPhone: phone,
    targetType: 'prospecto',
    leadId: nuevoPresupuesto.leadId,
    nombre: nuevoPresupuesto.clienteNombre,
    fechaEvento: nuevoPresupuesto.eventoFecha,
    link: `/presupuestos/${presupuestoId}/ver`,
  }).catch(err => console.warn('Error firing presupuesto_generado automation:', err));

  return { success: true, id: presupuestoId,
    presupuesto: solicitud && !puede(auth.user, PERMISOS.CONTABILIDAD) ? sinCobros(nuevoPresupuesto) : nuevoPresupuesto,
    leadId: nuevoPresupuesto.leadId, avisoCrm };
  });
}

/**
 * Si no se pudo leer la fiesta, NO se sabe si el contrato está firmado, y eso no es lo mismo que "no
 * firmado". Antes un error de lectura devolvía "no firmado" y dejaba cambiar un contrato firmado
 * (Codex 204, orden 211, B5). Ahora el que llama frena con un error que dice lo que pasó.
 */
async function estadoDelContrato(
  presupuestoId: string,
  presupuestoAlmacenado?: Presupuesto,
): Promise<'firmado' | 'libre' | 'no-se-sabe'> {
  if (
    presupuestoAlmacenado?.fechaFirmaContrato ||
    presupuestoAlmacenado?.contractSignatureInfo?.isSigned
  ) {
    return 'firmado';
  }
  try {
    const fiestas = await getAllFiestas();
    const linked = fiestas.find(f => f.presupuestoId === presupuestoId);
    const fiestaFirmada = Boolean(
      linked?.contratoFirmaInfo?.isSigned ||
      linked?.firmaDigitalConstancia ||
      linked?.contratoDatos?.fechaFirmaContrato
    );
    return fiestaFirmada ? 'firmado' : 'libre';
  } catch (error) {
    console.warn('[presupuestos] No se pudo comprobar si el contrato está firmado:', error);
    return 'no-se-sabe';
  }
}

const NO_SE_PUDO_COMPROBAR_EL_CONTRATO = 'No se pudo comprobar si el contrato está firmado, así que no se tocó nada. Probá de nuevo en un momento.';

function hasBudgetStructureChanged(oldBudget: Presupuesto, newBudget: Presupuesto): boolean {
  if (oldBudget.invitadosCantidad !== newBudget.invitadosCantidad) return true;
  if (oldBudget.invitadosAdultos !== newBudget.invitadosAdultos) return true;
  if (oldBudget.invitadosNinos !== newBudget.invitadosNinos) return true;
  if (oldBudget.invitadosAdolescentes !== newBudget.invitadosAdolescentes) return true;
  if (oldBudget.descuentoTipo !== newBudget.descuentoTipo) return true;
  if (oldBudget.descuentoValor !== newBudget.descuentoValor) return true;

  const oldItems = oldBudget.itemsPresupuestados || [];
  const newItems = newBudget.itemsPresupuestados || [];
  if (oldItems.length !== newItems.length) return true;
  for (let i = 0; i < oldItems.length; i++) {
    const o = oldItems[i];
    const n = newItems[i];
    if (o.idServicioCatalogo !== n.idServicioCatalogo) return true;
    if (o.nombreServicio !== n.nombreServicio) return true;
    if (o.cantidad !== n.cantidad) return true;
    if (o.precioUnitarioPresupuesto !== n.precioUnitarioPresupuesto) return true;
    if (o.costoTotalItem !== n.costoTotalItem) return true;
    if (o.esRegalo !== n.esRegalo) return true;
  }
  return false;
}

export async function updatePresupuesto(
  presupuestoData: Presupuesto,
  options: { preserveStoredTotal?: boolean } = {},
): Promise<{ success: boolean; id?: string; presupuesto?: Presupuesto; error?: string; avisoCrm?: string }> {
  // Cambiar un presupuesto (precios, servicios) pide el perfil, igual que armarlo (candado de plata).
  const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD, PERMISOS.CRM);
  if (!auth.success) return { success: false, error: auth.error };
  const cantidadesInvitados = [presupuestoData.invitadosAdultos, presupuestoData.invitadosAdolescentes, presupuestoData.invitadosNinos];
  if (cantidadesInvitados.some((v) => v !== undefined && v !== null && (!Number.isInteger(Number(v)) || Number(v) < 0))) {
    return { success: false, error: 'La cantidad de invitados debe ser un número entero mayor o igual a 0.' };
  }
  return await presupuestosMutex.runExclusive(() => guardarPresupuestoSinTurno(presupuestoData, options));
}

/**
 * El guardado de verdad, SIN pedir el turno.
 *
 * **Ojo: no se llama desde afuera.** El turno de los presupuestos no es reentrante:
 * si esta funcion pidiera el turno estando ya adentro de uno, la pantalla se quedaria
 * colgada para siempre esperandose a si misma.
 *
 * Existe separada para que los cobros puedan **leer el presupuesto y guardarlo sin
 * soltar el turno en el medio**, que es lo que arreglo el 8 de septiembre de 2026 el
 * cobro que se perdia.
 */
async function guardarPresupuestoSinTurno(
  presupuestoData: Presupuesto,
  options: { preserveStoredTotal?: boolean } = {},
): Promise<{ success: boolean; id?: string; presupuesto?: Presupuesto; error?: string; avisoCrm?: string }> {
  {
    const auth = await verifySession();
    if (!auth.success) return { success: false, error: auth.error };
    let presupuestos = await getPresupuestos(true);
    const index = presupuestos.findIndex(p => p.id === presupuestoData.id);
    if (index === -1) return { success: false, error: "No encontrado" };

    const oldBudget = presupuestos[index];
    if ((oldBudget.tipoAjusteAnual ?? 'acumulativo') !== (presupuestoData.tipoAjusteAnual ?? 'acumulativo')) {
      const authContabilidad = await verifySessionConPermiso(PERMISOS.CONTABILIDAD);
      if (!authContabilidad.success) {
        return { success: false, error: 'Solo contabilidad puede cambiar el tipo de ajuste anual.' };
      }
      const contrato = await estadoDelContrato(presupuestoData.id, oldBudget);
      if (contrato === 'no-se-sabe') return { success: false, error: NO_SE_PUDO_COMPROBAR_EL_CONTRATO };
      if (contrato === 'firmado') {
        return { success: false, error: 'No se puede cambiar el tipo de ajuste con el contrato firmado.' };
      }
    }
    const estructuraCambio = hasBudgetStructureChanged(oldBudget, presupuestoData);
    if (estructuraCambio) {
      if (oldBudget.estado === 'Facturado') {
        return {
          success: false,
          error: 'El presupuesto ya está facturado; no se pueden modificar sus ítems, invitados ni descuentos sin editar o anular su factura.',
        };
      }
      const contrato = await estadoDelContrato(presupuestoData.id, oldBudget);
      if (contrato === 'no-se-sabe') return { success: false, error: NO_SE_PUDO_COMPROBAR_EL_CONTRATO };
      if (contrato === 'firmado') {
        return { success: false, error: 'El presupuesto no se puede modificar porque tiene un contrato firmado.' };
      }
    }

    const preserveStoredTotal = Boolean(
      options.preserveStoredTotal ||
      (!estructuraCambio && ((oldBudget as Presupuesto & { preserveTotal?: boolean }).preserveTotal || oldBudget.estado === 'Facturado'))
    );

    // La misma cuenta que usan las aprobaciones del portal (`cuentaDelPresupuesto`).
    const cuenta = cuentaDelPresupuesto(presupuestoData);
    const updated: Presupuesto = normalizePresupuestoFinancials({
        ...presupuestoData,
        itemsPresupuestados: preserveStoredTotal && oldBudget.estado === 'Facturado' ? oldBudget.itemsPresupuestados : cuenta.items,
        costoTotalEstimado: preserveStoredTotal && oldBudget.estado === 'Facturado' ? oldBudget.costoTotalEstimado : cuenta.subtotal,
        // Facturado: el total es el de la factura; lo que mande la pantalla no lo cambia (revision de Claude, 25/11/2026).
        totalConDescuento: preserveStoredTotal
          ? roundMoney(oldBudget.estado === 'Facturado' ? oldBudget.totalConDescuento : (presupuestoData.totalConDescuento ?? oldBudget.totalConDescuento))
          : cuenta.totalConDescuento
    }, { preserveStoredTotal });

    let avisoCrm: string | undefined;
    try {
        const syncRes = await findLeadByBudgetOrCreate(updated);
        updated.leadId = syncRes.lead.id;
    } catch (e) {
        console.warn("CRM Sync error during update", e);
        avisoCrm = 'El presupuesto se guardó, pero no se pudo actualizar el seguimiento comercial del cliente.';
    }

    // Lo que deciden sus propios caminos no lo vuelve atrás un formulario abierto de antes: la
    // factura (markPresupuestoAsFacturado) y la firma del contrato. Antes, guardar una pantalla vieja
    // devolvía un presupuesto Facturado a su estado anterior y perdía el número de factura
    // (auditoría contable 22/10).
    if (oldBudget.estado === 'Facturado') {
      updated.estado = 'Facturado';
      updated.ajusteAnualActivo = oldBudget.ajusteAnualActivo ?? updated.ajusteAnualActivo;
    }
    if (oldBudget.invoiceId) updated.invoiceId = oldBudget.invoiceId;
    if (oldBudget.versionDeEnlace !== undefined && updated.versionDeEnlace === undefined) updated.versionDeEnlace = oldBudget.versionDeEnlace;
    const firmaGuardada = (oldBudget as Presupuesto & { fechaFirmaContrato?: string }).fechaFirmaContrato;
    if (firmaGuardada) (updated as Presupuesto & { fechaFirmaContrato?: string }).fechaFirmaContrato = firmaGuardada;

    presupuestos[index] = updated;
    try {
      await writeData(PRESUPUESTOS_FILE, presupuestos);
    } catch (writeError: any) {
      console.error("Error updating presupuesto:", writeError);
      return { success: false, error: writeError.message || "Error al actualizar el presupuesto." };
    }

    await syncLinkedFiesta(updated);

    if (updated.estado === 'Aceptado' && oldBudget.estado !== 'Aceptado') {
      await sumarMomentoSimulador('venta').catch(() => undefined);
    }

    if (updated.estado === 'Aceptado' && updated.leadId) {
      try {
        await avanzarProspectoPorVenta(updated.leadId, {
          getStages: getCrmStages,
          mutateLead: (id, fn) =>
            mutateDataItem('crm-leads.json', 'prospectos', id, (actual) => fn(actual) ?? actual),
        });
      } catch (err) {
        console.warn('avanzarProspectoPorVenta:', err);
      }
    }

    return { success: true, id: updated.id, presupuesto: updated, ...(avisoCrm ? { avisoCrm } : {}) };
  }
}

/** Soft-delete: marks the presupuesto as archived so it disappears from active lists. */
export async function archivePresupuesto(id: string): Promise<{ success: boolean; error?: string }> {
  const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD, PERMISOS.CRM);
  if (!auth.success) return { success: false, error: auth.error };
  // Archivar es reversible y es tarea de rutina del equipo: no se restringe a
  // admin. La proteccion real de esta accion es el contrato firmado, mas abajo.
  // El borrado definitivo (`deletePresupuesto`) si queda solo para admin.
  const contrato = await estadoDelContrato(id);
  if (contrato === 'no-se-sabe') return { success: false, error: NO_SE_PUDO_COMPROBAR_EL_CONTRATO };
  if (contrato === 'firmado') {
    return { success: false, error: 'No se puede archivar un presupuesto con contrato firmado.' };
  }

  return await presupuestosMutex.runExclusive(async () => {
    const all = await getPresupuestos(true);
    const index = all.findIndex(p => p.id === id);
    if (index === -1) return { success: false, error: 'Presupuesto no encontrado.' };
    all[index] = {
      ...all[index],
      archived: true,
      archivedAt: new Date().toISOString(),
      versionDeEnlace: (all[index].versionDeEnlace ?? 0) + 1,
    };
    try {
      await writeData(PRESUPUESTOS_FILE, all);
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message || 'Error al archivar.' };
    }
  });
}

export async function apagarEnlacePresupuesto(id: string): Promise<{ success: boolean; error?: string }> {
  const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD);
  if (!auth.success) return { success: false, error: auth.error };

  return await presupuestosMutex.runExclusive(async () => {
    const all = await getPresupuestos(true);
    const index = all.findIndex(p => p.id === id);
    if (index === -1) return { success: false, error: 'Presupuesto no encontrado.' };
    all[index] = {
      ...all[index],
      versionDeEnlace: (all[index].versionDeEnlace ?? 0) + 1,
    };
    try {
      await writeData(PRESUPUESTOS_FILE, all);
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message || 'Error al apagar el enlace.' };
    }
  });
}

/** Hard-delete: permanently removes the presupuesto and cleans up CRM lead references and linked fiesta. */
export async function deletePresupuesto(id: string): Promise<{ success: boolean; error?: string; aviso?: string }> {
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error };
  if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Solo administradores pueden eliminar presupuestos.' };

  return await presupuestosMutex.runExclusive(async () => {
    const all = await getPresupuestos(true);
    const target = all.find(p => p.id === id);
    if (!target) return { success: false, error: 'Presupuesto no encontrado para eliminar.' };

    const firmadoPorInfo = Boolean(target.contractSignatureInfo?.isSigned);
    const tieneCobros = (target.pagosCliente?.length || 0) > 0;
    if (firmadoPorInfo || tieneCobros) {
      return {
        success: false,
        error: 'Este presupuesto tiene cobros o contrato firmado. Archivalo en lugar de borrarlo.',
      };
    }

    const contrato = await estadoDelContrato(id);
    if (contrato === 'no-se-sabe') return { success: false, error: NO_SE_PUDO_COMPROBAR_EL_CONTRATO };
    if (contrato === 'firmado') {
      return {
        success: false,
        error: 'Este presupuesto tiene cobros o contrato firmado. Archivalo en lugar de borrarlo.',
      };
    }

    // Orden 249, bloque 2: lo leído arriba puede estar viejo si otro servidor cobró en el medio. Se
    // vuelve a mirar el presupuesto y se lo borra en la MISMA transacción de la base: si ya tiene un
    // cobro o la firma, no se borra.
    if (process.env.AK_USE_LOCAL_JSON_ONLY !== 'true') {
      const { dbAdmin } = await import('@/lib/firebase/server');
      if (dbAdmin) {
        let bloqueado = false;
        try {
          await dbAdmin.runTransaction(async (transaction: any) => {
            bloqueado = false;
            const ref = dbAdmin.collection('presupuestos').doc(id);
            const snap = await transaction.get(ref);
            if (!snap.exists) return;
            const actual = (typeof snap.data === 'function' ? snap.data() : snap.data) as Presupuesto;
            if ((actual.pagosCliente?.length || 0) > 0 || actual.contractSignatureInfo?.isSigned) {
              bloqueado = true;
              return;
            }
            transaction.delete(ref);
          });
        } catch (txError: any) {
          const msg = String(txError?.message || '');
          if (!msg.includes('Could not load the default credentials') && !msg.includes('default credentials')) {
            return { success: false, error: 'No se pudo comprobar si el presupuesto tiene cobros. No se borró.' };
          }
        }
        if (bloqueado) {
          return { success: false, error: 'Este presupuesto tiene cobros o contrato firmado. Archivalo en lugar de borrarlo.' };
        }
      }
    }

    const remaining = all.filter(p => p.id !== id);
    try {
      await writeData(PRESUPUESTOS_FILE, remaining);
    } catch (writeError: any) {
      console.error("Error deleting presupuesto:", writeError);
      return { success: false, error: writeError.message || "Error al eliminar el presupuesto." };
    }

    // Explicitly delete the Firestore document to avoid it being restored on the next read
    // (the empty-array safety guard in syncToFirestore can prevent orphan deletion when remaining is []).
    try {
      await forceDeleteDocFromFirestore('presupuestos', id);
    } catch (e) {
      // Non-fatal: the writeData above already updated the canonical list
      console.warn('Could not force-delete presupuesto doc from Firestore:', e);
    }

    // Clean up CRM lead reference to avoid dangling pointer
    if (target?.leadId) {
      try {
        type CrmLeadRaw = { id: string; presupuestoId?: string; presupuestoEstado?: string; [key: string]: unknown };
        const allLeads = await readData<CrmLeadRaw[]>('crm-leads.json', []);
        const idx = allLeads.findIndex(l => l.id === target.leadId);
        if (idx !== -1) {
          // En `undefined` y no sacados: la base guarda las listas con merge y un campo que no viene sigue vivo.
          allLeads[idx] = { ...allLeads[idx], presupuestoId: undefined, presupuestoEstado: undefined };
          await writeData('crm-leads.json', allLeads);
        }
      } catch (e) {
        // Non-fatal: log and continue
        console.warn('Could not clean CRM lead presupuestoId after delete:', e);
      }
    }

    // Unlink any fiesta that was linked to this presupuesto to keep planner sync healthy.
    if (target) {
      try {
        const allFiestas = await getAllFiestas();
        const linked = allFiestas.filter(f => f.presupuestoId === id);
        for (const fiesta of linked) {
          // Desenganchar el presupuesto de su fiesta: si no se guarda, la fiesta
          // sigue apuntando a un presupuesto que ya no esta.
          const desenganchado = await saveFiesta({ ...fiesta, presupuestoId: undefined });
          if (!desenganchado.success) {
            console.error('La fiesta siguio apuntando a un presupuesto que ya no esta:', desenganchado.error);
          }
        }
      } catch (e) {
        // Non-fatal: log and continue
        console.warn('Could not unlink fiesta presupuestoId after delete:', e);
      }
    }

    return { success: true };
  });
}

export async function markPresupuestoAsFacturado(
  presupuestoId: string,
  invoiceId: string
): Promise<{ success: boolean; error?: string; suggestContractFlow?: boolean }> {
  return await presupuestosMutex.runExclusive(async () => {
    const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD);
    if (!auth.success) return { success: false, error: auth.error };
    let presupuestos = await getPresupuestos(true);
    const index = presupuestos.findIndex(p => p.id === presupuestoId);

    if (index === -1) {
      return { success: false, error: "No encontrado" };
    }

    presupuestos[index].estado = 'Facturado';
    presupuestos[index].invoiceId = invoiceId;
    presupuestos[index].ajusteAnualActivo = true;

    try {
      const syncRes = await findLeadByBudgetOrCreate(presupuestos[index]);
      presupuestos[index].leadId = syncRes.lead.id;
    } catch (e) {
      console.warn("CRM Sync error on invoice", e);
    }

    try {
      await writeData(PRESUPUESTOS_FILE, presupuestos);
    } catch (writeError: any) {
      console.error("Error saving presupuesto on invoice:", writeError);
      return { success: false, error: writeError.message || "Error al actualizar el estado del presupuesto." };
    }

    // Sincronizar con la fiesta si ya existe. No crear una nueva fiesta
    // automáticamente sin contrato firmado: el flujo de contratación debe
    // iniciarse desde el CRM con confirmBookingWithContract.
    try {
      const fiestas = await getAllFiestas();
      const existingFiesta = fiestas.find(f => f.presupuestoId === presupuestoId);

      if (existingFiesta) {
        await syncFiestaFromBudget(existingFiesta.id);
        return { success: true };
      }

      // No hay evento creado aún → sugerir flujo de contratación al llamador
      return { success: true, suggestContractFlow: true };
    } catch (e) {
      console.warn("Error syncing fiesta on invoice", e);
    }

    return { success: true };
  });
}

export async function recalculatePresupuestoFromCatalog(presupuestoId: string): Promise<{ success: boolean; presupuesto?: Presupuesto; error?: string }> {
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error };
  // Cambia los precios del presupuesto: es de contabilidad (auditoría 66).
  if (!puede(auth.user, PERMISOS.CONTABILIDAD)) return { success: false, error: 'Tu perfil no puede cambiar precios de presupuestos.' };
  const presupuesto = await getPresupuestoById(presupuestoId);
  if (!presupuesto) return { success: false, error: 'No encontrado' };

  const catalogServices = await getServiciosEmpresa();
  const updatedItems = presupuesto.itemsPresupuestados.map(item => {
    const catalogItem = catalogServices.find(s => s.id === item.idServicioCatalogo);
    if (catalogItem) {
      const newPrice = catalogItem.precioVenta || catalogItem.precioPorPersona || catalogItem.precioBase || item.precioUnitario;
      return {
        ...item,
        precioUnitario: catalogItem.valorUnitarioEstimado || item.precioUnitario,
        precioUnitarioPresupuesto: newPrice,
      };
    }
    return item;
  });

  return await updatePresupuesto({ ...presupuesto, itemsPresupuestados: updatedItems });
}

/**
 * REGISTRAR UN COBRO DEL CLIENTE.
 *
 * **DOS COBROS AL MISMO TIEMPO PERDIAN UNO, Y LOS DOS DECIAN QUE SI.**
 * Hasta el 8 de septiembre de 2026 esta funcion leia el presupuesto, armaba la lista
 * de cobros y **recien despues** pedia el turno para guardar. Si dos personas cobraban
 * a la vez -o una cobraba a mano mientras entraba el aviso de Mercado Pago-, la
 * segunda guardaba su lista vieja **encima** de la primera: los dos veian "pago
 * registrado" y en el presupuesto quedaba uno solo. Plata cobrada que desaparecia.
 *
 * Ahora **todo pasa adentro del mismo turno**: se lee el estado de ese momento, se
 * controla el saldo, se agrega el cobro y se guarda, sin soltar el turno en el medio.
 *
 * Lo que NO cambio, a proposito: la regla del dueno de que dos cobros iguales del
 * mismo dia son dos cobros legitimos, y la deduplicacion de la copia que llega de la
 * factura.
 */
export async function addPagoToPresupuesto(
  presupuestoId: string,
  // El id se puede pasar cuando el cobro ya esta enganchado a otra cosa (la factura).
  pago: Omit<PagoCliente, 'id'> & { id?: string }
): Promise<{ success: boolean; presupuesto?: Presupuesto; error?: string }> {
  // Cobros: sólo contabilidad (Codex, auditoría 70, COB10). Antes alcanzaba la sesión y el
  // personal podía anotar un cobro confirmado y borrarlo.
  const auth = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!auth.ok) return { success: false, error: auth.error };

  // Un id que viene de afuera (identidad del intento, pregunta 58) tiene que tener forma segura.
  if (pago.id !== undefined && !/^[a-zA-Z0-9_-]{8,80}$/.test(pago.id)) {
    return { success: false, error: 'La identidad del cobro no es válida.' };
  }

  const referencia = pago.referencia?.trim() || undefined;
  let clienteNombre = '';
  let entroUnCobroNuevo = false as boolean;
  const cambio = await cambiarCobrosDelPresupuesto(presupuestoId, (presupuesto) => {
    clienteNombre = presupuesto.clienteNombre;
    entroUnCobroNuevo = false;
    const pagos = presupuesto.pagosCliente || [];

    // Reintento del mismo intento (la respuesta se perdió): ya está, no se vuelve a validar el saldo
    // contra un cobro que ya cuenta ni se agrega otro.
    if (pago.id && pagos.some((p) => p.id === pago.id)) return { sinCambios: true };

    // Mismo cobro mandado dos veces: no se duplica y no se avisa de nuevo.
    if (shouldDedupePaymentReference(referencia)) {
      const existente = pagos.find(
        (p) => p.referencia === referencia && p.estadoPago !== 'rechazado',
      );
      if (existente) return { sinCambios: true };
    }

    if (esEspejoDeFactura(referencia)) {
      const indiceGemelo = buscarGemeloCargadoAMano(pagos, pago);
      if (indiceGemelo >= 0) {
        /**
         * EL GEMELO SE TOMA, Y SI LA FACTURA LO CONFIRMA, QUEDA CONFIRMADO.
         *
         * Antes solo se le pegaba la referencia. Si el cobro cargado a mano estaba
         * "esperando confirmacion" y la factura lo traia confirmado, quedaba
         * confirmado en la factura y pendiente en el presupuesto: **el mismo cobro
         * en dos estados distintos**, y los saldos no cerraban.
         *
         * Solo se confirma cuando la evidencia viene de la factura, nunca porque el
         * cliente haya subido un comprobante.
         */
        const laFacturaLoConfirma = (pago.estadoPago ?? 'confirmado') === 'confirmado';
        return {
          pagos: pagos.map((existente, indice) => {
            if (indice !== indiceGemelo) return existente;
            const tomado = { ...existente, referencia };
            if (laFacturaLoConfirma && existente.estadoPago === 'pendiente_confirmacion') {
              return { ...tomado, estadoPago: 'confirmado' as const };
            }
            return tomado;
          }),
        };
      }
    }

    const validation = validatePaymentAgainstBudget(presupuesto, pago.monto, { includePendingForLimit: true });
    if (!validation.ok) return { error: validation.error || 'El cobro no entra en el presupuesto.' };

    if (pago.id && pagos.some((p) => p.id === pago.id)) return { sinCambios: true };
    const newPago: PagoCliente = {
      ...pago,
      id: pago.id || `pago_${presupuestoId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      monto: roundMoney(pago.monto),
      referencia,
      estadoPago: pago.estadoPago ?? 'confirmado',
    };
    entroUnCobroNuevo = true;
    return { pagos: [...pagos, newPago] };
  });

  // Se avisa solo cuando entro un cobro NUEVO: ni el repetido ni el gemelo de la factura.
  const resultado = cambio.success
    ? {
        success: true as const,
        presupuesto: cambio.presupuesto,
        avisar: cambio.cambio && entroUnCobroNuevo,
        clienteNombre,
      }
    : { success: false as const, error: cambio.error };

  if (resultado.success && 'avisar' in resultado && resultado.avisar) {
    const montoFmt = new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(pago.monto);
    createNotification({
      titulo: 'Pago Registrado',
      mensaje: `Pago de ${montoFmt} registrado para ${resultado.clienteNombre} (${pago.metodoPago}).`,
      href: `/presupuestos/${presupuestoId}/ver`,
      icono: 'ListChecks',
      tipo: 'exito',
      entidadRelacionadaId: presupuestoId,
      rolDestino: 'admin',
    }).catch(err => console.warn('Error creating payment notification:', err));
  }

  return resultado.success
    ? { success: true, presupuesto: resultado.presupuesto }
    : { success: false, error: resultado.error };
}

export async function deletePagoFromPresupuesto(
  presupuestoId: string,
  pagoId: string
): Promise<{ success: boolean; presupuesto?: Presupuesto; error?: string }> {
  // Cobros: sólo contabilidad (Codex, auditoría 70, COB10). Antes alcanzaba la sesión y el
  // personal podía anotar un cobro confirmado y borrarlo.
  const auth = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!auth.ok) return { success: false, error: auth.error };
  const cambio = await cambiarCobrosDelPresupuesto(presupuestoId, (presupuesto) => {
    const pagos = presupuesto.pagosCliente || [];
    const targetPago = pagos.find(p => p.id === pagoId);
    if (!targetPago) return { sinCambios: true };
    if (presupuesto.estado === 'Facturado' || presupuesto.invoiceId || esEspejoDeFactura(targetPago.referencia)) {
      return {
        error: 'Este presupuesto está facturado o tiene una factura vinculada: ajustá o eliminá el cobro desde su factura para no descuadrar la contabilidad.',
      };
    }
    return { pagos: pagos.filter(p => p.id !== pagoId) };
  });
  return cambio.success
    ? { success: true, presupuesto: cambio.presupuesto }
    : { success: false, error: cambio.error };
}

export interface ImportarPresupuestoOptions {
  crearFiesta?: boolean;
  senaManual?: number;
  eventoFechaOverride?: string;
}

type GuestBreakdown = {
  adultos: number;
  ninos: number;
  adolescentes: number;
  warnings: string[];
};

function parseImportedGuestBreakdown(texto: string, totalInvitados: number): GuestBreakdown {
  const lower = texto.toLowerCase();
  const warnings: string[] = [];

  const readCount = (patterns: RegExp[]) => {
    for (const pattern of patterns) {
      const match = lower.match(pattern);
      if (match) return Number(match[1] || match[2] || 0) || 0;
    }
    return 0;
  };

  const adultos = readCount([/(?:adultos?|mayores?)\D{0,20}(\d+)/, /(\d+)\s+(?:adultos?|mayores?)/]);
  const ninos = readCount([/(?:niños?|ninos?|menores?|infantiles?)\D{0,20}(\d+)/, /(\d+)\s+(?:niños?|ninos?|menores?|infantiles?)/]);
  const adolescentes = readCount([/(?:adolescentes?)\D{0,20}(\d+)/, /(\d+)\s+adolescentes?/]);
  const menores = ninos + adolescentes;

  if (adultos > 0 || menores > 0) {
    const resolvedAdultos = adultos > 0 ? adultos : Math.max(0, totalInvitados - menores);
    const resolvedTotal = resolvedAdultos + menores;
    if (totalInvitados > 0 && resolvedTotal !== totalInvitados) {
      warnings.push(`La importación detectó ${resolvedTotal} invitados discriminados, distinto al total ${totalInvitados}. Revisar adultos/niños.`);
    }
    return { adultos: resolvedAdultos, ninos, adolescentes, warnings };
  }

  if (totalInvitados > 0) {
    warnings.push('No se detectó desglose de adultos/niños/adolescentes. Se mantiene el total como adultos para no inventar menores.');
  }
  return { adultos: totalInvitados, ninos: 0, adolescentes: 0, warnings };
}

export async function importarPresupuestoDesdeTexto(
  texto: string,
  options: ImportarPresupuestoOptions = {}
): Promise<{
  success: boolean;
  presupuestoId?: string;
  fiestaId?: string;
  warnings?: string[];
  error?: string;
}> {
  const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD, PERMISOS.CRM);
  if (!auth.success) return { success: false, error: auth.error };
  if (!texto || texto.trim().length < 20) {
    return { success: false, error: 'El texto pegado está vacío o es demasiado corto.' };
  }

  const parsed = parseBudgetText(texto);

  // clienteNombre now defaults to 'Cliente' in the parser, so we always have something.
  // Only block if we got nothing at all useful.
  if (!parsed.clienteNombre && parsed.items.length === 0) {
    return {
      success: false,
      error: 'No se pudo detectar información válida en el texto. Revisá el formato.',
      warnings: parsed.warnings,
    };
  }

  if (options.senaManual !== undefined && options.senaManual !== null) {
    const s = Number(options.senaManual);
    if (!Number.isFinite(s) || s < 0) {
      return { success: false, error: 'El importe de la seña manual debe ser un número válido mayor o igual a 0.' };
    }
  }

  const eventoFecha = options.eventoFechaOverride || parsed.eventoFecha || '';
  const total = parsed.totalDeclarado;
  const senaPct = parsed.senaCondicion;
  const sena = options.senaManual !== undefined ? options.senaManual : Math.round(total * senaPct / 100);
  const guestBreakdown = parseImportedGuestBreakdown(texto, parsed.invitadosCantidad);
  parsed.warnings.push(...guestBreakdown.warnings);

  const notas = [
    parsed.notas,
    `Total declarado: $${total.toLocaleString('es-UY')}`,
    `Seña: $${sena.toLocaleString('es-UY')} (${senaPct}%)`,
    `Saldo: $${(total - sena).toLocaleString('es-UY')}`,
  ].filter(Boolean).join(' | ');

  const budgetData: Omit<Presupuesto, 'id'> = {
    clienteNombre: parsed.clienteNombre,
    eventoTipo: parsed.eventoTipo || 'Otro',
    eventoFecha,
    invitadosCantidad: parsed.invitadosCantidad,
    invitadosAdultos: guestBreakdown.adultos,
    invitadosNinos: guestBreakdown.ninos,
    invitadosAdolescentes: guestBreakdown.adolescentes,
    salonFiestas: parsed.salonFiestas || '',
    itemsPresupuestados: parsed.items as ItemPresupuestado[],
    costoTotalEstimado: total,
    totalConDescuento: total,
    notas,
    estado: 'Borrador',
    timestamp: new Date().toISOString(),
    source: 'manual',
  };

  const presupuestoResult = await savePresupuesto(budgetData, { source: 'manual', preserveTotal: total > 0 });
  if (!presupuestoResult.success || !presupuestoResult.id) {
    return {
      success: false,
      error: presupuestoResult.error || 'Error al guardar el presupuesto.',
      warnings: parsed.warnings,
    };
  }

  const presupuestoId = presupuestoResult.id;
  let fiestaId: string | undefined;

  if (options.crearFiesta) {
    try {
      const newFiesta: FiestaEnPlanificacion = {
        ...initialFiestaActualData,
        id: `fiesta_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        presupuestoId,
        estado: 'En Planificación',
        configuracion: {
          ...initialFiestaActualData.configuracion,
          nombreEvento: buildFiestaNameFromBudget(parsed),
          tipoCelebracion: parsed.eventoTipo || 'Otro',
          fechaEvento: eventoFecha,
          invitadosEstimados: parsed.invitadosCantidad,
          invitadosAdultos: guestBreakdown.adultos,
          invitadosNinos: guestBreakdown.ninos,
          invitadosAdolescentes: guestBreakdown.adolescentes,
          presupuestoEstimado: total,
          nombreLugar: parsed.salonFiestas || '',
          clienteId: presupuestoResult.leadId,
          clienteNombre: parsed.clienteNombre,
        },
        modulosContratados: { ...defaultModulosContratados },
      };

      const fiestaResult = await saveFiesta(newFiesta);
      if (fiestaResult.success && fiestaResult.fiesta) {
        fiestaId = fiestaResult.fiesta.id;
        // no-mira-el-resultado: es un aviso en el panel interno; si no entra no cambia ningun dato
        await createNotification({
          mensaje: `Nuevo evento creado desde presupuesto importado: ${newFiesta.configuracion.nombreEvento}`,
          href: `/fiestas/nueva?fiestaId=${fiestaId}`,
          icono: 'PartyPopper',
        });
      } else {
        parsed.warnings.push(`El presupuesto se creó pero no se pudo crear la fiesta: ${fiestaResult.error}`);
      }
    } catch (e: any) {
      parsed.warnings.push(`El presupuesto se creó pero hubo un error al crear la fiesta: ${e.message}`);
    }
  }

  return {
    success: true,
    presupuestoId,
    fiestaId,
    warnings: parsed.warnings.length > 0 ? parsed.warnings : undefined,
  };
}

export async function createFiestaFromPresupuesto(
  presupuestoId: string
): Promise<{ success: boolean; fiestaId?: string; error?: string }> {
  const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD, PERMISOS.ORGANIZACION);
  if (!auth.success) return { success: false, error: auth.error };
  const presupuesto = await getPresupuestoById(presupuestoId);
  if (!presupuesto) return { success: false, error: 'Presupuesto no encontrado.' };

  // El chequeo "ya existe una fiesta de este presupuesto" y la creacion van juntos bajo un turno:
  // dos toques seguidos creaban dos fiestas del mismo presupuesto.
  return fiestasDesdePresupuestoMutex.runExclusive(async () => {
  const allFiestas = await getAllFiestas();
  const existing = allFiestas.find(f => f.presupuestoId === presupuestoId);
  if (existing) {
    const syncResult = await syncFiestaFromBudget(existing.id);
    if (!syncResult.success) {
      return {
        success: false,
        fiestaId: existing.id,
        error: syncResult.error || 'La fiesta existe, pero no se pudo sincronizar con el presupuesto.',
      };
    }
    return { success: true, fiestaId: existing.id };
  }

  const newFiesta: FiestaEnPlanificacion = {
    ...initialFiestaActualData,
    id: `fiesta_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    presupuestoId,
    estado: 'En Planificación',
    configuracion: {
      ...initialFiestaActualData.configuracion,
      nombreEvento: buildFiestaNameFromBudget(presupuesto),
      tipoCelebracion: presupuesto.eventoTipo,
      fechaEvento: presupuesto.eventoFecha || '',
      invitadosEstimados: presupuesto.invitadosCantidad,
      invitadosAdultos: presupuesto.invitadosAdultos,
      invitadosNinos: presupuesto.invitadosNinos,
      invitadosAdolescentes: presupuesto.invitadosAdolescentes,
      presupuestoEstimado: presupuesto.totalConDescuento ?? presupuesto.costoTotalEstimado,
      nombreLugar: presupuesto.salonFiestas || '',
      clienteId: presupuesto.leadId,
      clienteNombre: presupuesto.clienteNombre,
    },
    modulosContratados: { ...defaultModulosContratados },
  };

  const result = await saveFiesta(newFiesta);
  if (!result.success || !result.fiesta) {
    return { success: false, error: result.error || 'Error al crear el evento.' };
  }

  const syncResult = await syncFiestaFromBudget(result.fiesta.id);
  if (!syncResult.success) {
    return {
      success: false,
      fiestaId: result.fiesta.id,
      error: syncResult.error || 'La fiesta se creó, pero no se pudo completar la sincronización del presupuesto.',
    };
  }

  // no-mira-el-resultado: es un aviso en el panel interno; si no entra no cambia ningun dato
  await createNotification({
    mensaje: `Nuevo evento creado desde presupuesto: ${newFiesta.configuracion.nombreEvento}`,
    href: `/fiestas/nueva?fiestaId=${result.fiesta.id}`,
    icono: 'PartyPopper',
  });

  return { success: true, fiestaId: result.fiesta.id };
  });
}

export async function approvePresupuesto(
  presupuestoId: string
): Promise<{ success: boolean; error?: string }> {
  return await presupuestosMutex.runExclusive(async () => {
    try {
      const auth = await verifySessionConPermiso(PERMISOS.CONTABILIDAD);
      if (!auth.success) return { success: false, error: auth.error };
      // "Enviar" no puede bajar un presupuesto que ya es contrato: ni uno Aceptado o Facturado, ni
      // uno con la firma o con cobros confirmados. Se decide adentro de la transaccion, sobre el
      // dato recien leido (12/10/2026).
      let rechazo: string | undefined;
      const resultado = await mutarPresupuesto(presupuestoId, (actual) => {
        rechazo = undefined;
        const tieneCobros = (actual.pagosCliente || []).some(isConfirmedClientPayment);
        if (actual.estado === 'Aceptado' || actual.estado === 'Facturado' || actual.fechaFirmaContrato || tieneCobros) {
          rechazo = 'Este presupuesto ya está aceptado o tiene contrato o cobros: no se puede volver a marcar como enviado.';
          return null;
        }
        return { ...actual, estado: 'Enviado' };
      });
      if (!resultado.encontrado) return { success: false, error: 'Presupuesto no encontrado' };
      if (rechazo) return { success: false, error: rechazo };

      // Automation: fire presupuesto_enviado rules (non-blocking)
      const p = resultado.presupuesto as Presupuesto;
      const sendPhone = await (async () => {
        if ((p as any).clienteTelefono) return normalizeUruguayPhone((p as any).clienteTelefono);
        if (p.leadId) {
          try {
            const leads = await readData<any[]>('crm-leads.json', []);
            const lead = leads.find((l) => l.id === p.leadId);
            if (lead?.telefono) return normalizeUruguayPhone(lead.telefono);
          } catch {}
        }
        return '';
      })();

      triggerWhatsAppAutomation('presupuesto_enviado', {
        targetId: p.leadId || presupuestoId,
        targetName: p.clienteNombre,
        targetPhone: sendPhone,
        targetType: 'prospecto',
        leadId: p.leadId,
        nombre: p.clienteNombre,
        fechaEvento: p.eventoFecha,
        link: `/presupuestos/${presupuestoId}/ver`,
      }).catch(err => console.warn('Error firing presupuesto_enviado automation:', err));

      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  });
}

// ── Payment confirmation/rejection actions ──────────────────────────

export async function addPagoClienteFromPortal(
  presupuestoId: string,
  pago: Omit<PagoCliente, 'id' | 'estadoPago'> & { id?: string },
  token?: string
): Promise<{ success: boolean; presupuesto?: Presupuesto; error?: string }> {
  // Lo carga el equipo en nombre del cliente: es un cobro, va con contabilidad (auditoría 70).
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) return { success: false, error: permiso.error };
  if (pago.id !== undefined && !/^[a-zA-Z0-9_-]{8,80}$/.test(pago.id)) {
    return { success: false, error: 'La identidad del cobro no es válida.' };
  }
  const presupuesto = await getPresupuestoById(presupuestoId, token);
  if (!presupuesto) return { success: false, error: 'Presupuesto no encontrado' };

  let entroUnCobroNuevo = false as boolean;
  const cambio = await cambiarCobrosDelPresupuesto(presupuestoId, (actual) => {
    entroUnCobroNuevo = false;
    // Reintento del mismo intento (pregunta 58): ya está, no se agrega otro ni se avisa de nuevo.
    if (pago.id && (actual.pagosCliente || []).some((p) => p.id === pago.id)) return { sinCambios: true };
    const validation = validatePaymentAgainstBudget(actual, pago.monto, { includePendingForLimit: true });
    if (!validation.ok) return { error: validation.error || 'El cobro no entra en el presupuesto.' };
    const newPago: PagoCliente = {
      ...pago,
      id: pago.id || `pago_${presupuestoId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      monto: roundMoney(pago.monto),
      estadoPago: 'pendiente_confirmacion',
    };
    entroUnCobroNuevo = true;
    return { pagos: [...(actual.pagosCliente || []), newPago] };
  });
  const result = cambio.success
    ? { success: true, presupuesto: cambio.presupuesto }
    : { success: false, error: cambio.error };

  if (result.success && entroUnCobroNuevo) {
    const montoFmt = new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(pago.monto);
    createNotification({
      titulo: 'Pago Informado por Cliente',
      mensaje: `${presupuesto.clienteNombre} informó un pago de ${montoFmt} (${pago.metodoPago}). Pendiente de confirmación.`,
      href: `/pagos-rapidos`,
      icono: 'ListChecks',
      tipo: 'aviso',
      entidadRelacionadaId: presupuestoId,
      rolDestino: 'admin',
    }).catch(err => console.warn('Error creating client payment notification:', err));
  }

  return result;
}

export async function confirmPagoCliente(
  presupuestoId: string,
  pagoId: string
): Promise<{ success: boolean; presupuesto?: Presupuesto; error?: string }> {
  // Cobros: sólo contabilidad (Codex, auditoría 70, COB10). Antes alcanzaba la sesión y el
  // personal podía anotar un cobro confirmado y borrarlo.
  const auth = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!auth.ok) return { success: false, error: auth.error };
  let monto = 0;
  const cambio = await cambiarCobrosDelPresupuesto(presupuestoId, (presupuesto) => {
    const pagos = presupuesto.pagosCliente || [];
    const pagoIndex = pagos.findIndex(p => p.id === pagoId);
    if (pagoIndex === -1) return { error: 'Pago no encontrado' };
    monto = pagos[pagoIndex].monto;
    // Dos personas confirmando el mismo pago: el segundo no cambia nada.
    if (pagos[pagoIndex].estadoPago === 'confirmado') return { sinCambios: true };
    const validation = validatePaymentAgainstBudget(presupuesto, pagos[pagoIndex].monto, { excludePaymentId: pagoId });
    if (!validation.ok) return { error: validation.error || 'El cobro no entra en el presupuesto.' };
    return {
      pagos: pagos.map((p, i) => i === pagoIndex ? { ...p, estadoPago: 'confirmado' as EstadoPago, motivoRechazo: undefined } : p),
    };
  });
  const result = cambio.success
    ? { success: true, presupuesto: cambio.presupuesto }
    : { success: false, error: cambio.error };
  const presupuesto = cambio.success ? cambio.presupuesto : undefined;

  if (result.success && presupuesto && cambio.success && cambio.cambio) {
    const montoFmt = new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(monto);
    createNotification({
      titulo: 'Pago Confirmado',
      mensaje: `Pago de ${montoFmt} confirmado para ${presupuesto.clienteNombre}.`,
      href: `/presupuestos/${presupuestoId}/estado-de-cuenta`,
      icono: 'ListChecks',
      tipo: 'exito',
      entidadRelacionadaId: presupuestoId,
      rolDestino: 'admin',
    }).catch(err => console.warn('Error creating payment confirmation notification:', err));
  }

  return result;
}

export async function rejectPagoCliente(
  presupuestoId: string,
  pagoId: string,
  motivo: string
): Promise<{ success: boolean; presupuesto?: Presupuesto; error?: string }> {
  // Cobros: sólo contabilidad (Codex, auditoría 70, COB10). Antes alcanzaba la sesión y el
  // personal podía anotar un cobro confirmado y borrarlo.
  const auth = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!auth.ok) return { success: false, error: auth.error };
  const safeMotivo = motivo.trim() || 'Pago rechazado por administracion';
  const cambio = await cambiarCobrosDelPresupuesto(presupuestoId, (actual) => {
    const pagos = actual.pagosCliente || [];
    const pagoActual = pagos.find(p => p.id === pagoId);
    if (!pagoActual) return { error: 'Pago no encontrado' };
    // Auditoría contable 17/11/2026: con una pantalla vieja o dos personas a la vez se podía rechazar un cobro ya
    // confirmado, y el saldo del cliente subía sin que nadie devolviera la plata. Un cobro confirmado no se rechaza.
    if (pagoActual.estadoPago === 'confirmado') {
      return { error: 'Ese pago ya está confirmado: no se puede rechazar. Si hubo un error, registrá un ajuste aparte.' };
    }
    if (pagoActual.estadoPago === 'rechazado') return { sinCambios: true };
    return {
      pagos: pagos.map(pago =>
        pago.id === pagoId
          ? { ...pago, estadoPago: 'rechazado' as EstadoPago, motivoRechazo: safeMotivo }
          : pago
      ),
    };
  });
  const result = cambio.success
    ? { success: true, presupuesto: cambio.presupuesto }
    : { success: false, error: cambio.error };
  const presupuesto = cambio.success ? cambio.presupuesto : undefined;

  if (result.success && presupuesto) {
    createNotification({
      titulo: 'Pago Rechazado',
      mensaje: `Pago rechazado para ${presupuesto.clienteNombre}. Motivo: ${safeMotivo}`,
      href: `/presupuestos/${presupuestoId}/ver`,
      icono: 'ListChecks',
      tipo: 'aviso',
      entidadRelacionadaId: presupuestoId,
      rolDestino: 'admin',
    }).catch(err => console.warn('Error creating payment rejection notification:', err));
  }

  return result;
}

export async function getPresupuestosWithPendingPayments(): Promise<Presupuesto[]> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  if (!puede(auth.user, PERMISOS.CONTABILIDAD)) throw new Error('Tu perfil no tiene acceso a los cobros.');
  const presupuestos = await getPresupuestos();
  return presupuestos.filter(p =>
    (p.pagosCliente || []).some(pago => pago.estadoPago === 'pendiente_confirmacion')
  );
}

/**
 * Deletes ALL presupuestos permanently from Firestore.
 * This is a destructive admin-only operation and requires explicit confirmation in the UI.
 */
export async function resetAllPresupuestos(): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
  // El auditor prueba todo menos los borrados masivos (17/11/2026).
  await (await import('@/lib/auth/solo-lectura')).exigirQueNoBorreTodo();
  try {
    const auth = await verifySession();
    if (!auth.success) return { success: false, error: auth.error };
    if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Solo administradores pueden formatear la base de datos de presupuestos.' };

    return await presupuestosMutex.runExclusive(async () => {
      const all = await getPresupuestos(true);
      const deletedIds = new Set(all.map(p => p.id));
      const deletedCount = all.length;

      // Directly delete all docs from Firestore — bypasses the empty-array safety guard
      // in syncToFirestore that would otherwise prevent deletion of existing documents.
      try {
        await forceDeleteCollectionFromFirestore('presupuestos');
      } catch (e) {
        // Non-fatal: fall through to local JSON cleanup and CRM cleanup.
        logger.warn('[Presupuestos] forceDeleteCollectionFromFirestore falló, se continúa con limpieza local:', e);
      }

      // Keep local JSON fallbacks in sync so the UI doesn't resurrect deleted presupuestos.
      try {
        const fs = await import('fs/promises');
        const path = await import('path');
        const localCandidates = [
          path.join(process.cwd(), 'data', PRESUPUESTOS_FILE),
          path.join(process.cwd(), 'src', 'data', PRESUPUESTOS_FILE),
        ];
        for (const localPath of localCandidates) {
          try {
            await fs.writeFile(localPath, JSON.stringify([], null, 2), 'utf-8');
          } catch {
            // ignore missing local fallback file
          }
        }
      } catch {
        // ignore local fallback write errors in restricted environments
      }

      // Clean stale CRM references to deleted presupuestos within CRM turn.
      await conTurnoCrm(async () => {
        type CrmLeadRaw = {
          presupuestoId?: string;
          presupuestoEstado?: string;
          budgetSource?: unknown;
          lastBudgetAt?: unknown;
          presupuestoVecesVisto?: unknown;
          presupuestoVistoAt?: unknown;
          [key: string]: unknown;
        };
        const leads = await readData<CrmLeadRaw[]>('crm-leads.json', []);
        let huboCambios = false;
        const cleanedLeads = leads.map((lead) => {
          if (lead.presupuestoId && (deletedIds.size === 0 || deletedIds.has(lead.presupuestoId))) {
            huboCambios = true;
            // En `undefined` (no sacados del objeto): la base guarda las listas con merge y un
            // campo que no viene se queda vivo; en `undefined` se borra de verdad.
            return {
              ...lead,
              presupuestoId: undefined,
              presupuestoEstado: undefined,
              budgetSource: undefined,
              lastBudgetAt: undefined,
              presupuestoVecesVisto: undefined,
              presupuestoVistoAt: undefined,
            };
          }
          return lead;
        });
        if (huboCambios) {
          await writeData('crm-leads.json', cleanedLeads);
        }
      });

      // Unlink fiestas that referenced deleted presupuestos to keep planner synchronization healthy.
      const allFiestas = await getAllFiestas();
      const fiestasToUnlink = allFiestas.filter(fiesta => fiesta.presupuestoId && (deletedIds.size === 0 || deletedIds.has(fiesta.presupuestoId)));
      for (const fiesta of fiestasToUnlink) {
        // Desenganchar el presupuesto de su fiesta: si no se guarda, la fiesta
        // sigue apuntando a un presupuesto que ya no esta.
        const desenganchado = await saveFiesta({ ...fiesta, presupuestoId: undefined });
        if (!desenganchado.success) {
          console.error('La fiesta siguio apuntando a un presupuesto que ya no esta:', desenganchado.error);
        }
      }

      logger.info('[Presupuestos] Todos los presupuestos eliminados por admin.', { deletedCount });
      return { success: true, deletedCount };
    });
  } catch (error: any) {
    logger.error('[Presupuestos] Error al reiniciar presupuestos:', error);
    return { success: false, error: error.message || 'Error al reiniciar los presupuestos.' };
  }
}
