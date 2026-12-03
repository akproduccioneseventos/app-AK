'use server';

import { createHash } from 'crypto';

import { idDelIntento } from '@/lib/intento-en-servidor';
import type { CrmLead, CrmStage, NewCrmLeadData, CrmTimelineItem } from '@/types/crm';
import { leerFiestasCrudas } from '@/lib/fiesta/leer-fiestas';
import { readData, writeData, createDataItem, mutateDataItem, deleteDataItem } from '@/lib/data-service';
import { esLecturaFallida } from '@/lib/marca-de-lectura';
import { saveCustomer, getCustomers } from '@/app/actions/customers';
import { addPagoToPresupuesto, getPresupuestoById, updatePresupuesto } from '@/app/actions/presupuestos';
import { saveFiesta, syncFiestaFromBudget, getFiestas } from '@/app/actions/fiesta/fiesta.actions';
import { getInvoiceById, saveInvoice } from '@/app/actions/invoices';
import { createNotification } from '@/lib/notifications/create-notification';
import { idsDeEtapaGanadora, idsDeEtapaPerdida } from '@/lib/crm/etapas-finales';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import type { Presupuesto, PagoCliente, MetodoPago } from '@/types/presupuesto';
import { initialFiestaActualData, defaultModulosContratados } from '@/lib/fiesta-defaults';
import * as logger from '@/lib/logger';
import { normalizePresupuestoFinancials, roundMoney, validatePaymentAgainstBudget, parseCleanMoney } from '@/lib/budget/financial-guardrails';
import { verifySession } from '@/lib/auth/session-token';
import { requirePermiso, requirePermisoAlguno } from '@/lib/auth/require-session';
import { PERMISOS, puede, type Permiso } from '@/lib/auth/perfiles';
import type { CommercialAttribution, CommercialSource } from '@/lib/commercial/acquisition';
import { canalDelProspecto, sanitizeCommercialAttribution } from '@/lib/commercial/acquisition';
import { upsertPublicCommercialLead } from '@/lib/crm/public-lead-persistence';
import { normalizeUruguayPhone } from '@/lib/commercial/contact';
import { enforcePublicRateLimit } from '@/lib/commercial/public-rate-limit';
import { DEFAULT_CRM_STAGES } from '@/lib/crm/default-stages';
import {
  ensureFreshGoogleAccount,
  hasGoogleContactsScope,
  upsertGoogleContact,
} from '@/lib/google-workspace';
import type { GoogleWorkspaceAccount } from '@/types/google-workspace';

import { scheduleCrmMeetingInternal } from '@/lib/crm/crm-meeting';
import { crmMutex } from '@/lib/crm/turno-crm';
import { mergeConversacionMessages } from '@/lib/crm/conversacion';
const LEADS_FILE = 'crm-leads.json';
const CRM_LEADS_COLLECTION = 'prospectos';
const STAGES_FILE = 'crm-stages.json';
const GOOGLE_ACCOUNTS_FILE = '_google-workspace-accounts.json';
const PRESUPUESTOS_FILE = 'presupuestos.json';
const TRASH_NAMES = ['test', 'prueba', 'asdf', 'qwerty', 'xxx', 'zzz', 'aaa', 'bbb', 'admin', 'usuario', 'user', 'nombre'];

const SIN_BASE = () => process.env.AK_USE_LOCAL_JSON_ONLY === 'true';

/** Normalizes a phone number: removes spaces, dashes, parens and keeps the last 9 digits. */
function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-().+]/g, '').replace(/\D/g, '').slice(-9);
}

/** Normalizes a name for comparison: lowercase, trim, collapse spaces. */
function normalizeName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

function cleanCrmLeadForFirestore(lead: CrmLead): CrmLead {
  return JSON.parse(JSON.stringify(lead)) as CrmLead;
}

async function createCrmLeadDocument(newLead: CrmLead, knownLeads?: CrmLead[]): Promise<void> {
  if (!SIN_BASE()) {
    await createDataItem(LEADS_FILE, CRM_LEADS_COLLECTION, newLead.id, cleanCrmLeadForFirestore(newLead));
    return;
  }
  await crmMutex.runExclusive(async () => {
    const leads = knownLeads ?? await readData<CrmLead[]>(LEADS_FILE, []);
    await writeData(LEADS_FILE, [...leads, newLead]);
  });
}

async function mutateCrmLeadDocument(
  leadId: string,
  mutate: (lead: CrmLead) => CrmLead,
): Promise<CrmLead | null> {
  if (!SIN_BASE()) {
    return mutateDataItem<CrmLead>(LEADS_FILE, CRM_LEADS_COLLECTION, leadId, (actual) => {
      return cleanCrmLeadForFirestore(mutate(actual));
    });
  }

  return crmMutex.runExclusive(async () => {
    const leads = await readData<CrmLead[]>(LEADS_FILE, []);
    const index = leads.findIndex((lead) => lead.id === leadId);
    if (index === -1) return null;
    leads[index] = mutate(leads[index]);
    await writeData(LEADS_FILE, leads);
    return leads[index];
  });
}

async function deleteCrmLeadDocument(leadId: string): Promise<boolean> {
  if (!SIN_BASE()) {
    return deleteDataItem(LEADS_FILE, CRM_LEADS_COLLECTION, leadId);
  }
  return crmMutex.runExclusive(async () => {
    const leads = await readData<CrmLead[]>(LEADS_FILE, []);
    const next = leads.filter((lead) => lead.id !== leadId);
    if (next.length === leads.length) return false;
    await writeData(LEADS_FILE, next);
    return true;
  });
}

const MIN_NAME_LENGTH_FOR_PARTIAL_MATCH = 6;
const getBudgetSourceLabel = (source?: string) => {
  if (source === 'simulator_assistant') return 'Simulador con asistente';
  if (source === 'simulator_common') return 'Simulador común';
  if (source === 'portal_led') return 'Portal LED';
  if (source === 'simulator') return 'Simulador';
  return 'Manual';
};

function namesAreSimilar(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (na === nb) return true;
  if (na.length >= MIN_NAME_LENGTH_FOR_PARTIAL_MATCH && nb.includes(na)) return true;
  if (nb.length >= MIN_NAME_LENGTH_FOR_PARTIAL_MATCH && na.includes(nb)) return true;
  return false;
}

function toTitleCase(name: string): string {
  return name.toLowerCase().split(' ').map(word =>
    word ? word.charAt(0).toUpperCase() + word.slice(1) : word
  ).join(' ');
}

/**
 * Quién entra al CRM (auditoría con las 35 preguntas, 5/10/2026). Antes alcanzaba cualquier
 * sesión: el personal y el operador también tienen una, y podían leer el teléfono de cada
 * prospecto, moverlo de etapa o cargar una seña. Prospectos piden CRM; la seña y la reserva,
 * contabilidad. Devuelve la misma forma que `verifySession` para no cambiar cada llamada.
 */
async function sesionConPermiso(permiso: Permiso): Promise<{ success: boolean; error?: string; user?: { userId?: string; email?: string; role?: string; perfil?: string } }> {
  const r = await requirePermiso(permiso);
  return r.ok ? { success: true, user: r.user } : { success: false, error: r.error };
}

export async function getCrmStages(): Promise<CrmStage[]> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) throw new Error('No autorizado');
  const stages = await readData<CrmStage[]>(STAGES_FILE, DEFAULT_CRM_STAGES);
  return stages.length > 0 ? stages : DEFAULT_CRM_STAGES;
}

