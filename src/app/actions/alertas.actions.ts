'use server';

import { getAllFiestas } from '@/app/actions/fiesta/fiesta.actions';
import { esFiestaDemo, esFiestaDePrueba, esFiestaPasada } from '@/lib/events/event-ordering';
import { getActivosFijos } from '@/app/actions/activos-fijos';
import { evaluarReglasParaFiesta, evaluarReglasParaTodasLasFiestas } from '@/lib/automatizaciones-engine';
import type { AlertaAutomatica } from '@/types/automatizaciones';
import { readData, writeData } from '@/lib/data-service';
import * as logger from '@/lib/logger';
import { requireAppSession } from '@/lib/auth/require-session';

const ALERTAS_LEIDAS_FILE = 'alertas-leidas.json';
const ALERTAS_DESCARTADAS_FILE = 'alertas-descartadas.json';
const PRIORIDADES_DESCARTADAS_FILE = 'prioridades-descartadas.json';

function esAlertaDeCobroPendiente(alerta: AlertaAutomatica): boolean {
  const id = String(alerta.id || '');
  return id.startsWith('cuota-vencida_') || id.startsWith('saldo-pendiente-evento-cercano_');
}

function filtrarAlertasDeFiestasPasadas(
  alertas: AlertaAutomatica[],
  fiestasPorId: Map<string, { configuracion?: { fechaEvento?: string } }>,
): AlertaAutomatica[] {
  return alertas.filter((alerta) => {
    const fiesta = fiestasPorId.get(alerta.fiestaId);
    if (!fiesta || !esFiestaPasada(fiesta)) return true;
    return esAlertaDeCobroPendiente(alerta);
  });
}

export async function getAlertasGlobales(): Promise<AlertaAutomatica[]> {
  await requireAppSession();
  try {
    let errorActivos = false;
    const fiestas = await getAllFiestas();
    let activos: any[] = [];
    try {
      activos = await getActivosFijos();
    } catch {
      errorActivos = true;
      activos = [];
    }
    // Only active (non-archived, non-demo, non-test) fiestas. Evalúa mantenimiento-equipo-vencido con activos fijos
    const activas = fiestas.filter(
      (f) => !f.generadoDesdeHistorico && !esFiestaDemo(f) && !esFiestaDePrueba(f),
    );
    const fiestasPorId = new Map(activas.map((f) => [f.id, f]));
    const resultado = filtrarAlertasDeFiestasPasadas(
      evaluarReglasParaTodasLasFiestas(activas, undefined, activos),
      fiestasPorId,
    );
    if (errorActivos) {
      (resultado as any).lecturaIncompleta = true;
    }
    return resultado;
  } catch {
    return [];
  }
}

export async function getAlertasPorFiesta(fiestaId: string): Promise<AlertaAutomatica[]> {
  await requireAppSession();
  try {
    let errorActivos = false;
    const fiestas = await getAllFiestas();
    let activos: any[] = [];
    try {
      activos = await getActivosFijos();
    } catch {
      errorActivos = true;
      activos = [];
    }
    const fiesta = fiestas.find(f => f.id === fiestaId);
    if (!fiesta || fiesta.generadoDesdeHistorico || esFiestaDemo(fiesta) || esFiestaDePrueba(fiesta)) {
      return [];
    }
    // Evalúa reglas por fiesta incluyendo mantenimiento-equipo-vencido
    const fiestasPorId = new Map([[fiesta.id, fiesta]]);
    const resultado = filtrarAlertasDeFiestasPasadas(
      evaluarReglasParaFiesta(fiesta, undefined, activos),
      fiestasPorId,
    );
    if (errorActivos) {
      (resultado as any).lecturaIncompleta = true;
    }
    return resultado;
  } catch {
    return [];
  }
}

export async function marcarAlertaLeida(alertaId: string): Promise<{ success: boolean }> {
  await requireAppSession();
  try {
    const idsLeidos = await readData<string[]>(ALERTAS_LEIDAS_FILE, []);
    if (!idsLeidos.includes(alertaId)) {
      idsLeidos.push(alertaId);
      await writeData(ALERTAS_LEIDAS_FILE, idsLeidos);
    }
    return { success: true };
  } catch (error) {
    logger.error(`[Alertas] Error marcando alerta "${alertaId}" como leída:`, error);
    return { success: false };
  }
}

