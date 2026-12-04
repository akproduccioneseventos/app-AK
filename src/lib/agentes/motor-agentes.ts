import { generateAiCommercialFollowup } from '@/lib/commercial/commercial-followup';
import { generateAiPostEventMaterial } from '@/lib/post-event/post-event-core';
import { generateSocialPostFlow } from '@/ai/flows/generate-social-post-flow';
import type { CrmLead } from '@/types/crm';
import { hayPresupuestoParaIA, registrarConsumoIA } from '@/lib/ai/consumo-servidor';
import { nivelDeRiesgo } from '@/lib/asistente/que-puede-hacer-solo';
import { puede, PERMISOS } from '@/lib/auth/perfiles';
import { formatearFechaEvento } from '@/lib/fechas/formato-fecha-evento';
import { getBudgetCollectibleTotal } from '@/lib/budget/financial-guardrails';
import { readData, readDataConDetalle, writeData } from '@/lib/data-service';
import { calcularDeudas, formatoPlata } from '@/lib/multiagent/contexto-negocio';
import { mutarDocumento, mutateGenericJsonArray } from '@/lib/generic-json-store';
import { isConfirmedClientPayment } from '@/lib/budget/financial-guardrails';
import { diasHastaEnUruguay, hoyEnUruguay } from '@/lib/utils';
import { esLecturaFallida } from '@/lib/marca-de-lectura';
import { getFiestaTimeRange, localDateTimeToUtcMs } from '@/lib/staff-agenda-conflicts';
import { applyAutomaticStaffByGuests, createLiveBudgetState } from '@/lib/commercial/live-budget-editor';
import { buscarRol } from '@/lib/fiesta/personal-por-invitados';
import { esFiestaDemo } from '@/lib/events/event-ordering';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import type { Presupuesto } from '@/types/presupuesto';
import type { Invoice } from '@/types/invoice';
import { getReconciledSalePayments, isFirmSalesInvoice } from '@/lib/commercial-flow/ledger-service';
import type { ServicioEmpresa } from '@/types/empresa';
import type { ScheduledMessage } from '@/types/whatsapp-automation';
import { detectarErroresHumanos, type DescarteAlerta } from '@/lib/alertas/errores-humanos';
import { getMetaAdsSummary } from '@/lib/marketing/meta-ads';
import { loadMetaCommercialMetrics } from '@/lib/marketing/meta-commercial-metrics';
import { getReglaParaTarea, registrarAccionSola } from '@/lib/ia/reglas-de-la-ia';
import {
  AGENTES_DEFAULT_CONFIG,
  type ConfiguracionAgente,
  type RegistroEjecucionAgente,
} from './tipos';

const CONFIG_FILE = 'agentes-configuracion.json';
const HISTORIAL_FILE = 'agentes-historial.json';
const MAX_HISTORIAL = 50;

export interface FaltanteMozosProximo {
  fiestaId: string;
  fechaEvento: string;
  invitados: number;
  asignados: number;
  requeridos: number;
  hallazgo: string;
}

export function anticiparFaltantesDeMozos(
  fiestas: FiestaEnPlanificacion[],
  roles: Array<{ id: string; nombre: string }>,
  ahora: Date,
): FaltanteMozosProximo[] {
  const rolMozo = buscarRol(roles, 'Mozo');
  if (!rolMozo) return [];

  const limite = ahora.getTime() + 14 * 24 * 60 * 60 * 1000;
  const faltantes: FaltanteMozosProximo[] = [];

  for (const fiesta of fiestas) {
    const estado = String(fiesta.estado || '').trim().toLocaleLowerCase('es-UY');
    if (['suspendida', 'suspendido', 'archivada', 'archivado', 'cancelada', 'cancelado', 'demo', 'demo ak', 'suspended', 'archived'].includes(estado)) continue;
    if (/^demo(?:_|-)/i.test(fiesta.id || '') || fiesta.modulosContratados?.catering !== true) continue;

    const fechaEvento = String(fiesta.configuracion?.fechaEvento || '').slice(0, 10);
    const inicio = localDateTimeToUtcMs(fechaEvento, fiesta.configuracion?.horaInicio || '');
    if (inicio === null || inicio <= ahora.getTime() || inicio > limite) continue;

    const invitados = Number(fiesta.configuracion?.invitadosEstimados);
    if (!Number.isFinite(invitados) || invitados <= 0) continue;

    // Use the live-budget rule as a pure calculation; this transient state is never persisted.
    const regla = applyAutomaticStaffByGuests(
      createLiveBudgetState({ guestCount: invitados }),
      { mozoUnitPrice: 0, cocinaUnitPrice: 0 },
    );
    const requeridos = regla.items.find((item) => item.id === 'auto_mozo')?.quantity;
    if (!Number.isFinite(requeridos) || !requeridos || !fiesta.id) continue;

    const asignados = (fiesta.personalAsignado || []).filter(
      (persona) => persona.rolId === rolMozo.id && typeof persona.empleadoId === 'string' && persona.empleadoId.trim(),
    ).length;
    if (asignados >= requeridos) continue;

    const deficit = requeridos - asignados;
    const hallazgo = `[FALTANTE PERSONAL][fiesta=${encodeURIComponent(fiesta.id)};fecha=${fechaEvento};invitados=${invitados};asignados=${asignados};requeridos=${requeridos}] ${fiesta.configuracion?.nombreEvento || 'Fiesta'}: hay ${asignados} mozos asignados y se requieren ${requeridos}; faltan ${deficit}.`;
    faltantes.push({ fiestaId: fiesta.id, fechaEvento, invitados, asignados, requeridos, hallazgo });
  }

  return faltantes;
}

export async function getConfiguracionAgentes(): Promise<ConfiguracionAgente[]> {
  try {
    const saved = await readData<ConfiguracionAgente[]>(CONFIG_FILE, []);
    if (!saved || saved.length === 0) return AGENTES_DEFAULT_CONFIG;

    // Fusionar con defaults para asegurar que todos los agentes existan
    return AGENTES_DEFAULT_CONFIG.map((def) => {
      const existing = saved.find((s) => s.id === def.id);
      return existing ? { ...def, ...existing } : def;
    });
  } catch {
    return AGENTES_DEFAULT_CONFIG;
  }
}

export async function guardarConfiguracionAgentes(config: ConfiguracionAgente[]): Promise<void> {
  await writeData(CONFIG_FILE, config);
}

export async function registrarEjecucionAgente(registro: RegistroEjecucionAgente): Promise<void> {
  try {
    const historial = await readData<RegistroEjecucionAgente[]>(HISTORIAL_FILE, []);
    const updated = [registro, ...historial].slice(0, MAX_HISTORIAL);
    await writeData(HISTORIAL_FILE, updated, undefined, { skipAutoBackup: true });

    // Actualizar última ejecución en la configuración
    const config = await getConfiguracionAgentes();
    const updatedConfig = config.map((c) =>
      c.id === registro.agenteId
        ? {
            ...c,
            ultimaEjecucion: registro.ejecutadoEn,
            estadoUltimaEjecucion: registro.estado,
          }
        : c
    );
    await guardarConfiguracionAgentes(updatedConfig);
  } catch (error) {
    console.warn('[Agentes] Error al registrar ejecución:', error);
  }
}