export async function getCrmLeads(page?: number, limit = 50): Promise<CrmLead[]> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) throw new Error('No autorizado');
  const allLeads = await readData<CrmLead[]>(LEADS_FILE, []);
  const decoratedLeads = await (async () => {
    try {
      const [fiestas, presupuestos] = await Promise.all([
        leerFiestasCrudas(true),
        readData<Presupuesto[]>('presupuestos.json', []),
      ]);
      const budgetById = new Map(presupuestos.map((p) => [p.id, p]));
      const latestContractByPresupuesto = new Map<string, { tipo?: string; fecha?: string; plantillaId?: string }>();
      for (const fiesta of fiestas) {
        if (!fiesta.presupuestoId || !fiesta.contratoGenerado?.tipo) continue;
        const current = latestContractByPresupuesto.get(fiesta.presupuestoId);
        if (!current || (fiesta.contratoGenerado.fecha || '') > (current.fecha || '')) {
          latestContractByPresupuesto.set(fiesta.presupuestoId, fiesta.contratoGenerado);
        }
      }
      return allLeads.map((lead) => {
        const budget = lead.presupuestoId ? budgetById.get(lead.presupuestoId) : undefined;
        const withBudgetVisits = budget ? {
          ...lead,
          presupuestoVecesVisto: budget.vecesVisto ?? lead.presupuestoVecesVisto,
          presupuestoVistoAt: budget.vistoPorElClienteAt ?? lead.presupuestoVistoAt,
        } : lead;
        const contract = lead.presupuestoId ? latestContractByPresupuesto.get(lead.presupuestoId) : undefined;
        if (!contract?.tipo) return withBudgetVisits;
        return {
          ...withBudgetVisits,
          contractGeneratedType: contract.tipo,
          contractGeneratedAt: contract.fecha,
          contractTemplateId: contract.plantillaId,
        };
      });
    } catch {
      return allLeads;
    }
  })();

  if (page === undefined) return decoratedLeads;
  const start = page * limit;
  return decoratedLeads.slice(start, start + limit);
}

export async function getCrmLeadsForDashboard(): Promise<CrmLead[]> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) throw new Error('No autorizado');
  return readData<CrmLead[]>(LEADS_FILE, []);
}

export type CrmAgendaEntry = Pick<CrmLead, 'id' | 'name' | 'phone' | 'followUpDate'>;
export type CrmLeadOption = Pick<CrmLead, 'id' | 'name'>;

export async function getCrmAgendaEntries(): Promise<CrmAgendaEntry[]> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) throw new Error('No autorizado');
  const leads = await readData<CrmLead[]>(LEADS_FILE, []);
  return leads
    .filter((lead) => Boolean(lead.followUpDate) && !Number.isNaN(new Date(lead.followUpDate!).getTime()))
    .map(({ id, name, phone, followUpDate }) => ({ id, name, phone, followUpDate }))
    .sort((a, b) => new Date(a.followUpDate!).getTime() - new Date(b.followUpDate!).getTime());
}

export async function getCrmLeadOptions(): Promise<CrmLeadOption[]> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) throw new Error('No autorizado');
  const leads = await readData<CrmLead[]>(LEADS_FILE, []);
  return leads
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function addCrmLead(leadData: NewCrmLeadData, opciones?: { idIntento?: string }): Promise<{ success: boolean; lead?: CrmLead; error?: string; duplicate?: CrmLead }> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) return { success: false, error: auth.error };
  const nameCleaned = (leadData.name || '').trim().replace(/\s+/g, ' ');
  const nameOnlyLetters = nameCleaned.replace(/\p{Emoji}/gu, '').replace(/\d/g, '').trim();
  if (nameCleaned.length < 3) {
    return { success: false, error: 'El nombre es demasiado corto (mínimo 3 caracteres).' };
  }
  if (nameOnlyLetters.length < 2) {
    return { success: false, error: 'El nombre debe contener al menos 2 letras reales.' };
  }
  if (/^\d+$/.test(nameCleaned)) {
    return { success: false, error: 'El nombre no puede ser solo números.' };
  }
  if (TRASH_NAMES.includes(nameCleaned.toLowerCase())) {
    return { success: false, error: 'El nombre no es válido.' };
  }

  // Sanitize other fields
  const nameNormalized = toTitleCase(nameCleaned);
  const phoneNormalized = leadData.phone ? leadData.phone.replace(/[\s\-().]/g, '') : leadData.phone;
  const notesSanitized = leadData.notes ? leadData.notes.slice(0, 1000) : leadData.notes;

  const sanitizedData: NewCrmLeadData = {
    ...leadData,
    name: nameNormalized,
    phone: phoneNormalized,
    notes: notesSanitized,
  };

  const leads = await getCrmLeads();
  const stages = await getCrmStages();
  const now = new Date().toISOString();

  // Pregunta 58: si la respuesta se perdio y la persona reintenta, el prospecto ya esta con ese id.
  // Sin esto, el reintento chocaba con SU PROPIO registro y decia "ya existe" despues de guardar.
  const idDeLaPantalla = idDelIntento('lead', opciones?.idIntento);
  const yaGuardado = idDeLaPantalla ? leads.find((l) => l.id === idDeLaPantalla) : undefined;
  if (yaGuardado) return { success: true, lead: yaGuardado };

  // Duplicate detection by phone
  if (sanitizedData.phone) {
    const normalizedPhone = normalizePhone(sanitizedData.phone);
    const duplicate = leads.find((l) => {
      if (!l.phone || normalizePhone(l.phone) !== normalizedPhone) return false;
      if (sanitizedData.presupuestoId && l.presupuestoId === sanitizedData.presupuestoId) return false;
      return true;
    });
    if (duplicate) {
      logger.warn('[CRM] Duplicado detectado por teléfono:', { existing: duplicate.name, incoming: nameNormalized });
      return { success: false, error: `Ya existe un prospecto con este teléfono: "${duplicate.name}".`, duplicate };
    }
  }

  // Duplicate detection by similar name + same event type
  const partyType = sanitizedData.partyType;
  const duplicateByName = leads.find(l => {
    const sameEventType = !partyType || !l.partyType || l.partyType === partyType;
    return namesAreSimilar(l.name, nameNormalized) && sameEventType;
  });
  if (duplicateByName) {
    logger.warn('[CRM] Duplicado detectado por nombre:', { existing: duplicateByName.name, incoming: nameNormalized });
    return { success: false, error: `Ya existe un prospecto con un nombre similar: "${duplicateByName.name}".`, duplicate: duplicateByName };
  }

  const newLead: CrmLead = {
    ...sanitizedData,
    ...(sanitizedData.conversacion ? { conversacion: mergeConversacionMessages(undefined, sanitizedData.conversacion) } : {}),
    ...(sanitizedData.atiende ? { atiende: sanitizedData.atiende } : {}),
    ...(sanitizedData.esProspectoDudoso !== undefined ? { esProspectoDudoso: sanitizedData.esProspectoDudoso } : {}),
    id: idDeLaPantalla ?? `lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    updatedAt: now,
    currentStageId: sanitizedData.currentStageId || stages[0].id,
    timeline: [
      {
        id: `tl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        type: 'lead_created',
        timestamp: now,
        description: 'Prospecto creado',
      },
    ],
  };
  await createCrmLeadDocument(newLead, leads);

  // Notificación de negocio: nuevo prospecto/lead ingresado
  createNotification({
    titulo: 'Nuevo Prospecto',
    mensaje: `Nuevo lead registrado: ${newLead.name}${newLead.partyType ? ` (${newLead.partyType})` : ''}.`,
    href: `/contabilidad/crm`,
    icono: 'MessageSquareText',
    tipo: 'aviso',
    entidadRelacionadaId: newLead.id,
    rolDestino: 'admin',
  }).catch(err => console.warn('Error creating lead notification:', err));

  logger.info('[CRM] Nuevo prospecto registrado:', { id: newLead.id, name: newLead.name, partyType: newLead.partyType });

  return { success: true, lead: newLead };
}

export async function moveCrmLead(leadId: string, newStageId: string, meetingDate?: string): Promise<{ success: boolean; lead?: CrmLead; error?: string }> {
  const auth = await sesionConPermiso(PERMISOS.CRM);
  if (!auth.success) return { success: false, error: auth.error };
  const lead = await mutateCrmLeadDocument(leadId, (current) => ({
    ...current,
    currentStageId: newStageId,
    updatedAt: new Date().toISOString(),
    ...(meetingDate ? { followUpDate: meetingDate } : {}),
  }));
  return lead ? { success: true, lead } : { success: false, error: 'No encontrado' };
}