export async function marcarTodasLeidas(): Promise<{ success: boolean }> {
  await requireAppSession();
  try {
    const alertas = await getAlertasGlobales();
    const todosIds = alertas.map(a => a.id);
    await writeData(ALERTAS_LEIDAS_FILE, todosIds);
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function getAlertasGlobalesConLeidas(): Promise<AlertaAutomatica[]> {
  await requireAppSession();
  const alertasReglas = await getAlertasGlobales();
  let alertasPanel: AlertaAutomatica[] = [];
  try {
    const { getDashboardKpiData } = await import('@/app/actions/dashboard');
    const kpiRes = await getDashboardKpiData();
    const rawPanelAlerts = kpiRes?.success && kpiRes.data?.alerts ? kpiRes.data.alerts : [];
    const idsExistentes = new Set(alertasReglas.map((a) => a.id));
    alertasPanel = rawPanelAlerts
      .filter((a) => a?.id && !idsExistentes.has(a.id))
      .map((a) => ({
        id: a.id,
        reglaId: a.type || 'panel_kpi',
        reglaNombre: a.title || 'Plata y agenda',
        categoria: 'Plata y agenda',
        titulo: a.title,
        mensaje: a.description,
        tipo: a.severity === 'high' ? 'urgente' : a.severity === 'medium' ? 'atencion' : 'recordatorio',
        severidad: a.severity === 'high' ? 'alta' : a.severity === 'medium' ? 'media' : 'baja',
        fechaGenerada: new Date().toISOString(),
        fiestaId: '__sin_fiesta__',
        fiestaName: 'Plata y agenda',
        fiestaNombre: 'Plata y agenda',
        accionUrl: a.href || '/admin',
        enlace: a.href || '/admin',
        rutaDestino: a.href || '/admin',
        leida: false,
      } as unknown as AlertaAutomatica));
  } catch {
    // Si falla el dashboard, al menos devolvemos las de las fiestas
  }
  const alertasActuales = [...alertasReglas, ...alertasPanel];
  const [idsLeidos, idsDescartados] = await Promise.all([
    readData<string[]>(ALERTAS_LEIDAS_FILE, []),
    readData<string[]>(ALERTAS_DESCARTADAS_FILE, []),
  ]);
  const idsDescartadosSet = new Set(idsDescartados);

  // Exclude permanently discarded alerts
  const alertasFiltradas = alertasActuales.filter(a => !idsDescartadosSet.has(a.id));

  // Auto-purge: remove ids that no longer correspond to active alerts
  const idsActivos = new Set(alertasFiltradas.map(a => a.id));
  const idsLeidosActivos = idsLeidos.filter(id => idsActivos.has(id));
  if (idsLeidosActivos.length !== idsLeidos.length) {
    await writeData(ALERTAS_LEIDAS_FILE, idsLeidosActivos);
  }
  const idsLeidosSet = new Set(idsLeidosActivos);

  const res = alertasFiltradas.map(a => ({ ...a, leida: idsLeidosSet.has(a.id) }));
  if ((alertasActuales as any).lecturaIncompleta) {
    (res as any).lecturaIncompleta = true;
  }
  return res;
}

export async function resetAlertasLeidas(): Promise<{ success: boolean }> {
  await requireAppSession();
  try {
    await writeData(ALERTAS_LEIDAS_FILE, []);
    return { success: true };
  } catch (error) {
    logger.error('[Alertas] Error reseteando alertas leídas:', error);
    return { success: false };
  }
}

export async function getAlertasNoLeidas(): Promise<AlertaAutomatica[]> {
  await requireAppSession();
  const todas = await getAlertasGlobalesConLeidas();
  return todas.filter(a => !a.leida);
}

/**
 * Permanently discards an alert by adding its ID to a separate file.
 * Discarded alerts are excluded from all future queries.
 */
export async function descartarAlerta(alertaId: string): Promise<{ success: boolean }> {
  await requireAppSession();
  try {
    const idsDescartados = await readData<string[]>(ALERTAS_DESCARTADAS_FILE, []);
    if (!idsDescartados.includes(alertaId)) {
      idsDescartados.push(alertaId);
      await writeData(ALERTAS_DESCARTADAS_FILE, idsDescartados);
    }
    // no-mira-el-resultado: el descarte principal ya se guardo arriba, marcarla leida es complementario
    await marcarAlertaLeida(alertaId);
    return { success: true };
  } catch (error) {
    logger.error(`[Alertas] Error descartando alerta "${alertaId}":`, error);
    return { success: false };
  }
}

/**
 * Dismisses a dashboard priority (GlobalAlert) by ID, persisting it so it
 * does not reappear on the next page load.
 */
export async function descartarPrioridad(alertaId: string): Promise<{ success: boolean }> {
  await requireAppSession();
  try {
    const ids = await readData<string[]>(PRIORIDADES_DESCARTADAS_FILE, []);
    if (!ids.includes(alertaId)) {
      ids.push(alertaId);
      await writeData(PRIORIDADES_DESCARTADAS_FILE, ids);
    }
    return { success: true };
  } catch (error) {
    logger.error(`[Prioridades] Error descartando prioridad "${alertaId}":`, error);
    return { success: false };
  }
}

/** Returns the set of dismissed GlobalAlert IDs. */
export async function getPrioridadesDescartadas(): Promise<Set<string>> {
  await requireAppSession();
  const ids = await readData<string[]>(PRIORIDADES_DESCARTADAS_FILE, []);
  return new Set(ids);
}

export async function getDatosFiestasParaAlertas(): Promise<Record<string, { telefono?: string; nombreCliente?: string }>> {
  await requireAppSession();
  try {
    const fiestas = await getAllFiestas();
    const mapa: Record<string, { telefono?: string; nombreCliente?: string }> = {};
    for (const f of fiestas) {
      mapa[f.id] = {
        telefono: f.configuracion?.telefonoAsistencia,
        nombreCliente: f.configuracion?.clienteNombre || f.configuracion?.nombreAgasajado || f.configuracion?.nombreEvento || 'Cliente',
      };
    }
    return mapa;
  } catch {
    return {};
  }
}