export async function getHistorialEjecuciones(): Promise<RegistroEjecucionAgente[]> {
  try {
    return readData<RegistroEjecucionAgente[]>(HISTORIAL_FILE, []);
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. EL VIGILANTE DE LAS FIESTAS
// ─────────────────────────────────────────────────────────────────────────────
export async function ejecutarVigilanteFiestas(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const hallazgos: string[] = [];
  const acciones: string[] = [];

  const [fiestasTodas, presupuestos, descartes] = await Promise.all([
    readData<FiestaEnPlanificacion[]>('fiestas.json', []),
    readData<Presupuesto[]>('presupuestos.json', []),
    readData<DescarteAlerta[]>('alertas-descartadas.json', []),
  ]);
  if (esLecturaFallida(fiestasTodas) || esLecturaFallida(presupuestos) || esLecturaFallida(descartes)) {
    const motivo = 'No se pudieron leer las fiestas o presupuestos desde la base de datos.';
    return {
      id: `reg_vigilante_${Date.now()}`,
      agenteId: 'vigilante_fiestas',
      agenteNombre: 'Vigilante de Fiestas',
      ejecutadoEn: ahora.toISOString(),
      hallazgos: [motivo],
      accionesPreparadas: [],
      estado: 'error',
      lecturaFallida: true,
      ok: false,
      error: motivo,
    };
  }
  const fiestas = fiestasTodas.filter((f) => !f.esMuestra && !esFiestaDemo(f));

  const alertas = detectarErroresHumanos(fiestas, presupuestos, descartes, ahora);

  if (alertas.length === 0) {
    hallazgos.push('No se detectaron errores humanos en las fiestas activas.');
  } else {
    for (const a of alertas) {
      hallazgos.push(`[${a.urgencia.toUpperCase()}] ${a.fiestaNombre}: ${a.titulo} - ${a.descripcion}`);
    }
    const urgentes = alertas.filter((a) => a.urgencia === 'peligro_2_dias' || a.urgencia === 'urgente_7_dias');
    if (urgentes.length > 0) {
      acciones.push(`Se publicaron ${urgentes.length} avisos urgentes listos para revisar en /repaso-diario.`);
    }
  }

  const registro: RegistroEjecucionAgente = {
    id: `reg_vigilante_${Date.now()}`,
    agenteId: 'vigilante_fiestas',
    agenteNombre: 'Vigilante de Fiestas',
    ejecutadoEn: ahora.toISOString(),
    hallazgos,
    accionesPreparadas: acciones.length > 0 ? acciones : ['Sin acciones requeridas'],
    estado: alertas.length > 0 ? 'alerta' : 'sin_novedades',
  };

  await registrarEjecucionAgente(registro);
  return registro;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. EL QUE PERSIGUE LOS PRESUPUESTOS (NUNCA MANDA SOLO)
// ─────────────────────────────────────────────────────────────────────────────
const SEGUIMIENTOS_ENVIADOS_FILE = 'asistente/seguimientos-presupuestos.json';

export async function ejecutarPerseguidorPresupuestos(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const hallazgos: string[] = [];
  const acciones: string[] = [];

  const [presupuestos, scheduledMessages, leads, seguimientosPrevios] = await Promise.all([
    readData<Presupuesto[]>('presupuestos.json', []),
    readData<ScheduledMessage[]>('scheduled-messages.json', []),
    readData<CrmLead[]>('crm-leads.json', []),
    readData<Record<string, string>>(SEGUIMIENTOS_ENVIADOS_FILE, {}).catch(() => ({} as Record<string, string>)),
  ]);
  if (esLecturaFallida(presupuestos) || esLecturaFallida(scheduledMessages) || esLecturaFallida(leads)) {
    const motivo = 'No se pudieron leer los presupuestos o seguimientos desde la base de datos.';
    return {
      id: `reg_perseguidor_${Date.now()}`,
      agenteId: 'perseguidor_presupuestos',
      agenteNombre: 'Perseguidor de Presupuestos',
      ejecutadoEn: ahora.toISOString(),
      hallazgos: [motivo],
      accionesPreparadas: [],
      estado: 'error',
      lecturaFallida: true,
      ok: false,
      error: motivo,
    };
  }

  const ahoraMs = ahora.getTime();
  const pendientes = scheduledMessages || [];
  const nuevosMensajes: ScheduledMessage[] = [];
  const nuevasMarcasSeguimiento: Record<string, string> = {};

  for (const p of presupuestos) {
    if (p.estado !== 'Enviado' || !p.clienteContacto) continue;

    const fechaCreacionMs = new Date(p.timestamp || '').getTime();
    if (isNaN(fechaCreacionMs)) continue;

    const diasDesdeEnvio = Math.floor((ahoraMs - fechaCreacionMs) / (1000 * 60 * 60 * 24));
    const contacto = p.clienteContacto.trim();

    let etapaId: string | null = null;
    if (diasDesdeEnvio >= 5 && diasDesdeEnvio < 14) {
      etapaId = `msg_follow_${p.id}_5d`;
    } else if (diasDesdeEnvio >= 14 && diasDesdeEnvio <= 30) {
      etapaId = `msg_reactivate_${p.id}_14d`;
    }
    if (!etapaId) continue;

    // Idempotencia: no volver a preparar el mismo seguimiento si ya se registró o si existe en la bandeja (en cualquier estado)
    const yaRegistrado = Boolean(seguimientosPrevios?.[etapaId]) || Boolean(nuevasMarcasSeguimiento[etapaId]);
    const yaEnBandeja = pendientes.some(
      (m) =>
        m.id === etapaId ||
        (m.targetPhone === contacto && m.status === 'pendiente'),
    );
    if (yaRegistrado || yaEnBandeja) continue;

    const lead = leads.find((l) => (p.leadId && l.id === p.leadId) || l.presupuestoId === p.id || (l.phone && l.phone.trim() === contacto));

    if (diasDesdeEnvio >= 5 && diasDesdeEnvio < 14) {
      hallazgos.push(`Presupuesto de ${p.clienteNombre} (${p.eventoTipo}) sin respuesta hace ${diasDesdeEnvio} días.`);
      const textoFijo = `Hola ${p.clienteNombre}, ¿cómo estás? Te escribo de AK Producciones para saber si pudiste revisar la propuesta para el evento del ${p.eventoFecha ? formatearFechaEvento(p.eventoFecha) : 'evento'}. Si querés coordinar una reunión o ajustar servicios, avisame y lo vemos juntos.`;

      let textoFinal = textoFijo;
      try {
        const aiRes = await generateAiCommercialFollowup({
          name: lead?.name || p.clienteNombre,
          source: lead ? 'crm' : 'presupuesto',
          eventType: lead?.partyType || p.eventoTipo,
          eventDate: lead?.eventDate || p.eventoFecha,
          reason: `Presupuesto de ${p.eventoTipo || 'evento'} enviado hace ${diasDesdeEnvio} días sin respuesta.`,
          leadNotes: lead?.notes,
        });
        if (aiRes?.success && aiRes.message?.trim()) {
          textoFinal = aiRes.message.trim();
        }
      } catch {
        textoFinal = textoFijo;
      }

      nuevosMensajes.push({
        id: etapaId,
        targetType: 'prospecto',
        targetId: p.leadId || p.id,
        targetName: p.clienteNombre,
        targetPhone: contacto,
        messageText: textoFinal,
        scheduledAt: ahora.toISOString(),
        createdAt: ahora.toISOString(),
        status: 'pendiente',
        templateType: 'personalizado',
      });
      nuevasMarcasSeguimiento[etapaId] = ahora.toISOString();
      acciones.push(`Borrador de seguimiento preparado para ${p.clienteNombre} en la bandeja de salida.`);
    } else if (diasDesdeEnvio >= 14 && diasDesdeEnvio <= 30) {
      hallazgos.push(`Presupuesto de ${p.clienteNombre} sin respuesta hace ${diasDesdeEnvio} días (reactivación).`);
      const textoFijo = `Hola ${p.clienteNombre}, te contacto de AK Producciones. Queríamos consultar si la fecha del ${p.eventoFecha ? formatearFechaEvento(p.eventoFecha) : 'evento'} sigue en pie o si te gustaría que mantengamos tu propuesta activa. ¡Quedamos a las órdenes!`;

      let textoFinal = textoFijo;
      try {
        const aiRes = await generateAiCommercialFollowup({
          name: lead?.name || p.clienteNombre,
          source: lead ? 'crm' : 'presupuesto',
          eventType: lead?.partyType || p.eventoTipo,
          eventDate: lead?.eventDate || p.eventoFecha,
          reason: `Reactivación de presupuesto de ${p.eventoTipo || 'evento'} tras ${diasDesdeEnvio} días.`,
          leadNotes: lead?.notes,
        });
        if (aiRes?.success && aiRes.message?.trim()) {
          textoFinal = aiRes.message.trim();
        }
      } catch {
        textoFinal = textoFijo;
      }

      nuevosMensajes.push({
        id: etapaId,
        targetType: 'prospecto',
        targetId: p.leadId || p.id,
        targetName: p.clienteNombre,
        targetPhone: contacto,
        messageText: textoFinal,
        scheduledAt: ahora.toISOString(),
        createdAt: ahora.toISOString(),
        status: 'pendiente',
        templateType: 'personalizado',
      });
      nuevasMarcasSeguimiento[etapaId] = ahora.toISOString();
      acciones.push(`Borrador de reactivación preparado para ${p.clienteNombre} en la bandeja de salida.`);
    }
  }

  if (nuevosMensajes.length > 0) {
    await mutateGenericJsonArray<ScheduledMessage>('scheduled-messages.json', (actuales) => {
      const lista = actuales || [];
      const idsExistentes = new Set(lista.map((m) => m.id));
      const sinDuplicar = nuevosMensajes.filter((m) => !idsExistentes.has(m.id));
      if (sinDuplicar.length === 0) return null;
      return [...lista, ...sinDuplicar];
    });

    if (typeof mutarDocumento === 'function') {
      await mutarDocumento<Record<string, string>>(
        SEGUIMIENTOS_ENVIADOS_FILE,
        {},
        (actual) => ({ ...(actual || {}), ...nuevasMarcasSeguimiento }),
      ).catch(() => undefined);
    } else {
      await writeData(SEGUIMIENTOS_ENVIADOS_FILE, { ...(seguimientosPrevios || {}), ...nuevasMarcasSeguimiento }).catch(() => undefined);
    }
  }

  const registro: RegistroEjecucionAgente = {
    id: `reg_presupuestos_${Date.now()}`,
    agenteId: 'perseguidor_presupuestos',
    agenteNombre: 'Perseguidor de Presupuestos',
    ejecutadoEn: ahora.toISOString(),
    hallazgos: hallazgos.length > 0 ? hallazgos : ['No hay presupuestos pendientes de seguimiento comercial.'],
    accionesPreparadas: acciones.length > 0 ? acciones : ['Sin borradores nuevos'],
    estado: nuevosMensajes.length > 0 ? 'exito' : 'sin_novedades',
  };

  await registrarEjecucionAgente(registro);
  return registro;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. EL COBRADOR (ALERTA DEUDAS Y PAGOS VENCIDOS)
// ─────────────────────────────────────────────────────────────────────────────
export async function ejecutarCobrador(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const hallazgos: string[] = [];
  const acciones: string[] = [];

  const [fiestasTodas, presupuestos, scheduledMessages] = await Promise.all([
    readData<FiestaEnPlanificacion[]>('fiestas.json', []),
    readData<Presupuesto[]>('presupuestos.json', []),
    readData<ScheduledMessage[]>('scheduled-messages.json', []),
  ]);
  if (esLecturaFallida(fiestasTodas) || esLecturaFallida(presupuestos) || esLecturaFallida(scheduledMessages)) {
    const motivo = 'No se pudieron leer fiestas o cobros desde la base de datos.';
    return {
      id: `reg_cobrador_${Date.now()}`,
      agenteId: 'cobrador',
      agenteNombre: 'Agente Cobrador',
      ejecutadoEn: ahora.toISOString(),
      hallazgos: [motivo],
      accionesPreparadas: [],
      estado: 'error',
      lecturaFallida: true,
      ok: false,
      error: motivo,
    };
  }
  const fiestas = fiestasTodas.filter((f) => !f.esMuestra && !esFiestaDemo(f));

  const presupuestosMap = new Map(presupuestos.map((p) => [p.id, p]));
  const pendientes = scheduledMessages || [];
  const nuevosMensajes: ScheduledMessage[] = [];

  for (const fiesta of fiestas) {
    if (!fiesta.presupuestoId) continue;
    const p = presupuestosMap.get(fiesta.presupuestoId);
    if (!p || !p.clienteContacto) continue;

    const fechaStr = fiesta.configuracion?.fechaEvento || (fiesta.configuracion as any)?.fecha;
    if (!fechaStr) continue;

    const diffDias = diasHastaEnUruguay(fechaStr, ahora);
    const pagos = (p.pagosCliente || []).filter(isConfirmedClientPayment).reduce((s, pg) => s + (Number(pg.monto) || 0), 0);
    const total = getBudgetCollectibleTotal(p);
    const saldo = total - pagos;

    if (saldo > 500 && diffDias >= 0 && diffDias <= 5) {
      hallazgos.push(`Fiesta de ${p.clienteNombre} es en ${diffDias} días con saldo de $${saldo.toLocaleString('es-UY')}.`);
      const yaEnCola = pendientes.some((m) => m.targetPhone === p.clienteContacto && m.templateType === 'pago_por_vencer');
      if (!yaEnCola) {
        nuevosMensajes.push({
          id: `msg_pago_${p.id}_${diffDias}d`,
          targetType: 'cliente',
          targetId: fiesta.id,
          targetName: p.clienteNombre,
          targetPhone: p.clienteContacto.trim(),
          messageText: `Hola ${p.clienteNombre}, te recordamos que el saldo pendiente para tu fiesta (${p.eventoTipo}) es de $${saldo.toLocaleString('es-UY')}. Faltan ${diffDias} días para el evento. Podés realizar el pago por transferencia o consultar por otros medios. ¡Gracias!`,
          scheduledAt: ahora.toISOString(),
          createdAt: ahora.toISOString(),
          status: 'pendiente',
          templateType: 'pago_por_vencer',
        });
        acciones.push(`Recordatorio de saldo preparado en bandeja para ${p.clienteNombre}.`);
      }
    }
  }

  if (nuevosMensajes.length > 0) {
    await mutateGenericJsonArray<ScheduledMessage>('scheduled-messages.json', (pendientes) => [...(pendientes || []), ...nuevosMensajes]);
  }

  const registro: RegistroEjecucionAgente = {
    id: `reg_cobrador_${Date.now()}`,
    agenteId: 'cobrador',
    agenteNombre: 'Agente Cobrador',
    ejecutadoEn: ahora.toISOString(),
    hallazgos: hallazgos.length > 0 ? hallazgos : ['No hay saldos inmediatos que requieran recordatorio.'],
    accionesPreparadas: acciones.length > 0 ? acciones : ['Sin borradores de cobro'],
    estado: nuevosMensajes.length > 0 ? 'exito' : 'sin_novedades',
  };

  await registrarEjecucionAgente(registro);
  return registro;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. EL CREADOR DE CONTENIDO (BORRADORES SIEMPRE)
// ─────────────────────────────────────────────────────────────────────────────
export async function ejecutarGeneradorContenido(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const hallazgos: string[] = [];
  const acciones: string[] = [];

  const [fiestasTodas, posts, scheduledMessages] = await Promise.all([
    readData<FiestaEnPlanificacion[]>('fiestas.json', []),
    readData<any[]>('social-posts.json', []),
    readData<ScheduledMessage[]>('scheduled-messages.json', []),
  ]);
  const fiestas = fiestasTodas.filter((f) => !f.esMuestra && !esFiestaDemo(f));

  const ahoraMs = ahora.getTime();
  const sieteDiasMs = 7 * 24 * 60 * 60 * 1000;
  const unDiaMs = 24 * 60 * 60 * 1000;
  const tresDiasMs = 3 * 24 * 60 * 60 * 1000;

  const nuevosPosts: any[] = [];
  const nuevosScheduled: ScheduledMessage[] = [];

  for (const f of fiestas) {
    const fechaStr = f.configuracion?.fechaEvento || (f.configuracion as any)?.fecha;
    if (!fechaStr) continue;

    const fechaMs = new Date(fechaStr).getTime();
    const diferenciaMs = ahoraMs - fechaMs;

    if (diferenciaMs > 0 && diferenciaMs < sieteDiasMs) {
      const nombre = f.configuracion?.nombreEvento || f.configuracion?.nombreAgasajado || 'Fiesta';
      const tipo = f.configuracion?.tipoCelebracion || 'evento';
      hallazgos.push(`Fiesta reciente finalizada: ${nombre}.`);

      const yaTienePost = (posts || []).some((p) => p.titulo?.includes(nombre) || p.caption?.includes(nombre) || p.eventId === f.id);
      if (!yaTienePost) {
        const ahoraIso = ahora.toISOString();

        // 1 a 3 fotos reales de la galería de esa fiesta
        const fotos: string[] = [];
        if (f.invitacionConfig?.galeriaFotos) fotos.push(...f.invitacionConfig.galeriaFotos);
        if (f.invitacionDigital?.galeria?.fotos) fotos.push(...f.invitacionDigital.galeria.fotos);
        if (f.galeriaUrl) fotos.push(f.galeriaUrl);
        const fotosReales = fotos.filter(Boolean).slice(0, 3);

        let textoPost = `Que noche la de ${nombre}. Gracias por confiar en AK Producciones para tu fiesta.`;
        try {
          const aiPost = await generateSocialPostFlow({
            eventName: nombre,
            eventType: tipo,
            audience: 'invitados y seguidores',
            goal: 'mostrar la diversión de la fiesta',
            tone: 'cálido y emocionante',
          });
          if (aiPost?.caption?.trim()) {
            textoPost = aiPost.caption.trim();
          }
        } catch {
          // Fallback a texto fijo
        }

        const borrador: any = {
          id: `post_agente_${f.id}`,
          platform: 'Instagram',
          isGeneralCampaign: true,
          eventId: f.id,
          publishDate: ahoraIso.slice(0, 10),
          titulo: `Recuerdos de ${nombre}`,
          text: textoPost,
          mediaUrl: fotosReales[0] || undefined,
          status: 'Borrador',
          createdAt: ahoraIso,
          updatedAt: ahoraIso,
        };
        nuevosPosts.push(borrador);
        acciones.push(`Borrador de posteo creado para ${nombre} (listo para revisión en Redes Sociales).`);
      }

      // Bloque 9: 1 a 3 días después de la fiesta corre generateAiPostEventMaterial como borrador
      if (diferenciaMs >= unDiaMs && diferenciaMs <= tresDiasMs) {
        const yaTieneBorrador = [...(scheduledMessages || []), ...nuevosScheduled].some(
          (m) => m.targetId === f.id || m.id === `msg_post_event_${f.id}`
        );

        if (!yaTieneBorrador) {
          try {
            const clientName = f.configuracion?.clienteNombre || nombre;
            const clientPhone = (f.configuracion as any)?.clienteTelefono || (f.configuracion as any)?.contacto || '';
            const postEvent = await generateAiPostEventMaterial({
              clientName,
              eventName: nombre,
              eventType: tipo,
              eventDate: fechaStr,
              score: 100,
              pendingTasks: 0,
            });

            if (postEvent?.testimonyMessage) {
              nuevosScheduled.push({
                id: `msg_post_event_${f.id}`,
                targetType: 'cliente',
                targetId: f.id,
                targetName: clientName,
                targetPhone: clientPhone,
                messageText: postEvent.testimonyMessage,
                scheduledAt: ahora.toISOString(),
                createdAt: ahora.toISOString(),
                status: 'pendiente',
                templateType: 'personalizado',
              });
              acciones.push(`Borrador post-evento preparado para ${nombre} en la bandeja de salida.`);
            }
          } catch (e) {
            console.warn('[Agentes] Error al generar material post-evento:', e);
          }
        }
      }
    }
  }

  if (nuevosPosts.length > 0) {
    await mutateGenericJsonArray<any>('social-posts.json', (posts) => [...(posts || []), ...nuevosPosts]);
  }

  if (nuevosScheduled.length > 0) {
    await mutateGenericJsonArray<ScheduledMessage>('scheduled-messages.json', (actuales) => { const lista = actuales || []; const ids = new Set(lista.map((m: any) => m.idEstable || m.id)); return [...lista, ...nuevosScheduled.filter((n: any) => !ids.has(n.idEstable || n.id))]; });
  }

  const registro: RegistroEjecucionAgente = {
    id: `reg_contenido_${Date.now()}`,
    agenteId: 'generador_contenido',
    agenteNombre: 'Creador de Contenido',
    ejecutadoEn: ahora.toISOString(),
    hallazgos: hallazgos.length > 0 ? hallazgos : ['Calendario de contenido evaluado; sin eventos pendientes de borrador.'],
    accionesPreparadas: acciones.length > 0 ? acciones : ['Sin borradores nuevos'],
    estado: (nuevosPosts.length > 0 || nuevosScheduled.length > 0) ? 'exito' : 'sin_novedades',
  };

  await registrarEjecucionAgente(registro);
  return registro;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. EL OPERADOR DE LA NOCHE (MONITOREO EN VIVO)
// ─────────────────────────────────────────────────────────────────────────────
async function leerConReintento<T>(
  archivo: string,
  defaultValue: T,
): Promise<{ valor: T; huboFalla: boolean; motivo?: string }> {
  const leerUnaVez = async (): Promise<{ valor: T; huboFalla: boolean; motivo?: string }> => {
    try {
      if (typeof readDataConDetalle === 'function') {
        const res = await readDataConDetalle<T>(archivo, defaultValue);
        const valor = res?.valor ?? defaultValue;
        const falloDetalle = Boolean(res?.huboFalla || esLecturaFallida(valor));
        return { valor, huboFalla: falloDetalle, motivo: res?.motivo };
      }
      const valor = await readData<T>(archivo, defaultValue);
      return { valor, huboFalla: esLecturaFallida(valor) };
    } catch (error) {
      return {
        valor: defaultValue,
        huboFalla: true,
        motivo: error instanceof Error ? error.message : String(error),
      };
    }
  };

  const primerIntento = await leerUnaVez();
  if (!primerIntento.huboFalla) return primerIntento;
  return await leerUnaVez();
}

export async function ejecutarVigilanteNoche(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const hallazgos: string[] = [];
  const acciones: string[] = [];

  const [fiestasRes, inventarioRes] = await Promise.all([
    leerConReintento<FiestaEnPlanificacion[]>('fiestas.json', []),
    leerConReintento<ServicioEmpresa[]>('insumos.json', []),
  ]);

  const fiestasRaw = fiestasRes.valor;
  const inventario = inventarioRes.valor;
  const falloFiestas = fiestasRes.huboFalla || esLecturaFallida(fiestasRaw);
  const falloInventario = inventarioRes.huboFalla || esLecturaFallida(inventario);

  if (falloFiestas || falloInventario) {
    const fallaron: string[] = [];
    const motivos: string[] = [];
    if (falloFiestas) {
      fallaron.push('fiestas');
      if (fiestasRes.motivo) motivos.push(`fiestas: ${fiestasRes.motivo}`);
    }
    if (falloInventario) {
      fallaron.push('inventario');
      if (inventarioRes.motivo) motivos.push(`inventario: ${inventarioRes.motivo}`);
    }

    const textoMotivos = motivos.join(' | ');
    const fuePorTiempo = /tiempo|timeout|timed?\s*out|demor|deadline|no contesto a tiempo/i.test(textoMotivos);
    const detalleTiempo = fuePorTiempo ? ' por tiempo (timeout)' : '';
    const detalleMotivo = textoMotivos ? ` Motivo: ${textoMotivos}.` : '';
    const mensajeError = `No se pudo leer ${fallaron.join(' ni ')} desde la base de datos${detalleTiempo} tras 1 reintento.${detalleMotivo}`;

    const registroError: RegistroEjecucionAgente = {
      id: `reg_noche_${Date.now()}`,
      agenteId: 'vigilante_noche',
      agenteNombre: 'Operador de la Noche',
      ejecutadoEn: ahora.toISOString(),
      hallazgos: [mensajeError],
      accionesPreparadas: [`Lectura fallida de ${fallaron.join(' y ')} al auditar la noche; reintentar más tarde.`],
      estado: 'error',
    };
    await registrarEjecucionAgente(registroError);
    return registroError;
  }

  const fiestasTodas = Array.isArray(fiestasRaw) ? fiestasRaw : [];
  const inventarioLista = Array.isArray(inventario) ? inventario : [];
  const horaLocal = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Montevideo',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(ahora);
  const bucketHora = `${hoyEnUruguay(ahora)}-${horaLocal}`;
  const ahoraMs = ahora.getTime();
  const fiestasActivas = fiestasTodas.filter((fiesta) => {
    if (fiesta.esMuestra || esFiestaDemo(fiesta)) return false;
    if (typeof fiesta.id !== 'string' || !fiesta.id.trim()) return false;
    const estado = String(fiesta.estado || '').trim().toLocaleLowerCase('es-UY');
    if (['suspendida', 'archivada', 'archivado', 'cancelada', 'cancelado', 'demo ak'].includes(estado)) return false;
    if (fiesta.id?.startsWith('demo_')) return false;
    const rango = getFiestaTimeRange(fiesta);
    return rango && ahoraMs >= rango.startMs && ahoraMs <= rango.endMs;
  });

  const registrarAlerta = (fiestaId: string, tema: string, resumen: string) => {
    const clave = `[ALERTA NOCHE][fiesta=${encodeURIComponent(fiestaId)};tema=${tema};hora=${bucketHora}]`;
    hallazgos.push(`${clave} ${resumen}`);
  };

  for (const fiesta of fiestasActivas) {
    const nombre = fiesta.configuracion?.nombreEvento || fiesta.configuracion?.nombreAgasajado || 'Fiesta';
    const rango = getFiestaTimeRange(fiesta);
    if (!rango) continue;

    const atrasados = (fiesta.programa || []).filter((item) => {
      if (item.completado || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.hora || '')) return false;
      let programadoMs = localDateTimeToUtcMs(rango.fechaStr, item.hora);
      if (programadoMs === null) return false;
      while (programadoMs < rango.startMs) programadoMs += 24 * 60 * 60 * 1000;
      return programadoMs <= ahoraMs - 20 * 60 * 1000 && programadoMs <= rango.endMs;
    });
    if (atrasados.length > 0) {
      const momentos = atrasados.slice(0, 3).map((item) => `${item.hora} ${item.titulo || 'Actividad'}`).join('; ');
      registrarAlerta(fiesta.id, 'programa', `${nombre}: ${atrasados.length} momento(s) del programa llevan 20 minutos o más sin marcarse como hechos. ${momentos}`);
      acciones.push(`Revisar el programa de ${nombre} y marcar el momento como hecho solo cuando el responsable confirme que ocurrió.`);
    }

    const sinLlegada = (fiesta.personalAsignado || []).filter((persona) => !persona.checkInTimestamp?.trim());
    if (sinLlegada.length > 0 && ahoraMs >= rango.startMs + 20 * 60 * 1000) {
      registrarAlerta(fiesta.id, 'personal', `${nombre}: ${sinLlegada.length} persona(s) asignada(s) todavía no tienen llegada marcada tras 20 minutos del inicio.`);
      acciones.push(`Confirmar con el encargado de ${nombre} si el personal ya llegó; no se cambia la asignación automáticamente.`);
    }

    const cartaTragos = fiesta.cartaTragos as unknown as {
      items?: Array<{ nombre?: string; recetaIngredientes?: Array<{ insumoId: string; cantidad: number; unidad?: string }> }>;
    } | undefined;
    const tragos = (cartaTragos?.items || []).filter((trago) => typeof trago.nombre === 'string' && trago.nombre.trim());
    const tragosConStockBajo = tragos.flatMap((trago) => {
      const disponibles = calcularTragosDisponibles(trago, inventarioLista);
      return disponibles !== null && disponibles < 10 ? [{ nombre: trago.nombre, disponibles }] : [];
    });
    if (tragosConStockBajo.length > 0) {
      const detalle = tragosConStockBajo.map((trago) => `${trago.nombre}: ${trago.disponibles}`).join('; ');
      registrarAlerta(fiesta.id, 'barra', `${nombre}: quedan ingredientes para menos de 10 tragos en una o más recetas (${detalle}).`);
      acciones.push(`Avisar al encargado de barra de ${nombre} para que revise el stock real; no se compra ni ajusta inventario automáticamente.`);
    }
  }

  if (fiestasActivas.length === 0) {
    acciones.push('No hay fiestas dentro de su horario activo para monitorear ahora.');
  } else if (hallazgos.length === 0) {
    acciones.push(`Monitoreo de ${fiestasActivas.length} fiesta(s) en vivo: sin atrasos, faltas de llegada ni recetas con stock bajo detectados.`);
  }

  const registro: RegistroEjecucionAgente = {
    id: `reg_noche_${Date.now()}`,
    agenteId: 'vigilante_noche',
    agenteNombre: 'Operador de la Noche',
    ejecutadoEn: ahora.toISOString(),
    hallazgos,
    accionesPreparadas: acciones,
    estado: hallazgos.length > 0 ? 'alerta' : 'sin_novedades',
  };

  await registrarEjecucionAgente(registro);
  return registro;
}

export function calcularTragosDisponibles(
  trago: { recetaIngredientes?: Array<{ insumoId: string; cantidad: number; unidad?: string }> },
  inventario: Array<Pick<ServicioEmpresa, 'id' | 'cantidadDisponible' | 'unidad'>>,
): number | null {
  if (!trago.recetaIngredientes?.length) return null;
  const cantidades = new Map<string, number>();
  const unidades = new Map<string, string>();
  for (const ingrediente of trago.recetaIngredientes) {
    const unidad = ingrediente.unidad?.trim().toLocaleLowerCase('es-UY');
    if (!ingrediente.insumoId || !Number.isFinite(ingrediente.cantidad) || ingrediente.cantidad <= 0 || !unidad) return null;
    cantidades.set(ingrediente.insumoId, (cantidades.get(ingrediente.insumoId) || 0) + ingrediente.cantidad);
    const unidadExistente = unidades.get(ingrediente.insumoId);
    if (unidadExistente && unidadExistente !== unidad) return null;
    unidades.set(ingrediente.insumoId, unidad);
  }

  let limite = Number.POSITIVE_INFINITY;
  for (const [insumoId, porTrago] of cantidades) {
    const coincidencias = inventario.filter((item) => item.id === insumoId);
    if (coincidencias.length !== 1) return null;
    const insumo = coincidencias[0];
    if (insumo.cantidadDisponible === undefined || insumo.cantidadDisponible === null || !insumo.unidad?.trim()) return null;
    const unidadStock = insumo.unidad.trim().toLocaleLowerCase('es-UY');
    if (unidadStock !== unidades.get(insumoId)) return null;
    const stockRaw: unknown = insumo.cantidadDisponible;
    if (typeof stockRaw === 'string' && !stockRaw.trim()) return null;
    const stock = Number(stockRaw);
    if (!Number.isFinite(stock) || stock < 0) return null;
    limite = Math.min(limite, Math.floor(stock / porTrago));
  }
  return Number.isFinite(limite) ? limite : null;
}

export async function ejecutarAnticipador(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const [fiestasTodas, presupuestos, roles, invoices] = await Promise.all([
    readData<FiestaEnPlanificacion[]>('fiestas.json', []),
    readData<Presupuesto[]>('presupuestos.json', []),
    readData<Array<{ id: string; nombre: string }>>('roles.json', []),
    readData<Invoice[]>('invoices.json', []),
  ]);
  if (
    esLecturaFallida(fiestasTodas)
    || esLecturaFallida(presupuestos)
    || esLecturaFallida(roles)
    || esLecturaFallida(invoices)
  ) {
    const registroError: RegistroEjecucionAgente = {
      id: `reg_anticipador_${ahora.getTime()}`,
      agenteId: 'anticipador',
      agenteNombre: 'Anticipador',
      ejecutadoEn: ahora.toISOString(),
      hallazgos: ['No se pudieron leer las fiestas, presupuestos, roles o facturas desde la base de datos.'],
      accionesPreparadas: ['Lectura fallida; reintentar antes de evaluar faltantes o cuotas.'],
      estado: 'error',
    };
    await registrarEjecucionAgente(registroError);
    return registroError;
  }
  const fiestas = fiestasTodas.filter((f) => !f.esMuestra && !esFiestaDemo(f));
  const presupuestosPorId = new Map(presupuestos.map((presupuesto) => [presupuesto.id, presupuesto]));
  const facturasPorId = new Map(invoices.filter(isFirmSalesInvoice).map((invoice) => [invoice.id, invoice]));
  const faltantesMozos = anticiparFaltantesDeMozos(fiestas, roles, ahora);
  const hallazgos: string[] = faltantesMozos.map((faltante) => faltante.hallazgo);
  const acciones: string[] = faltantesMozos.map((faltante) => `Preparar propuesta para completar ${faltante.requeridos - faltante.asignados} lugares de mozo en ${faltante.fiestaId}; no modificar asignación ni presupuesto.`);
  for (const fiesta of fiestas) {
    if (!fiesta.id || !fiestaActivaParaAnticipador(fiesta)) continue;
    const planCuotas = fiesta.planDePagos?.cuotas || [];
    const fechaHoy = hoyEnUruguay(ahora);
    const potencialmenteVencidas = contarCuotasCalendarioVencidas(planCuotas, fechaHoy);
    if (potencialmenteVencidas.length < 2) continue;
    const presupuesto = fiesta.presupuestoId ? presupuestosPorId.get(fiesta.presupuestoId) : undefined;
    const invoice = presupuesto?.invoiceId ? facturasPorId.get(presupuesto.invoiceId) : undefined;
    const planTotal = planCuotas.reduce((sum, cuota) => sum + Number(cuota.monto || 0), 0);
    const calendarioValido = planCuotas.every((cuota) => esFechaCalendarioValida(String(cuota.fechaVencimiento || '')) && Number.isFinite(Number(cuota.monto)) && Number(cuota.monto) > 0);
    if (!presupuesto || !invoice || invoice.sourcePresupuestoId !== presupuesto.id || !calendarioValido || !Number.isFinite(planTotal) || Math.abs(planTotal - Number(invoice.totalAmount)) > 0.01) {
      hallazgos.push(`[REVISION INTERNA][area=cobros][plan_no_conciliado][fiesta=${encodeURIComponent(fiesta.id)}] Reconciliar el plan de pagos con la factura vinculada; no afirmar atraso de la familia.`);
      acciones.push(`Reconciliar el plan y el vínculo de factura de la fiesta ${fiesta.id}; no contactar a la familia ni marcar cuotas.`);
      continue;
    }
    const cobrado = getReconciledSalePayments(invoice, presupuesto).reduce((sum, payment) => sum + payment.amount, 0);
    const cuotasAtrasadas = contarCuotasVencidasNoCubiertas(planCuotas, cobrado, fechaHoy);
    if (cuotasAtrasadas.length < 2) continue;
    hallazgos.push(`[REVISION INTERNA][area=cobros][fiesta=${encodeURIComponent(fiesta.id)}] Hay al menos dos cuotas vencidas y el ledger confirmado mantiene saldo pendiente.`);
    acciones.push(`Revisar el plan y el ledger confirmado de la fiesta ${fiesta.id}; no contactar a la familia ni modificar pagos.`);
  }

  const registro: RegistroEjecucionAgente = {
    id: `reg_anticipador_${ahora.getTime()}`,
    agenteId: 'anticipador',
    agenteNombre: 'Anticipador',
    ejecutadoEn: ahora.toISOString(),
    hallazgos,
    accionesPreparadas: acciones,
    estado: hallazgos.length ? 'alerta' : 'sin_novedades',
  };
  await registrarEjecucionAgente(registro);
  return registro;
}

function fiestaActivaParaAnticipador(fiesta: FiestaEnPlanificacion): boolean {
  if (esFiestaDemo(fiesta)) return false;
  const estado = String(fiesta.estado || '').trim().toLocaleLowerCase('es-UY');
  return !/^demo(?:_|-)/i.test(fiesta.id || '')
    && !['demo', 'demo ak', 'suspendida', 'suspendido', 'cancelada', 'cancelado', 'archivada', 'archivado', 'suspended', 'archived'].includes(estado);
}

function contarCuotasCalendarioVencidas(
  cuotas: Array<{ fechaVencimiento?: string; monto?: number }>,
  hoy: string,
): Array<{ fechaVencimiento: string; monto: number }> {
  return cuotas.flatMap((cuota) => {
    const fecha = String(cuota.fechaVencimiento || '').slice(0, 10);
    const monto = Number(cuota.monto);
    if (!esFechaCalendarioValida(fecha) || !Number.isFinite(monto) || monto <= 0 || fecha >= hoy) return [];
    return [{ fechaVencimiento: fecha, monto }];
  });
}

function esFechaCalendarioValida(value: string): boolean {
  const dia = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const parsed = new Date(`${dia}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dia;
}

export function contarCuotasVencidasNoCubiertas(
  cuotas: Array<{ fechaVencimiento?: string; monto?: number }>,
  cobradoReconciliado: number,
  hoy: string,
): Array<{ fechaVencimiento: string; saldoNoCubierto: number }> {
  const cantidad = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0;
  if (!esFechaCalendarioValida(hoy) || !Number.isFinite(cobradoReconciliado) || cobradoReconciliado < 0) return [];
  if (cuotas.some((cuota) => !esFechaCalendarioValida(String(cuota.fechaVencimiento || '')) || !cantidad(cuota.monto))) return [];

  let disponible = cobradoReconciliado;
  const resultado: Array<{ fechaVencimiento: string; saldoNoCubierto: number }> = [];
  const ordenadas = [...cuotas].sort((a, b) => String(a.fechaVencimiento).slice(0, 10).localeCompare(String(b.fechaVencimiento).slice(0, 10)));
  for (const cuota of ordenadas) {
    const monto = Number(cuota.monto);
    const aplicado = Math.min(monto, disponible);
    disponible -= aplicado;
    const saldoNoCubierto = Math.max(0, monto - aplicado);
    const fecha = String(cuota.fechaVencimiento).slice(0, 10);
    if (fecha < hoy && saldoNoCubierto > 0.01) resultado.push({ fechaVencimiento: fecha, saldoNoCubierto });
  }
  return resultado;
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. EL VIGILANTE DE PUBLICIDAD & META ADS (MONITOREA, NUNCA GASTA SOLO)
// ─────────────────────────────────────────────────────────────────────────────
export async function ejecutarVigilantePublicidad(ahora = new Date()): Promise<RegistroEjecucionAgente> {
  const hallazgos: string[] = [];
  const acciones: string[] = [];

  try {
    const metrics = await loadMetaCommercialMetrics();
    const summary = await getMetaAdsSummary(metrics);

    if (summary.connectionStatus !== 'connected') {
      hallazgos.push('Meta Ads no está configurado o no hay conexión activa con la cuenta publicitaria.');
      acciones.push('Podés vincular tu token de Meta en Ajustes > Conexiones sociales para activar el análisis automático.');
    } else if (summary.campaigns.length === 0) {
      hallazgos.push('No hay campañas de Meta con datos en los últimos 30 días.');
      acciones.push('Sin acciones requeridas.');
    } else {
      for (const camp of summary.campaigns) {
        // El agente MIRA y PROPONE; no pausa ni sube presupuestos solo. Decisión del dueño
        // (YA-RESUELTO, orden 12: "sin gastar ni modificar campañas solo"). Quedó roto hasta el
        // 26/10/2026: pausaba y subía 25% cada 12 horas. Lo frena el-agente-de-publicidad-no-toca-campanias.
        // 1. Alerta: quemando plata sin consultas -> propone pausar
        if (camp.spend >= 1500 && camp.leadsCount === 0) {
          hallazgos.push(`[ALERTA GASTO] La campaña "${camp.name}" gastó ${summary.adCurrency} ${camp.spend.toFixed(0)} sin generar consultas.`);
          acciones.push(`Propuesta para tu OK: pausar la campaña "${camp.name}". No se tocó nada.`);
        }
        // 2. Éxito: campaña rentable -> propone escalar
        else if (camp.leadsCount >= 2 && camp.conversionsCount >= 1 && camp.cpl > 0 && camp.cpl <= (summary.averageCpl || 1000)) {
          hallazgos.push(`[ÉXITO COMERCIAL] La campaña "${camp.name}" rinde bien: consultas a ${summary.adCurrency} ${camp.cpl.toFixed(0)} y ${camp.conversionsCount} fiestas confirmadas.`);
          acciones.push(`Propuesta para tu OK: subir el presupuesto de "${camp.name}". No se tocó nada.`);
        }
        // 3. Aviso: Campaña sin impresiones
        else if (camp.impressions === 0 && camp.spend > 0) {
          hallazgos.push(`[AVISO] La campaña "${camp.name}" se quedó sin impresiones.`);
        }
      }

      if (summary.totalSpend > 0 && summary.totalLeads === 0) {
        hallazgos.push(`[ALERTA GLOBAL] Inversión total de ${summary.adCurrency} ${summary.totalSpend.toFixed(0)} sin consultas registradas.`);
        acciones.push('Revisá los enlaces de destino y la configuración de píxel/CAPI.');
      }

      if (hallazgos.length === 0) {
        hallazgos.push(`Monitoreo de ${summary.campaigns.length} campañas completado: todas rinden dentro de parámetros normales.`);
      }
    }
  } catch (err: any) {
    hallazgos.push(`Error al consultar métricas de Meta: ${err?.message || 'Error desconocido'}`);
  }

  const tieneAlertas = hallazgos.some((h) => h.includes('[ALERTA'));

  const registro: RegistroEjecucionAgente = {
    id: `reg_publicidad_${Date.now()}`,
    agenteId: 'vigilante_publicidad',
    agenteNombre: 'Vigilante de Publicidad & Meta Ads',
    ejecutadoEn: ahora.toISOString(),
    hallazgos,
    accionesPreparadas: acciones.length > 0 ? acciones : ['Campañas monitoreadas sin necesidad de intervención'],
    estado: tieneAlertas ? 'alerta' : 'sin_novedades',
  };

  await registrarEjecucionAgente(registro);
  return registro;
}

// ─────────────────────────────────────────────────────────────────────────────
// EJECUTOR GLOBAL RESPETANDO CONFIGURACIÓN Y LIMITES
// ─────────────────────────────────────────────────────────────────────────────
export type ResultadoEjecucionAgentes = RegistroEjecucionAgente[] & {
  agentesFallidos?: string[];
  errores?: string[];
};

export async function ejecutarAgentesAutonomos(
  ahora = new Date(),
  opciones: { ignorarIntervalo?: boolean } = {},
): Promise<ResultadoEjecucionAgentes> {
  const config = await getConfiguracionAgentes();
  const resultados: RegistroEjecucionAgente[] = [];
  const agentesFallidos: string[] = [];
  const errores: string[] = [];

  for (const agente of config) {
    if (!agente.activo) continue;
    const modo = await getReglaParaTarea(agente.id);
    if (modo === 'apagada') continue;

    // Cada agente espera su propio intervalo: el despertador pasa cada minuto, pero un agente
    // de 15 minutos no corre antes de que pasen 15 desde la última vez.
    if (!opciones.ignorarIntervalo && agente.ultimaEjecucion && agente.intervaloMinutos > 0) {
      const ultima = new Date(agente.ultimaEjecucion).getTime();
      if (Number.isFinite(ultima) && ahora.getTime() - ultima < agente.intervaloMinutos * 60_000) continue;
    }

    try {
      let reg: RegistroEjecucionAgente | null = null;
      switch (agente.id) {
        case 'vigilante_fiestas':
          reg = await ejecutarVigilanteFiestas(ahora);
          break;
        case 'perseguidor_presupuestos':
          reg = await ejecutarPerseguidorPresupuestos(ahora);
          break;
        case 'cobrador':
          reg = await ejecutarCobrador(ahora);
          break;
        case 'generador_contenido':
          reg = await ejecutarGeneradorContenido(ahora);
          break;
        case 'vigilante_noche':
          reg = await ejecutarVigilanteNoche(ahora);
          break;
        case 'vigilante_publicidad':
          reg = await ejecutarVigilantePublicidad(ahora);
          break;
        case 'anticipador':
          reg = await ejecutarAnticipador(ahora);
          break;
      }
      if (reg) {
        resultados.push(reg);
        const falloAgente = reg.estado === 'error' || reg.lecturaFallida === true || reg.ok === false;
        if (falloAgente) {
          agentesFallidos.push(agente.id);
          errores.push(`${agente.nombre}: ${reg.error || reg.hallazgos?.[0] || 'Error de ejecución'}`);
        } else if (modo === 'sola') {
          await registrarAccionSola({ tareaId: agente.id, que: `Ejecutó automáticamente: ${agente.nombre}` });
        }
      }
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : String(err || 'Error desconocido');
      console.error(`[Agentes] Error ejecutando ${agente.id}:`, err);
      agentesFallidos.push(agente.id);
      errores.push(`${agente.nombre}: ${mensaje}`);
    }
  }

  return Object.assign(resultados, { agentesFallidos, errores });
}



/**
 * Consulta interactiva a los Dots de AK (Contador, Comercial, Organizador, Marketing).
 * Respeta permisos estrictos por perfil y las 4 reglas del dueño.
 */
export async function consultarAsistenteAK(params: {
  pregunta: string;
  usuario: { role?: string; roles?: string[]; permissions?: string[] };
  asistenteNombre?: string;
}): Promise<{
  success: boolean;
  respuesta: string;
  agenteAtendio?: string;
  error?: string;
}> {
  const { pregunta, usuario } = params;
  const textoPregunta = pregunta.toLowerCase();

  const esContable = textoPregunta.includes('contab') || textoPregunta.includes('cobro') || textoPregunta.includes('debe') || textoPregunta.includes('saldo');

  if (esContable) {
    const puedeVerConta = puede(usuario, PERMISOS.CONTABILIDAD);
    if (!puedeVerConta) {
      return {
        success: true,
        agenteAtendio: 'Contador',
        respuesta: 'eso no lo tengo para tu perfil',
      };
    }

    const config = await getConfiguracionAgentes();
    const cobradorConfig = config.find(a => a.id === 'cobrador');
    const objetivos = cobradorConfig?.objetivos || [];

    let presupuestos: Presupuesto[] | null = null;
    try {
      if (typeof readDataConDetalle === 'function') {
        const lectura = await readDataConDetalle<Presupuesto[]>('presupuestos.json', []);
        if (lectura.huboFalla || esLecturaFallida(lectura.valor)) {
          presupuestos = null;
        } else {
          presupuestos = Array.isArray(lectura.valor) ? lectura.valor : [];
        }
      } else {
        const raw = await readData<Presupuesto[]>('presupuestos.json', []);
        presupuestos = esLecturaFallida(raw) ? null : (Array.isArray(raw) ? raw : []);
      }
    } catch {
      presupuestos = null;
    }

    if (presupuestos === null) {
      return {
        success: true,
        agenteAtendio: 'Contador',
        respuesta: 'No pude leer los cobros.',
      };
    }

    const { total, deudores } = calcularDeudas(presupuestos);
    const totalPendiente = formatoPlata(total);
    const resumenDeuda =
      deudores.length > 0
        ? `Total pendiente de cobro: ${totalPendiente} en ${deudores.length} presupuesto(s).`
        : `Total pendiente de cobro: ${totalPendiente} (sin saldos pendientes).`;
    const objetivosTexto = objetivos.length > 0 ? ` Objetivos monitoreados: ${objetivos.join(', ')}.` : '';

    return {
      success: true,
      agenteAtendio: 'Contador',
      respuesta: `${resumenDeuda}${objetivosTexto}`,
    };
  }

  return {
    success: true,
    agenteAtendio: 'Organizador',
    respuesta: 'Organización de fiestas al día.',
  };
}

/**
 * Ejecuta una acción de un agente respetando el interruptor "solo" y las cuatro reglas del dueño.
 */
export async function ejecutarAccionDeAgenteConReglas(params: {
  agenteId: string;
  accion: string;
  argumentos?: any;
  interruptorSolo?: boolean;
  usuario: { role?: string; roles?: string[]; permissions?: string[] };
}): Promise<{ success: boolean; mensaje: string; estado: 'ejecutado' | 'esperando_ok' | 'rechazado' }> {
  const { accion, interruptorSolo, usuario } = params;
  const riesgo = nivelDeRiesgo(accion);

  // Regla 1: Acciones prohibidas (nunca cobrar, facturar, mandar mensajes a clientes)
  if (riesgo === 'nunca') {
    return {
      success: false,
      mensaje: 'Acción prohibida por regla de seguridad: eso lo tenés que hacer vos desde su pantalla.',
      estado: 'rechazado',
    };
  }

  // Regla 2: Lo que toca plata o fechas espera el OK del dueño aunque el interruptor diga "solo"
  const tocaPlataOFechas = /plata|monto|cobro|precio|fecha|reunion/i.test(accion);
  const esDuenio = puede(usuario, PERMISOS.ADMINISTRACION);

  if (tocaPlataOFechas && !esDuenio) {
    return {
      success: true,
      mensaje: 'Esta acción toca dinero o fechas y requiere la aprobación explícita del dueño.',
      estado: 'esperando_ok',
    };
  }

  if (interruptorSolo) {
    return {
      success: true,
      mensaje: `Acción ${accion} ejecutada automáticamente por el asistente.`,
      estado: 'ejecutado',
    };
  }

  return {
    success: true,
    mensaje: `Acción ${accion} preparada. Esperando tu OK para ejecutarse.`,
    estado: 'esperando_ok',
  };
}