export async function scheduleCrmMeeting(leadId: string, date: string, title?: string): Promise<{ success: boolean; lead?: CrmLead; error?: string }> {
    const auth = await sesionConPermiso(PERMISOS.CRM);
    if (!auth.success) return { success: false, error: auth.error };
    // Una sola copia de como se anota la reunion: la usan el equipo (aca, con sesion) y el
    // simulador de la web (sin sesion). Dos copias se despegan en un mes.
    return scheduleCrmMeetingInternal(leadId, date, title);
}

export async function deleteCrmLead(leadId: string): Promise<{ success: boolean; error?: string }> {
    const auth = await verifySession();
    if (!auth.success) return { success: false, error: auth.error };
    if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Solo administradores pueden eliminar leads.' };

    // Un prospecto que ya firmó no se borra. Su presupuesto quedaría sin dueño y
    // se pierde de dónde vino esa venta: al buscar el origen de un cobro no
    // aparece nada. Es fácil confundir un contrato viejo con un duplicado.
    const lead = (await getCrmLeads()).find(l => l.id === leadId);
    if (lead?.presupuestoId) {
      let presupuestos: any[];
      try {
        presupuestos = await readData<any[]>('presupuestos.json', []);
      } catch {
        return {
          success: false,
          error: 'No pudimos comprobar si este prospecto ya firmó. Probá de nuevo.',
        };
      }
      const vinculado = (presupuestos || []).find(p => p?.id === lead.presupuestoId);
      const contratado = vinculado?.estado === 'Aceptado' || vinculado?.estado === 'Facturado';
      if (contratado) {
        return {
          success: false,
          error: `No se puede borrar: este prospecto tiene el presupuesto ${vinculado?.numero ?? lead.presupuestoId} ya ${String(vinculado.estado).toLowerCase()}. Si es un duplicado, desvinculá primero el presupuesto.`,
        };
      }
    }

    return await deleteCrmLeadDocument(leadId)
      ? { success: true }
      : { success: false, error: 'No encontrado' };
}

/**
 * Resets the CRM by deleting all leads from Firestore. Stages are preserved.
 * This is a destructive admin-only operation and requires explicit confirmation in the UI.
 */
export async function resetCrm(): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
  // El auditor prueba todo menos los borrados masivos (17/11/2026).
  await (await import('@/lib/auth/solo-lectura')).exigirQueNoBorreTodo();
    try {
        const auth = await verifySession();
        if (!auth.success) return { success: false, error: auth.error };
        if (!puede(auth.user, PERMISOS.ADMINISTRACION)) {
            return { success: false, error: 'Acceso restringido a administradores.' };
        }
        const leads = await getCrmLeads();
        const deletedCount = leads.length;

        const { dbAdmin } = await import('@/lib/firebase/server');
        if (dbAdmin) {
            const snapshot = await dbAdmin.collection('prospectos').get();
            const batchSize = 450;
            const docs = snapshot.docs;
            for (let i = 0; i < docs.length; i += batchSize) {
                const batch = dbAdmin.batch();
                docs.slice(i, i + batchSize).forEach((doc: { ref: any }) => batch.delete(doc.ref));
                await batch.commit();
            }
        }

        // writeData clears persisted leads in the active storage backend (Firestore).
        await writeData(LEADS_FILE, []);
        // Keep the local JSON mirror in sync as an explicit fallback/source for local tooling.
        const fs = await import('fs/promises');
        const path = await import('path');
        const localLeadsPath = path.join(process.cwd(), 'src', 'data', LEADS_FILE);
        try {
            await fs.writeFile(localLeadsPath, JSON.stringify([], null, 2), 'utf-8');
        } catch (localWriteError) {
            logger.warn('[CRM] No se pudo limpiar espejo local de leads tras reset:', localWriteError);
        }

        logger.info('[CRM] CRM reiniciado por admin. Prospectos eliminados:', { deletedCount });
        return { success: true, deletedCount };
    } catch (error: any) {
        logger.error('[CRM] Error al reiniciar CRM:', error);
        return { success: false, error: error.message || 'Error al reiniciar el CRM.' };
    }
}

export async function recordWhatsAppOpened(leadId: string, message: string): Promise<{ success: boolean; lead?: CrmLead; error?: string }> {
    const auth = await sesionConPermiso(PERMISOS.CRM);
    if (!auth.success) return { success: false, error: auth.error };
    const now = new Date().toISOString();
    const noteEntry = `[WhatsApp abierto ${new Date(now).toLocaleString('es-ES', { timeZone: 'America/Montevideo' })}]: ${message.slice(0, 120)}${message.length > 120 ? '…' : ''}`;
    const timelineEntry: CrmTimelineItem = {
        id: `tl_${Date.now()}`,
        type: 'whatsapp_opened',
        timestamp: now,
        description: `WhatsApp abierto con mensaje preparado: ${message.slice(0, 80)}${message.length > 80 ? '…' : ''}`,
    };
    const lead = await mutateCrmLeadDocument(leadId, (current) => ({
      ...current,
      updatedAt: now,
      notes: current.notes ? `${current.notes}\n${noteEntry}` : noteEntry,
      timeline: [...(current.timeline || []), timelineEntry],
    }));
    return lead ? { success: true, lead } : { success: false, error: 'Prospecto no encontrado' };
}

export async function updateCrmLeadField(
    leadId: string,
    fields: Partial<Pick<CrmLead, 'assignedTo' | 'notes' | 'followUpDate' | 'conversacion' | 'atiende' | 'esProspectoDudoso'>>
): Promise<{ success: boolean; lead?: CrmLead; error?: string }> {
    const auth = await sesionConPermiso(PERMISOS.CRM);
    if (!auth.success) return { success: false, error: auth.error };
    const lead = await mutateCrmLeadDocument(leadId, (current) => ({
      ...current,
      ...fields,
      ...(fields.conversacion !== undefined
        ? { conversacion: mergeConversacionMessages(current.conversacion, fields.conversacion) }
        : {}),
      updatedAt: new Date().toISOString(),
    }));
    return lead ? { success: true, lead } : { success: false, error: 'Prospecto no encontrado' };
}

async function leadTienePresupuestoContratado(lead: CrmLead): Promise<{ checked: boolean; contratado: boolean }> {
  if (!lead.presupuestoId) return { checked: true, contratado: false };
  try {
    const presupuestos = await readData<any[]>(PRESUPUESTOS_FILE, []);
    const vinculado = (presupuestos || []).find((p) => p?.id === lead.presupuestoId);
    const contratado = vinculado?.estado === 'Aceptado' || vinculado?.estado === 'Facturado';
    return { checked: true, contratado };
  } catch {
    return { checked: false, contratado: false };
  }
}

export async function confirmarProspectoDudoso(
  leadId: string,
  esProspecto: boolean,
): Promise<{ success: boolean; action?: 'confirmed' | 'removed'; lead?: CrmLead; error?: string }> {
  const auth = await requirePermiso(PERMISOS.CRM);
  if (!auth.ok) return { success: false, error: auth.error || 'No autorizado' };

  const leads = await readData<CrmLead[]>(LEADS_FILE, []);
  const lead = (leads || []).find((l) => l.id === leadId);
  if (!lead) return { success: false, error: 'Prospecto no encontrado' };

  const now = new Date().toISOString();

  if (!esProspecto) {
    const check = await leadTienePresupuestoContratado(lead);
    if (!check.checked) {
      return { success: false, error: 'No pudimos comprobar si este prospecto ya firmó. Probá de nuevo.' };
    }
    if (check.contratado) {
      return { success: false, error: 'No se puede borrar: este prospecto tiene un presupuesto contratado.' };
    }

    if (lead.phone) {
      const phoneToAdd = normalizeUruguayPhone(lead.phone) || lead.phone.trim();
      const waConfig = await readData<Record<string, any>>('whatsapp-config.json', {});
      const actuales: string[] = Array.isArray(waConfig?.numerosPersonales) ? waConfig.numerosPersonales : [];
      const yaEsta = actuales.some((n) => (normalizeUruguayPhone(n) || String(n).trim()) === phoneToAdd);
      if (!yaEsta && phoneToAdd) {
        await writeData('whatsapp-config.json', {
          ...waConfig,
          numerosPersonales: [...actuales, phoneToAdd],
        });
      }
    }

    const deleted = await deleteCrmLeadDocument(leadId);
    return deleted ? { success: true, action: 'removed' } : { success: false, error: 'Prospecto no encontrado' };
  }

  const updated = await mutateCrmLeadDocument(leadId, (current) => ({
    ...current,
    esProspectoDudoso: false,
    updatedAt: now,
    timeline: [
      ...(current.timeline || []),
      {
        id: `tl_confirm_${Date.now()}`,
        type: 'note_added',
        timestamp: now,
        description: 'Confirmado como prospecto en el CRM.',
      },
    ],
  }));

  return updated ? { success: true, action: 'confirmed', lead: updated } : { success: false, error: 'Prospecto no encontrado' };
}

export async function devolverCharlaAlAsistenteAction(
  leadId: string,
): Promise<{ success: boolean; lead?: CrmLead; error?: string }> {
  const auth = await requirePermiso(PERMISOS.CRM);
  if (!auth.ok) return { success: false, error: auth.error || 'No autorizado' };

  const now = new Date().toISOString();
  const updated = await mutateCrmLeadDocument(leadId, (current) => {
    const ultimoCanal = current.conversacion?.[current.conversacion.length - 1]?.canal || 'whatsapp';
    const conversacionActualizada = mergeConversacionMessages(current.conversacion, [
      {
        id: `msg_handoff_${Date.now()}`,
        canal: ultimoCanal,
        direccion: 'sistema',
        texto: 'La charla volvió al asistente virtual.',
        fecha: now,
      },
    ]);
    return {
      ...current,
      atiende: 'asistente',
      ...(conversacionActualizada ? { conversacion: conversacionActualizada } : {}),
      timeline: [
        ...(current.timeline || []),
        {
          id: `tl_handoff_${Date.now()}`,
          type: 'assistant_handoff',
          timestamp: now,
          description: 'Charla devuelta al asistente virtual.',
        },
      ],
      updatedAt: now,
    };
  });

  if (!updated) return { success: false, error: 'Prospecto no encontrado' };

  try {
    const { devolverCharlaAlAsistentePorClave } = await import('@/lib/whatsapp/asistente-de-prospectos');
    if (updated.phone) {
      await devolverCharlaAlAsistentePorClave('whatsapp', updated.phone).catch((e) => console.warn('[CRM] Paso secundario sin completar:', e));
    }
    const senderIds = new Set<string>();
    for (const msg of updated.conversacion || []) {
      const sid = typeof msg.meta?.senderId === 'string' ? msg.meta.senderId : undefined;
      if (sid && (msg.canal === 'instagram_dm' || msg.canal === 'messenger')) {
        const key = `${msg.canal}:${sid}`;
        if (!senderIds.has(key)) {
          senderIds.add(key);
          await devolverCharlaAlAsistentePorClave(msg.canal, sid).catch((e) => console.warn('[CRM] Paso secundario sin completar:', e));
        }
      }
    }
  } catch {
    // Si no está disponible el estado auxiliar, el lead ya quedó actualizado en el CRM
  }

  return { success: true, lead: updated };
}

export async function checkDuplicatePhone(phone: string): Promise<{ duplicate: CrmLead | null }> {
    const auth = await sesionConPermiso(PERMISOS.CRM);
    if (!auth.success) throw new Error('No autorizado');
    if (!phone) return { duplicate: null };
    const leads = await getCrmLeads();
    const normalized = normalizePhone(phone);
    const found = leads.find(l => l.phone && normalizePhone(l.phone) === normalized) ?? null;
    return { duplicate: found };
}

export async function registerContractDeposit(params: {
  presupuesto: Presupuesto;
  monto: number;
  referencia?: string;
  /**
   * Cómo entró la plata. Es obligatorio a propósito.
   *
   * Antes era opcional y, si no venía, se guardaba "Efectivo". Un cliente que
   * transfería quedaba asentado como que pagó en mano, y ese método se copiaba
   * después al pago de la factura. Adivinar cómo entró la plata desordena la
   * caja y no se puede reconstruir después.
   */
  metodoPago: MetodoPago;
}): Promise<{ updatedPresupuesto: Presupuesto; pagoId: string; avisoFactura?: string }> {
  const auth = await sesionConPermiso(PERMISOS.CONTABILIDAD);
  if (!auth.success) throw new Error('No autorizado');

  const { presupuesto, monto, referencia, metodoPago } = params;

  // Pregunta 58: la seña del contrato es UNA por presupuesto, con número fijo. Si se firma de nuevo
  // porque la respuesta se perdió, el cobro ya está y no se agrega otro.
  const idCrudo = `pago_senia_contrato_${presupuesto.id}`;
  const pagoId = /^[a-zA-Z0-9_-]{8,80}$/.test(idCrudo)
    ? idCrudo
    : `pago_senia_contrato_${createHash('sha256').update(String(presupuesto.id)).digest('hex').slice(0, 32)}`;
  const yaEstaba = (presupuesto.pagosCliente ?? []).some((p) => p.id === pagoId);

  if (!yaEstaba) {
    const paymentValidation = validatePaymentAgainstBudget(presupuesto, monto, { includePendingForLimit: true });
    if (!paymentValidation.ok) {
      throw new Error(paymentValidation.error);
    }
  }

  const normalizedAmount = roundMoney(monto);
  const now = new Date().toISOString();

  const newPago: PagoCliente = {
    id: pagoId,
    fecha: now,
    monto: normalizedAmount,
    metodoPago,
    referencia: referencia ?? 'Seña registrada al firmar contrato',
    estadoPago: 'confirmado',
  };

  // El cobro entra por el camino de cobros, que relee el presupuesto adentro de una
  // transaccion. El guardado general que viene despues ya no puede tocar los cobros.
  const anotado = await addPagoToPresupuesto(presupuesto.id, newPago);
  if (!anotado.success) {
    throw new Error(anotado.error || 'No se pudo registrar la seña en el presupuesto.');
  }
  const updatedPagosCliente = anotado.presupuesto?.pagosCliente ?? [...(presupuesto.pagosCliente ?? []), newPago];

  // Si el cobro ya estaba (reintento), la seña acumulada no se suma otra vez.
  const yaContado = yaEstaba;
  const updatedPresupuesto: Presupuesto = normalizePresupuestoFinancials({
    ...presupuesto,
    pagosCliente: updatedPagosCliente,
    // (si el primer intento no llegó a guardar la seña acumulada, se completa con el monto del cobro que ya estaba)
    senia: yaContado
      ? roundMoney(Math.max(Number(presupuesto.senia) || 0, Number((presupuesto.pagosCliente ?? []).find((p) => p.id === pagoId)?.monto) || 0))
      : roundMoney((Number(presupuesto.senia) || 0) + (Number(normalizedAmount) || 0)),
  }, { preserveStoredTotal: true });

  // Sync invoice payments if invoice exists
  let avisoFactura: string | undefined;
  if (presupuesto.invoiceId) {
    try {
      const invoice = await getInvoiceById(presupuesto.invoiceId);
      if (invoice && !(invoice.payments ?? []).some((p) => p.id === pagoId)) {
        const metodoStr = newPago.metodoPago as string;
        const invoiceMethod: 'Transferencia' | 'Efectivo' | 'Tarjeta' | 'Otro' =
          (metodoStr === 'Transferencia Bancaria' || metodoStr === 'Transferencia') ? 'Transferencia'
          : metodoStr === 'Tarjeta' ? 'Tarjeta'
          : metodoStr === 'Efectivo' ? 'Efectivo'
          : 'Otro';
        const invoicePayment = {
          id: pagoId,
          paymentDate: now,
          amount: normalizedAmount,
          method: invoiceMethod,
          notes: referencia ?? 'Seña registrada al firmar contrato',
        };
        const updatedInvoice = {
          ...invoice,
          payments: [...(invoice.payments ?? []), invoicePayment],
        };
        // Se mira si la factura lo tomó: devuelve el error en vez de tirarlo, y antes la seña quedaba
        // en el presupuesto y no en la factura sin que nadie se enterara (auditoría contable 22/10).
        const guardada = await saveInvoice(updatedInvoice);
        if (!guardada.success) {
          avisoFactura = `La seña quedó en el presupuesto, pero no en su factura: ${guardada.error || 'la factura no la aceptó'}. Revisala en Facturas.`;
        }
      }
    } catch (e) {
      logger.warn('[registerContractDeposit] Error syncing invoice payments', e);
      avisoFactura = 'La seña quedó en el presupuesto, pero no se pudo pasar a su factura. Revisala en Facturas.';
    }
  }

  return { updatedPresupuesto, pagoId, ...(avisoFactura ? { avisoFactura } : {}) };
}

export async function confirmBookingWithContract(formData: FormData): Promise<{ success: boolean; fiestaId?: string; error?: string; aviso?: string; avisoDeLaSena?: string }> {
  try {
    const auth = await sesionConPermiso(PERMISOS.CONTABILIDAD);
    if (!auth.success) return { success: false, error: auth.error };
    const leadId = formData.get('leadId') as string;
    const presupuestoId = formData.get('presupuestoId') as string;
    const contractFile = formData.get('contract') as File | null;
    const archiveLead = formData.get('archiveLead') === 'true';

    // Datos finales del formulario (prioridad sobre los datos stale del lead/presupuesto)
    const formName = (formData.get('name') as string)?.trim() || undefined;
    const formPhone = (formData.get('phone') as string)?.trim() || undefined;
    const ci = (formData.get('ci') as string)?.trim() || undefined;
    const address = (formData.get('address') as string)?.trim() || undefined;
    const formSalon = (formData.get('salon') as string)?.trim() || undefined;
    const formFechaEvento = (formData.get('eventoFecha') as string)?.trim() || undefined;
    const rawMontoSenia = formData.get('montoSenia') as string | undefined;
    const formMontoSenia = rawMontoSenia ? parseCleanMoney(rawMontoSenia) : undefined;
    const formMetodoPago = (formData.get('metodoPago') as MetodoPago | null) ?? undefined;
    const formCompanyName = (formData.get('companyName') as string)?.trim() || undefined;
    const formTaxId = (formData.get('taxId') as string)?.trim() || undefined;

    if (!leadId || !presupuestoId) throw new Error('Datos incompletos.');

    // Validate file only if one was provided
    const hasFile = contractFile && contractFile.size > 0;
    if (hasFile && contractFile.type !== 'application/pdf') {
      throw new Error('El archivo de contrato debe ser un PDF.');
    }

    const [leads, presupuesto, stages, customersList, fiestas] = await Promise.all([
      getCrmLeads(),
      getPresupuestoById(presupuestoId),
      getCrmStages(),
      getCustomers(),
      leerFiestasCrudas(true)
    ]);

    const lead = leads.find(l => l.id === leadId);
    if (!lead || !presupuesto) throw new Error('Datos no encontrados');

    // Idempotency: Check if a Fiesta for this budget already exists
    const existingFiesta = fiestas.find(f => f.presupuestoId === presupuestoId);
    if (existingFiesta) {
      logger.info(`[CRM] Reservación ya confirmada para presupuestoId ${presupuestoId}. Retornando fiesta existente: ${existingFiesta.id}`);
      return { success: true, fiestaId: existingFiesta.id };
    }

    const conversionStage = stages.find(s => s.isConversionStage);

    // Usar datos del formulario cuando estén disponibles; fallback a los datos del lead/presupuesto
    const finalName = formName || lead.name;
    const finalPhone = formPhone || lead.phone;
    const finalSalon = formSalon || presupuesto.salonFiestas;
    const finalFechaEvento = formFechaEvento || presupuesto.eventoFecha;
    const finalCompanyName = formCompanyName || (lead as any).companyName || (presupuesto as any).clienteEmpresa;
    const finalTaxId = formTaxId || (lead as any).taxId;

    let contractFileName: string | undefined;

    // 1. Save contract file if provided
    if (hasFile) {
      const { uploadToStorage } = await import('@/lib/firebase/storage');
      const sanitizedLeadName = finalName.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9._-]/g, '');
      const storageName = `contrato_${sanitizedLeadName}_${Date.now()}.pdf`;
      const storagePath = `contracts/${storageName}`;
      const arrayBuffer = await contractFile!.arrayBuffer();
      contractFileName = await uploadToStorage(Buffer.from(arrayBuffer), storagePath, 'application/pdf', false);
    }

    // 2. Create Customer with overridden form data
    const existingCustomer = customersList.find(c => c.presupuestoId === presupuestoId);
    let customerId = existingCustomer?.id;

    if (!customerId) {
      const customerResult = await saveCustomer({
        name: finalName,
        phone: finalPhone,
        companyName: finalCompanyName || undefined,
        taxId: finalTaxId || undefined,
        ci,
        address,
        estadoCliente: 'Actual',
        partyDate: finalFechaEvento,
        partyType: presupuesto.eventoTipo,
        venueName: finalSalon,
        guestCount: presupuesto.invitadosCantidad,
        ...(contractFileName ? { contractFileName } : {}),
        presupuestoId: presupuesto.id,
      } as any, { skipFiestaCreation: true });

      if (!customerResult.success || !customerResult.id) throw new Error(customerResult.error);
      customerId = customerResult.id;
    }

    // 3. Construir info de firma del contrato
    const now = new Date().toISOString();

    const contratoFirmaInfo = {
      isSigned: true,
      method: 'physical' as const,
      signedAt: now,
      signedBy: finalName,
      notes: `Firma registrada al confirmar contratación. CI: ${ci || 'N/D'}. Domicilio: ${address || 'N/D'}.`,
    };

    // 3. Update Presupuesto FIRST with form data, set estado='Aceptado'
    const presupuestoWithFormData: Presupuesto = {
      ...presupuesto,
      estado: 'Aceptado',
      clienteNombre: finalName,
      clienteContacto: finalPhone || presupuesto.clienteContacto,
      salonFiestas: finalSalon,
      eventoFecha: finalFechaEvento || presupuesto.eventoFecha,
      fechaFirmaContrato: now,
    };

    // 4. Register deposit via registerContractDeposit
    let finalPresupuesto = presupuestoWithFormData;
    let avisoDeLaSena: string | undefined;
    if (formMontoSenia !== undefined && formMontoSenia > 0) {
      // No se adivina cómo entró la plata: antes, si no venía el método, se
      // asentaba "Efectivo" y una transferencia quedaba anotada como plata en
      // mano, también en la factura.
      if (!formMetodoPago) {
        throw new Error('Falta indicar cómo entró la seña (efectivo, transferencia, etc.).');
      }
      const { updatedPresupuesto, avisoFactura } = await registerContractDeposit({
        presupuesto: presupuestoWithFormData,
        monto: formMontoSenia,
        referencia: 'Seña registrada al firmar contrato',
        metodoPago: formMetodoPago,
      });
      finalPresupuesto = updatedPresupuesto;
      avisoDeLaSena = avisoFactura;
    }

    // 5. Save the fully updated presupuesto
    // Se mira si se guardo: seguir de largo creaba la fiesta con el presupuesto sin
    // los datos del contrato, y la pantalla decia que el contrato quedo firmado.
    const guardadoDelPresupuesto = await updatePresupuesto(finalPresupuesto);
    if (!guardadoDelPresupuesto.success) {
      return { success: false, error: guardadoDelPresupuesto.error || 'No se pudo guardar el presupuesto del contrato.' };
    }

    // 6. Create Fiesta using updated presupuesto data
    const newFiesta: FiestaEnPlanificacion = {
      ...initialFiestaActualData,
      id: `fiesta_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      estado: 'Contratada',
      presupuestoId: presupuesto.id,
      contratoFirmaInfo,
      configuracion: {
        ...initialFiestaActualData.configuracion,
        clienteId: customerId,
        nombreEvento: `${presupuesto.eventoTipo} de ${finalName}`,
        fechaEvento: finalFechaEvento,
        nombreLugar: finalSalon,
        invitadosEstimados: presupuesto.invitadosCantidad,
        presupuestoEstimado: presupuesto.totalConDescuento ?? presupuesto.costoTotalEstimado,
      }
    };
    newFiesta.modulosContratados = { ...defaultModulosContratados };
    const savedFiesta = await saveFiesta(newFiesta);
    if (!savedFiesta.success) {
      return { success: false, error: savedFiesta.error || 'No se pudo crear la fiesta vinculada al contrato.' };
    }

    // 7. Sync from budget (now uses fresh data)
    await syncFiestaFromBudget(newFiesta.id);

    // 8. Update lead: move to conversion stage, add timeline events, link contract
    {
      const timelineItems: CrmTimelineItem[] = [
          {
            id: `tl_contract_${Date.now()}`,
            type: 'contract_signed',
            timestamp: now,
            description: `Contrato firmado. CI: ${ci || 'N/D'}. Salón: ${finalSalon || 'N/D'}.`,
          },
      ];
      if (formMontoSenia !== undefined && formMontoSenia > 0) {
        timelineItems.push({
          id: `tl_deposit_${Date.now()}`,
          type: 'deposit_registered',
          timestamp: now,
          description: `Seña registrada: $${formMontoSenia.toLocaleString('es-UY')} UYU.`,
          meta: { monto: formMontoSenia },
        });
      }
      timelineItems.push({
          id: `tl_event_${Date.now()}`,
          type: 'event_created',
          timestamp: now,
          description: `Evento creado: ${newFiesta.configuracion.nombreEvento} (ID: ${newFiesta.id}).`,
      });
      await mutateCrmLeadDocument(leadId, (current) => ({
        ...current,
        ...(archiveLead && conversionStage ? { currentStageId: conversionStage.id } : {}),
        ...(contractFileName ? { contractFileName } : {}),
        timeline: [
          ...(current.timeline || []),
          ...timelineItems,
        ],
        updatedAt: now,
      } as CrmLead));
    }

    // no-mira-el-resultado: es un aviso en el panel interno; si no entra no cambia ningun dato
    await createNotification({
      mensaje: `¡Contratación Confirmada! ${finalName} es ahora cliente. ${contractFileName ? 'Contrato vinculado.' : 'El borrador del contrato está listo para revisar.'}`,
      href: `/fiestas/nueva?fiestaId=${newFiesta.id}`,
      icono: 'PartyPopper'
    });

    return {
      success: true,
      fiestaId: newFiesta.id,
      ...(avisoDeLaSena ? { aviso: avisoDeLaSena, avisoDeLaSena } : {}),
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function confirmBooking(leadId: string, presupuestoId: string, archiveLead = false): Promise<{ success: boolean; fiestaId?: string; error?: string }> {
  try {
    const auth = await sesionConPermiso(PERMISOS.CONTABILIDAD);
    if (!auth.success) return { success: false, error: auth.error };
    const [leads, presupuesto, stages, customersList, fiestas] = await Promise.all([
      getCrmLeads(),
      getPresupuestoById(presupuestoId),
      getCrmStages(),
      getCustomers(),
      leerFiestasCrudas(true)
    ]);

    const lead = leads.find(l => l.id === leadId);
    if (!lead || !presupuesto) throw new Error("Datos no encontrados");

    // Idempotency: Check if a Fiesta for this budget already exists
    const existingFiesta = fiestas.find(f => f.presupuestoId === presupuestoId);
    if (existingFiesta) {
      logger.info(`[CRM] Reservación ya confirmada para presupuestoId ${presupuestoId}. Retornando fiesta existente: ${existingFiesta.id}`);
      return { success: true, fiestaId: existingFiesta.id };
    }

    const conversionStage = stages.find(s => s.isConversionStage);

    // 1. Crear Cliente con datos completos del presupuesto y lead
    //    Skip automatic fiesta creation - we create the fiesta manually below with budget data
    const existingCustomer = customersList.find(c => c.presupuestoId === presupuestoId);
    let customerId = existingCustomer?.id;

    if (!customerId) {
      const customerResult = await saveCustomer({
        name: lead.name,
        phone: lead.phone,
        companyName: (lead as any).companyName || (presupuesto as any).clienteEmpresa || undefined,
        taxId: (lead as any).taxId || undefined,
        estadoCliente: 'Actual',
        partyDate: presupuesto.eventoFecha,
        partyType: presupuesto.eventoTipo,
        venueName: presupuesto.salonFiestas,
        guestCount: presupuesto.invitadosCantidad,
        presupuestoId: presupuesto.id,
      } as any, { skipFiestaCreation: true });

      if (!customerResult.success || !customerResult.id) throw new Error(customerResult.error);
      customerId = customerResult.id;
    }

    // 2. Crear Fiesta
    const newFiesta: FiestaEnPlanificacion = {
      ...initialFiestaActualData,
      id: `fiesta_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      estado: 'Contratada',
      presupuestoId: presupuesto.id,
      configuracion: {
        ...initialFiestaActualData.configuracion,
        clienteId: customerId,
        nombreEvento: `${presupuesto.eventoTipo} de ${lead.name}`,
        fechaEvento: presupuesto.eventoFecha,
        nombreLugar: presupuesto.salonFiestas,
        invitadosEstimados: presupuesto.invitadosCantidad,
        presupuestoEstimado: presupuesto.totalConDescuento ?? presupuesto.costoTotalEstimado,
      }
    };

    newFiesta.modulosContratados = { ...defaultModulosContratados };

    const savedFiesta = await saveFiesta(newFiesta);
    if (!savedFiesta.success) {
      return { success: false, error: savedFiesta.error || 'No se pudo crear la fiesta.' };
    }

    // 3. Actualizar Presupuesto a Aceptado
    await updatePresupuesto({ ...presupuesto, estado: 'Aceptado' });

    // 4. Disparar Sincronización Maestra (Personal, Lavadero, etc.)
    await syncFiestaFromBudget(newFiesta.id);

    // 5. Mover Lead a conversión solo si el usuario lo solicitó explícitamente
    if (archiveLead && conversionStage) {
      const movedLead = await moveCrmLead(lead.id, conversionStage.id);
      if (!movedLead.success) {
        logger.warn(`[convertLeadToClient] No se pudo mover el lead a etapa de conversión: ${movedLead.error}`);
      }
    }

    // no-mira-el-resultado: es un aviso en el panel interno; si no entra no cambia ningun dato
    await createNotification({
      mensaje: `¡Contratación Confirmada! ${lead.name} es ahora cliente.`,
      href: `/fiestas/nueva?fiestaId=${newFiesta.id}`,
      icono: 'PartyPopper'
    });

    return { success: true, fiestaId: newFiesta.id };

  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getCrmKpiData() {
    const auth = await sesionConPermiso(PERMISOS.CRM);
    if (!auth.success) return { success: false, error: auth.error };
    try {
      const [leads, presupuestos, stages] = await Promise.all([
          getCrmLeads(),
          readData<any[]>('presupuestos.json', []),
          getCrmStages(),
      ]);

      // Las etapas ganadora y perdedora se deducen de la configuracion, no se
      // escriben a mano: el embudo se puede personalizar y con codigos fijos los
      // numeros salian mal sin avisar.
      const ganadoras = idsDeEtapaGanadora(stages);
      const perdedoras = idsDeEtapaPerdida(stages);
      const terminadas = new Set([...ganadoras, ...perdedoras]);

      const activeLeads = leads.filter(l => !terminadas.has(l.currentStageId ?? ''));
      const pipelineValue = (presupuestos || [])
          .filter(p => !(p as { archived?: boolean }).archived && activeLeads.some(l => l.presupuestoId === p.id))
          .reduce((sum, p) => sum + (Number(p.totalConDescuento ?? p.costoTotalEstimado) || 0), 0);

      const wonCount = leads.filter(l => ganadoras.has(l.currentStageId ?? '')).length;
      const lostCount = leads.filter(l => perdedoras.has(l.currentStageId ?? '')).length;
      const totalFinished = wonCount + lostCount;

      return {
          success: true,
          data: {
              activeLeads: activeLeads.length,
              pipelineValue,
              conversionRate: totalFinished > 0 ? (wonCount / totalFinished) * 100 : 0,
              wonLeads: wonCount,
              lostLeads: lostCount
          }
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || 'No se pudieron cargar las métricas del CRM.',
      };
    }
}

export async function getCrmBoardData(): Promise<{
    success: boolean;
    data?: { stages: CrmStage[]; leads: CrmLead[]; kpis: any };
    error?: string;
}> {
    const auth = await sesionConPermiso(PERMISOS.CRM);
    if (!auth.success) return { success: false, error: auth.error };
    try {
        const [stages, leads, presupuestos] = await Promise.all([
            getCrmStages(),
            getCrmLeads(),
            readData<any[]>('presupuestos.json', []),
        ]);
        if (esLecturaFallida(presupuestos)) {
            return { success: false, error: 'No se pudieron leer los presupuestos del tablero.' };
        }
        const ganadoras = idsDeEtapaGanadora(stages);
        const perdedoras = idsDeEtapaPerdida(stages);
        const terminadas = new Set([...ganadoras, ...perdedoras]);

        const activeLeads = leads.filter(lead => !terminadas.has(lead.currentStageId ?? ''));
        const pipelineValue = (presupuestos || [])
            .filter(presupuesto => !(presupuesto as { archived?: boolean }).archived && activeLeads.some(lead => lead.presupuestoId === presupuesto.id))
            .reduce((sum, presupuesto) => sum + (Number(presupuesto.totalConDescuento ?? presupuesto.costoTotalEstimado) || 0), 0);
        const wonLeads = leads.filter(lead => ganadoras.has(lead.currentStageId ?? '')).length;
        const lostLeads = leads.filter(lead => perdedoras.has(lead.currentStageId ?? '')).length;
        const totalFinished = wonLeads + lostLeads;
        return {
            success: true,
            data: {
                stages,
                leads,
                kpis: {
                    activeLeads: activeLeads.length,
                    pipelineValue,
                    conversionRate: totalFinished > 0 ? (wonLeads / totalFinished) * 100 : 0,
                    wonLeads,
                    lostLeads,
                },
            },
        };
    } catch (error: any) {
        return { success: false, error: error.message || 'No se pudo cargar el tablero comercial.' };
    }
}

export async function findLeadByBudgetOrCreate(presupuesto: any) {
    await requirePermisoAlguno(PERMISOS.CRM);
    const leads = await getCrmLeads();
    const stages = await getCrmStages();
    const budgetSource = presupuesto.source || 'manual';
    const budgetTimestamp = presupuesto.timestamp || new Date().toISOString();

    // Normalizar datos de búsqueda para evitar duplicados
    const searchName = presupuesto.clienteNombre?.toLowerCase().trim().replace(/\s+/g, ' ');
    const searchPhone = presupuesto.clienteContacto ? normalizePhone(presupuesto.clienteContacto) : undefined;

    // 1. Intentar encontrar por ID vinculada o ID de presupuesto
    let leadIndex = leads.findIndex(l =>
        (presupuesto.leadId && l.id === presupuesto.leadId) ||
        (l.presupuestoId === presupuesto.id)
    );

    // 2. Intentar encontrar por Nombre o Teléfono Normalizado (Evita duplicados)
    if (leadIndex === -1 && (searchName || searchPhone)) {
        leadIndex = leads.findIndex(l => {
            const leadName = l.name?.toLowerCase().trim().replace(/\s+/g, ' ');
            const leadPhone = l.phone ? normalizePhone(l.phone) : undefined;
            return (searchName && leadName === searchName) ||
                   (searchPhone && leadPhone && leadPhone === searchPhone);
        });
    }

    if (leadIndex === -1) {
        // Crear nuevo si no se encuentra nada
        const res = await addCrmLead({
            name: presupuesto.clienteNombre,
            phone: presupuesto.clienteContacto,
            presupuestoId: presupuesto.id,
            presupuestoEstado: presupuesto.estado,
            partyType: presupuesto.eventoTipo,
            venueName: presupuesto.salonFiestas,
            guestCount: presupuesto.invitadosCantidad,
            budgetSource,
            lastBudgetAt: budgetTimestamp,
            currentStageId: stages[0].id
        } as NewCrmLeadData);
        return { lead: res.lead!, isNew: true };
    } else {
        const leadId = leads[leadIndex].id;
        const updatedLead = await mutateCrmLeadDocument(leadId, (current) => {
          let currentStageId = current.currentStageId;
          if (presupuesto.estado === 'Aceptado' || presupuesto.estado === 'Facturado') {
            currentStageId = stages.find((stage) => stage.isConversionStage)?.id || currentStageId;
          } else if (presupuesto.estado === 'Enviado' && (currentStageId === stages[0].id || currentStageId === 's1')) {
            currentStageId = stages.find((stage) => stage.name.toLowerCase().includes('presupuesto'))?.id || currentStageId;
          }
          return {
            ...current,
            presupuestoId: presupuesto.id,
            presupuestoEstado: presupuesto.estado,
            ...(presupuesto.invoiceId ? { invoiceId: presupuesto.invoiceId } : {}),
            ...(presupuesto.clienteContacto ? { phone: presupuesto.clienteContacto } : {}),
            ...(presupuesto.eventoTipo ? { partyType: presupuesto.eventoTipo } : {}),
            ...(presupuesto.salonFiestas ? { venueName: presupuesto.salonFiestas } : {}),
            ...(presupuesto.invitadosCantidad ? { guestCount: presupuesto.invitadosCantidad } : {}),
            budgetSource,
            lastBudgetAt: budgetTimestamp,
            currentStageId,
            timeline: [
              ...(current.timeline || []),
              {
                id: `tl_${Date.now()}`,
                type: 'presupuesto_created',
                timestamp: budgetTimestamp,
                description: `Presupuesto ${presupuesto.numero ? `#${presupuesto.numero}` : ''} registrado desde ${getBudgetSourceLabel(budgetSource)}`.trim(),
                meta: { source: budgetSource },
              },
            ],
            updatedAt: new Date().toISOString(),
          };
        });
        return { lead: updatedLead || leads[leadIndex], isNew: false };
    }
}

export interface LandingLeadData {
  nombre: string;
  telefono: string;
  email?: string;
  tipoEvento?: string;
  fechaEstimada?: string;
  invitados?: number;
  mensaje?: string;
  fuente: CommercialSource | 'promo-widget' | 'landing-bodas' | 'landing-xv' | 'landing-eventos' | 'landing-quince' | 'landing-cumpleanos' | 'landing-empresas' | 'landing-infantiles';
  acquisition?: CommercialAttribution;
  marketingConsent?: boolean;
}

async function syncLandingLeadToGoogleContacts(data: LandingLeadData, phone: string) {
  const accounts = await readData<GoogleWorkspaceAccount[]>(GOOGLE_ACCOUNTS_FILE, []);
  const accountIndex = accounts.findIndex((account) => account.kind === 'company');
  if (accountIndex === -1) return;

  const account = await ensureFreshGoogleAccount(accounts[accountIndex]);
  if (account !== accounts[accountIndex]) {
    const nextAccounts = [...accounts];
    nextAccounts[accountIndex] = account;
    await writeData(GOOGLE_ACCOUNTS_FILE, nextAccounts);
  }
  if (account.status !== 'connected' || !account.accessToken || !hasGoogleContactsScope(account)) return;

  await upsertGoogleContact(account, {
    name: data.nombre,
    email: data.email,
    phone,
    organization: 'Prospectos AK Producciones',
    notes: [data.tipoEvento, data.fechaEstimada, data.mensaje].filter(Boolean).join(' | '),
  });
}

export async function saveLead(data: LandingLeadData): Promise<{ success: boolean; error?: string }> {
  try {
    const phone = normalizeUruguayPhone(data.telefono);
    if (data.nombre.trim().length < 3) {
      return { success: false, error: 'Ingresa un nombre válido.' };
    }
    if (!/^09\d{7}$/.test(phone)) {
      return { success: false, error: 'Ingresa un celular uruguayo válido.' };
    }
    await enforcePublicRateLimit({
      scope: 'landing-lead',
      identity: phone,
      limit: 4,
      windowMs: 60 * 60 * 1000,
    });
    const source: CommercialSource = data.fuente === 'promo-widget'
      ? 'campaign'
      : data.fuente === 'landing-bodas'
        ? 'landing_bodas'
        : (data.fuente === 'landing-xv' || data.fuente === 'landing-quince')
          ? 'landing_xv'
          : data.fuente === 'landing-empresas'
            ? 'landing_empresas'
            : data.fuente === 'landing-infantiles'
              ? 'landing_infantiles'
              : (data.fuente === 'landing-eventos' || data.fuente === 'landing-cumpleanos')
                ? 'landing_eventos'
                : data.fuente;
    /**
     * DE DONDE VINO Y QUE PAGINA VISITO SON DOS COSAS DISTINTAS.
     *
     * Antes la pagina **pisaba** el canal: un prospecto que llegaba de un anuncio de
     * Facebook y caia en la landing de bodas quedaba guardado como "landing_bodas", y
     * **el anuncio que se pago desaparecia**. Lo encontro Codex el 8 de septiembre de
     * 2026.
     *
     * Ahora el canal que ya venia -facebook, instagram, campana- manda, y la pagina
     * solo se usa cuando no se sabe de donde vino. Lo desconocido sigue siendo
     * desconocido: no se marca nada como Facebook por las dudas.
     */
    const acquisition = sanitizeCommercialAttribution({
      ...data.acquisition,
      source: canalDelProspecto(data.acquisition?.source, source),
      entryPath: data.acquisition?.entryPath || `/landing/${data.fuente || 'sin-detalle'}`,
    }, 'landing');
    await upsertPublicCommercialLead({
      name: data.nombre,
      phone,
      email: data.email,
      partyType: data.tipoEvento,
      eventDate: data.fechaEstimada,
      guestCount: data.invitados,
      notes: [
        data.mensaje ? `Mensaje: ${data.mensaje}` : '',
        `Fuente declarada: ${data.fuente}`,
      ].filter(Boolean).join('\n'),
      budgetSource: 'manual',
      acquisition,
      marketingConsent: data.marketingConsent === true,
      marketingConsentSource: data.marketingConsent === true ? 'formulario-landing' : undefined,
    });

    if (data.marketingConsent === true) {
      const trackingTask = Promise.allSettled([
        import('@/lib/marketing/meta-ads')
          .then(({ trackMetaConversionEvent }) => trackMetaConversionEvent({
            eventName: 'Lead',
            email: data.email,
            phone,
            source: data.fuente,
          })),
        syncLandingLeadToGoogleContacts(data, phone),
      ]);
      try {
        const nextServer = (await import('next/server')) as { after?: (task: Promise<unknown>) => void };
        if (typeof nextServer.after === 'function') nextServer.after(trackingTask);
        else void trackingTask;
      } catch {
        void trackingTask;
      }
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export interface FiestaAtraccionItem {
  fiestaId: string;
  nombreFiesta: string;
  fechaFiesta: string;
  tipoEvento?: string;
  prospectosCount: number;
  presupuestosCount: number;
  contratadosCount: number;
  prospectos: Array<{
    id: string;
    name: string;
    createdAt: string;
    presupuestoId?: string;
    presupuestoEstado?: string;
    isContracted: boolean;
    campaign?: string;
    source?: string;
  }>;
}

export interface FiestaAtraccionReportResponse {
  success: boolean;
  data?: FiestaAtraccionItem[];
  totalProspectos: number;
  totalPresupuestos: number;
  totalContratados: number;
  fiestasConAtraccion: number;
  availableYears: number[];
  error?: string;
}

export async function getAtraccionFiestasReport(
  filterYear?: number
): Promise<FiestaAtraccionReportResponse> {
  try {
    await requirePermisoAlguno(PERMISOS.CRM);

    const [allLeads, allFiestas, stages] = await Promise.all([
      readData<CrmLead[]>(LEADS_FILE, []),
      getFiestas(true).catch(() => []),
      readData<CrmStage[]>(STAGES_FILE, DEFAULT_CRM_STAGES),
    ]);

    const winningStages = idsDeEtapaGanadora(stages || DEFAULT_CRM_STAGES);

    const fiestasMap = new Map<string, FiestaEnPlanificacion>();
    const availableYearsSet = new Set<number>();
    const currentYear = new Date().getFullYear();
    availableYearsSet.add(currentYear);

    for (const f of allFiestas) {
      fiestasMap.set(f.id, f);
      const fecha = f.configuracion?.fechaEvento;
      if (fecha) {
        const y = new Date(fecha).getFullYear();
        if (!Number.isNaN(y)) availableYearsSet.add(y);
      }
    }

    // Group leads by fiestaId (using acquisition.refFiestaId or fallback history)
    const grouped = new Map<string, CrmLead[]>();

    for (const lead of allLeads) {
      if (lead.createdAt) {
        const ly = new Date(lead.createdAt).getFullYear();
        if (!Number.isNaN(ly)) availableYearsSet.add(ly);
      }

      const fiestaId = lead.acquisition?.refFiestaId
        || lead.acquisitionHistory?.find((h) => h.refFiestaId)?.refFiestaId;

      if (fiestaId) {
        const existing = grouped.get(fiestaId) || [];
        existing.push(lead);
        grouped.set(fiestaId, existing);
      }
    }

    const items: FiestaAtraccionItem[] = [];
    let totalProspectos = 0;
    let totalPresupuestos = 0;
    let totalContratados = 0;

    for (const [fiestaId, leads] of grouped.entries()) {
      const fiesta = fiestasMap.get(fiestaId);
      const nombreFiesta = fiesta?.configuracion?.nombreEvento
        || fiesta?.configuracion?.clienteNombre
        || leads[0]?.referrerEventName
        || `Fiesta #${fiestaId}`;
      const fechaFiesta = fiesta?.configuracion?.fechaEvento || '';
      const tipoEvento = (fiesta?.configuracion?.tipoCelebracion as string) || leads[0]?.partyType;

      // Filter by year if requested
      if (filterYear) {
        const fiestaYear = fechaFiesta ? new Date(fechaFiesta).getFullYear() : undefined;
        const hasLeadInYear = leads.some((l) => l.createdAt && new Date(l.createdAt).getFullYear() === filterYear);
        if (fiestaYear !== filterYear && !hasLeadInYear) {
          continue;
        }
      }

      const prospectosCount = leads.length;
      let presupuestosCount = 0;
      let contratadosCount = 0;

      const prospectos = leads.map((l) => {
        const hasBudget = Boolean(l.presupuestoId || l.presupuestoEstado);
        const stageId = l.currentStageId || '';
        const isContracted = winningStages.has(stageId)
          || stageId === 'ganado'
          || stageId === 's4'
          || l.presupuestoEstado === 'Facturado'
          || l.presupuestoEstado === 'Aceptado'
          || Boolean(l.invoiceId);

        if (hasBudget) presupuestosCount++;
        if (isContracted) contratadosCount++;

        return {
          id: l.id,
          name: l.name,
          createdAt: l.createdAt,
          presupuestoId: l.presupuestoId,
          presupuestoEstado: l.presupuestoEstado,
          isContracted,
          campaign: l.acquisition?.campaign,
          source: l.acquisition?.source,
        };
      });

      totalProspectos += prospectosCount;
      totalPresupuestos += presupuestosCount;
      totalContratados += contratadosCount;

      items.push({
        fiestaId,
        nombreFiesta,
        fechaFiesta,
        tipoEvento,
        prospectosCount,
        presupuestosCount,
        contratadosCount,
        prospectos,
      });
    }

    // Sort descending by most prospects attracted, then most contracted
    items.sort((a, b) => b.prospectosCount - a.prospectosCount || b.contratadosCount - a.contratadosCount);

    const availableYears = Array.from(availableYearsSet).sort((a, b) => b - a);

    return {
      success: true,
      data: items,
      totalProspectos,
      totalPresupuestos,
      totalContratados,
      fiestasConAtraccion: items.length,
      availableYears,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Error al obtener reporte de atracción por fiesta',
      totalProspectos: 0,
      totalPresupuestos: 0,
      totalContratados: 0,
      fiestasConAtraccion: 0,
      availableYears: [],
    };
  }
}

