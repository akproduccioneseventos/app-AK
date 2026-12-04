'use server';

import { idDelIntento } from '@/lib/intento-en-servidor';
import type { Customer, CustomerStatus } from '@/types/customer';
import { readData, readDataConDetalle, writeData, createDataItem, mutateDataItem, deleteDataItem } from '@/lib/data-service';
import { uploadToStorage, deleteFromStorage } from '@/lib/firebase/storage';
import { createNewFiestaForCustomer } from './fiesta/fiesta.actions';
import { createNotification } from '@/lib/notifications/create-notification';
import { triggerWhatsAppAutomation } from '@/lib/whatsapp-automation-engine';
import * as logger from '@/lib/logger';
import { verifySession } from '@/lib/auth/session-token';
import { requirePermiso, requirePermisoAlguno } from '@/lib/auth/require-session';
import { PERMISOS } from '@/lib/auth/perfiles';
import { hoyEnUruguay, parseUruguayDate, sanitizeActionError } from '@/lib/utils';
import { diaCalendario } from '@/lib/reportes/rango-de-dias';

/** Quien puede VER fichas de clientes (teléfono, documento, dirección). */
const VER_CLIENTES = [PERMISOS.CRM, PERMISOS.CONTABILIDAD, PERMISOS.ORGANIZACION] as const;

/** Quien puede crear, cambiar o borrar clientes: nunca el personal ni el operador. */
async function requirePermisoParaTocarClientes(): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const permiso of [PERMISOS.CRM, PERMISOS.CONTABILIDAD]) {
    if ((await requirePermiso(permiso)).ok) return { ok: true };
  }
  const r = await requirePermiso(PERMISOS.CRM);
  return { ok: false, error: r.ok ? 'Tu perfil no tiene acceso a esta parte.' : r.error };
}
import { AsyncMutex } from '@/lib/mutex';

const CUSTOMERS_FILE = 'customers.json';
const CUSTOMERS_COLLECTION = 'clientes';
const customersMutex = new AsyncMutex();
const SIN_BASE = () => process.env.AK_USE_LOCAL_JSON_ONLY === 'true';

// Storage paths for different document types
const STORAGE_CONTRACTS_PATH = 'contracts';
const STORAGE_BUDGETS_PATH = 'budgets';
const STORAGE_SALON_CONTRACTS_PATH = 'salon-contracts';


export async function getCustomers(): Promise<Customer[]> {
  await requirePermisoAlguno(...VER_CLIENTES);
  return readData<Customer[]>(CUSTOMERS_FILE, []);
}

export async function getCustomersConDetalle(): Promise<{
  customers: Customer[];
  huboFalla: boolean;
  motivo?: string;
}> {
  try {
    await requirePermisoAlguno(...VER_CLIENTES);
    const { valor, huboFalla, motivo } = await readDataConDetalle<Customer[]>(CUSTOMERS_FILE, []);
    return {
      customers: Array.isArray(valor) ? valor : [],
      huboFalla,
      motivo,
    };
  } catch (error) {
    return {
      customers: [],
      huboFalla: true,
      motivo: sanitizeActionError(error) || 'No se pudo leer la base de clientes.',
    };
  }
}

export async function getCustomerById(id: string): Promise<Customer | null> {
  await requirePermisoAlguno(...VER_CLIENTES);
  const customers = await getCustomers();
  return customers.find(c => c.id === id) || null;
}

export async function saveCustomer(
  customerData: Omit<Customer, 'id'> | Customer | FormData,
  options?: { skipFiestaCreation?: boolean; idIntento?: string }
): Promise<{ success: boolean; id?: string; customer?: Customer; error?: string }> {
  const auth = await requirePermisoParaTocarClientes();
  if (!auth.ok) return { success: false, error: auth.error };
  let customers = await getCustomers();
  let customerId: string;
  let customerToSave: Partial<Customer> = {};
  let isNewCustomer = false;

  let contractFile: File | null = null;
  let budgetFile: File | null = null;
  let salonContractFile: File | null = null;

  if (customerData instanceof FormData) {
    customerToSave.name = customerData.get('name') as string;
    customerToSave.companyName = customerData.get('companyName') as string | undefined;
    customerToSave.address = customerData.get('address') as string | undefined;
    customerToSave.phone = customerData.get('phone') as string | undefined;
    customerToSave.taxId = customerData.get('taxId') as string | undefined;

    customerToSave.partyDate = customerData.get('partyDate') as string | undefined;
    customerToSave.partyTime = customerData.get('partyTime') as string | undefined;
    customerToSave.partyType = customerData.get('partyType') as string | undefined;
    customerToSave.partyForWhom = customerData.get('partyForWhom') as string | undefined;
    const guestCountStr = customerData.get('guestCount') as string | undefined;
    customerToSave.guestCount = guestCountStr ? parseInt(guestCountStr, 10) : undefined;
    customerToSave.venueName = customerData.get('venueName') as string | undefined;

    contractFile = customerData.get('contract') as File | null;
    budgetFile = customerData.get('budget') as File | null;
    salonContractFile = customerData.get('salonContract') as File | null;

    const formId = customerData.get('id') as string | undefined;
    if (formId) customerToSave.id = formId;

    const estadoClienteForm = customerData.get('estadoCliente') as CustomerStatus | undefined;
    if(estadoClienteForm) customerToSave.estadoCliente = estadoClienteForm;

  } else {
    customerToSave = { ...customerData };
  }

  if (!customerToSave.name?.trim() && !customerToSave.companyName?.trim()) {
    return { success: false, error: 'El nombre del cliente o de la empresa es obligatorio.' };
  }

  if (customerToSave.id) { // Update
    customerId = customerToSave.id;
    if (SIN_BASE()) {
      const index = customers.findIndex(c => c.id === customerId);
      if (index === -1) {
        return { success: false, error: `Cliente con ID ${customerId} no encontrado.` };
      }
      const existingCustomer = customers[index];
      customerToSave = {
        ...existingCustomer,
        ...customerToSave,
        name: customerToSave.name || customerToSave.companyName || existingCustomer.name || 'Sin Nombre Asignado',
        estadoCliente: customerToSave.estadoCliente || existingCustomer.estadoCliente || 'Actual',
        contractFileName: contractFile ? undefined : (customerToSave.contractFileName || existingCustomer.contractFileName),
        budgetFileName: budgetFile ? undefined : (customerToSave.budgetFileName || existingCustomer.budgetFileName),
        salonContractFileName: salonContractFile ? undefined : (customerToSave.salonContractFileName || existingCustomer.salonContractFileName),
      };
    }
  } else { // Create
    // Pregunta 58: si la respuesta se perdio y la persona reintenta, el cliente ya esta con ese id: se
    // devuelve ese, sin repetir la fiesta, el aviso ni el WhatsApp de "cliente nuevo".
    const idDeLaPantalla = idDelIntento('cust', options?.idIntento);
    const yaGuardado = idDeLaPantalla ? customers.find((c) => c.id === idDeLaPantalla) : undefined;
    if (yaGuardado) return { success: true, id: yaGuardado.id, customer: yaGuardado };
    isNewCustomer = true;
    customerId = idDeLaPantalla ?? `cust_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newCustomerBase: Omit<Customer, 'id'> = {
        ...(customerToSave as Omit<Customer, 'id'>),
        name: customerToSave.name || customerToSave.companyName || 'Sin Nombre Asignado',
        estadoCliente: customerToSave.estadoCliente || 'Actual',
    };
    customerToSave = {
      ...newCustomerBase,
      id: customerId,
      name: newCustomerBase.name || newCustomerBase.companyName || '', // Ensure name is set on creation
    };
  }

  if (contractFile && contractFile.size > 0) {
    try {
      if (contractFile.type !== 'application/pdf') {
        throw new Error('El contrato debe ser un archivo PDF.');
      }
      const bytes = await contractFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const uniqueFilename = `contract_${customerId}_${Date.now()}_${contractFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const storagePath = `${STORAGE_CONTRACTS_PATH}/${customerId}/${uniqueFilename}`;
      const fileUrl = await uploadToStorage(buffer, storagePath, 'application/pdf', false);
      (customerToSave as Customer).contractFileName = fileUrl;
    } catch (fileError: any) {
      console.error("Error saving contract file:", fileError);
      return { success: false, error: `Error al guardar archivo de contrato: ${fileError.message}` };
    }
  }

  if (budgetFile && budgetFile.size > 0) {
    try {
       if (budgetFile.type !== 'application/pdf') {
        throw new Error('El presupuesto debe ser un archivo PDF.');
      }
      const bytes = await budgetFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const uniqueFilename = `budget_${customerId}_${Date.now()}_${budgetFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const storagePath = `${STORAGE_BUDGETS_PATH}/${customerId}/${uniqueFilename}`;
      const fileUrl = await uploadToStorage(buffer, storagePath, 'application/pdf', false);
      (customerToSave as Customer).budgetFileName = fileUrl;
    } catch (fileError: any) {
      console.error("Error saving budget file:", fileError);
      return { success: false, error: `Error al guardar archivo de presupuesto: ${fileError.message}` };
    }
  }

  if (salonContractFile && salonContractFile.size > 0) {
    try {
      if (salonContractFile.type !== 'application/pdf') {
        throw new Error('El contrato del salón debe ser un archivo PDF.');
      }
      const bytes = await salonContractFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const uniqueFilename = `salon_contract_${customerId}_${Date.now()}_${salonContractFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const storagePath = `${STORAGE_SALON_CONTRACTS_PATH}/${customerId}/${uniqueFilename}`;
      const fileUrl = await uploadToStorage(buffer, storagePath, 'application/pdf', false);
      (customerToSave as Customer).salonContractFileName = fileUrl;
    } catch (fileError: any) {
      console.error("Error saving salon contract file:", fileError);
      return { success: false, error: `Error al guardar archivo de contrato del salón: ${fileError.message}` };
    }
  }

  try {
    if (!SIN_BASE()) {
      if (isNewCustomer) {
        await createDataItem(CUSTOMERS_FILE, CUSTOMERS_COLLECTION, customerId, customerToSave as Customer);
      } else {
        const guardado = await mutateDataItem<Customer>(CUSTOMERS_FILE, CUSTOMERS_COLLECTION, customerId, (actual) => ({
          ...actual,
          ...customerToSave,
          name: customerToSave.name || customerToSave.companyName || actual.name || actual.companyName || 'Sin Nombre Asignado',
          estadoCliente: customerToSave.estadoCliente || actual.estadoCliente || 'Actual',
          contractFileName: customerToSave.contractFileName || actual.contractFileName,
          budgetFileName: customerToSave.budgetFileName || actual.budgetFileName,
          salonContractFileName: customerToSave.salonContractFileName || actual.salonContractFileName,
        }));
        if (!guardado) return { success: false, error: `Cliente con ID ${customerId} no encontrado.` };
        customerToSave = guardado;
      }
    } else {
      await customersMutex.runExclusive(async () => {
        const list = await readData<Customer[]>(CUSTOMERS_FILE, []);
        const idx = list.findIndex(c => c.id === customerId);
        if (idx !== -1) {
          list[idx] = customerToSave as Customer;
        } else {
          list.push(customerToSave as Customer);
        }
        await writeData(CUSTOMERS_FILE, list, (a, b) => (a.companyName || a.name || '').localeCompare(b.companyName || b.name || ''));
      });
    }
    logger.info('[Cliente] Guardado exitoso:', customerId, (customerToSave as Customer).name);
  } catch (writeError: any) {
    logger.error('[Cliente] Error al guardar:', writeError.message || writeError);
    if (writeError?.message?.includes('Acceso de auditor')) {
      return { success: false, error: writeError.message };
    }
    return { success: false, error: 'No se pudo guardar el cliente. Intentá de nuevo.' };
  }

  if (isNewCustomer && !options?.skipFiestaCreation) {
    try {
      await createNewFiestaForCustomer(customerToSave as Customer);
    } catch (e: any) {
      // Don't fail the whole operation if fiesta creation fails, but log it.
      console.warn(`Customer ${customerId} created, but failed to create associated event: ${e.message}`);
    }
  }

  if (isNewCustomer) {
    createNotification({
      titulo: 'Nuevo Cliente',
      mensaje: `Nuevo cliente registrado: ${(customerToSave as Customer).name}.`,
      href: `/customers`,
      icono: 'KanbanSquare',
      tipo: 'info',
      entidadRelacionadaId: customerId,
      rolDestino: 'admin',
    }).catch(err => logger.warn('[Cliente] Error creating customer notification:', err));

    // WhatsApp automation: fire-and-forget for new customers
    triggerWhatsAppAutomation('cliente_nuevo', {
      targetId: customerId,
      targetName: (customerToSave as Customer).name,
      targetType: 'cliente',
      targetPhone: (customerToSave as Customer).phone,
      nombre: (customerToSave as Customer).name,
      fechaEvento: (customerToSave as Customer).partyDate,
    }).catch(err =>
      logger.warn('[WhatsApp] Automation trigger failed for cliente_nuevo:', err.message)
    );
  }

  return { success: true, id: customerId, customer: customerToSave as Customer };
}


export async function deleteCustomer(id: string): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermisoParaTocarClientes();
  if (!auth.ok) return { success: false, error: auth.error };
  const customers = await getCustomers();
  const customerToDelete = customers.find(c => c.id === id);

  // 1. Primero la ficha: eliminar el registro del cliente
  if (!SIN_BASE()) {
    const borrado = await deleteDataItem(CUSTOMERS_FILE, CUSTOMERS_COLLECTION, id);
    if (!borrado) return { success: false, error: `Cliente con ID ${id} no encontrado para eliminar.` };
  } else {
    const res = await customersMutex.runExclusive(async () => {
      let list = await readData<Customer[]>(CUSTOMERS_FILE, []);
      const initialLength = list.length;
      list = list.filter(c => c.id !== id);
      if (list.length === initialLength) {
        return { success: false, error: `Cliente con ID ${id} no encontrado para eliminar.` };
      }
      await writeData(CUSTOMERS_FILE, list);
      return { success: true };
    });
    if (!res.success) return res;
  }

  // 2. Los archivos después: sólo tras confirmar la eliminación de la ficha
  if (customerToDelete?.contractFileName) {
    try {
      await deleteFromStorage(customerToDelete.contractFileName);
    } catch (fileError: any) {
      console.warn(`Error deleting contract file ${customerToDelete.contractFileName}:`, fileError.message);
    }
  }
  if (customerToDelete?.budgetFileName) {
    try {
      await deleteFromStorage(customerToDelete.budgetFileName);
    } catch (fileError: any) {
      console.warn(`Error deleting budget file ${customerToDelete.budgetFileName}:`, fileError.message);
    }
  }
  if (customerToDelete?.salonContractFileName) {
    try {
      await deleteFromStorage(customerToDelete.salonContractFileName);
    } catch (fileError: any) {
      console.warn(`Error deleting salon contract file ${customerToDelete.salonContractFileName}:`, fileError.message);
    }
  }

  return { success: true };
}

export async function getContractFilePath(filename: string): Promise<string | null> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  // filename may now be a Firebase Storage URL — return it directly
  if (filename.startsWith('https://')) return filename;
  return null;
}

export async function getBudgetFilePath(filename: string): Promise<string | null> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  // filename may now be a Firebase Storage URL — return it directly
  if (filename.startsWith('https://')) return filename;
  return null;
}

export async function getSalonContractFilePath(filename: string): Promise<string | null> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  // filename may now be a Firebase Storage URL — return it directly
  if (filename.startsWith('https://')) return filename;
  return null;
}

export async function syncCustomerFromFiestaConfig(
  customerId: string,
  config: Partial<import('@/types/fiesta').ConfigEventoDataStorage>
): Promise<{ success: boolean; error?: string }> {
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error };
  const customerToUpdate = await getCustomerById(customerId);
  if (!customerToUpdate) {
    return { success: false, error: `Customer with ID ${customerId} not found for sync.` };
  }

  let updated = false;

  const diaEvento = config.fechaEvento
    ? (diaCalendario(config.fechaEvento) || hoyEnUruguay(parseUruguayDate(config.fechaEvento)))
    : undefined;
  const newPartyDateISO = diaEvento ? `${diaEvento}T15:00:00.000Z` : undefined;
  if (newPartyDateISO && customerToUpdate.partyDate !== newPartyDateISO) {
      customerToUpdate.partyDate = newPartyDateISO;
      updated = true;
  }

  let partyTimeStr = '';
  if (config.horaInicio) partyTimeStr += config.horaInicio;
  if (config.horaFin) partyTimeStr += ` - ${config.horaFin}`;
  if (partyTimeStr && customerToUpdate.partyTime !== partyTimeStr) {
      customerToUpdate.partyTime = partyTimeStr;
      updated = true;
  }

  if(config.tipoCelebracion && customerToUpdate.partyType !== config.tipoCelebracion) {
    customerToUpdate.partyType = config.tipoCelebracion;
    updated = true;
  }

  const newGuestCount = config.invitadosEstimados !== undefined ? Number(config.invitadosEstimados) : undefined;
  if(newGuestCount !== undefined && customerToUpdate.guestCount !== newGuestCount) {
    customerToUpdate.guestCount = newGuestCount;
    updated = true;
  }

  if(config.nombreLugar && customerToUpdate.venueName !== config.nombreLugar) {
    customerToUpdate.venueName = config.nombreLugar;
    updated = true;
  }

  if (updated) {
    const saveResult = await saveCustomer(customerToUpdate);
    if (!saveResult.success) {
      return { success: false, error: saveResult.error || "Failed to save synced customer data." };
    }
  }

  return { success: true };
}

/**
 * Deletes ALL customers permanently from Firestore.
 * This is a destructive admin-only operation and requires explicit confirmation in the UI.
 */
export async function resetAllCustomers(): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
  // El auditor prueba todo menos los borrados masivos (17/11/2026).
  await (await import('@/lib/auth/solo-lectura')).exigirQueNoBorreTodo();
  try {
    // Borra la cartera entera de clientes: mismo criterio que resetAllInvoices
    // y resetAllPresupuestos, que ya exigian admin.
    const { requireAdminSession } = await import('@/lib/auth/require-session');
    const guard = await requireAdminSession();
    if (!guard.ok) return { success: false, error: guard.error };
    const all = await getCustomers();
    const deletedCount = all.length;

    const { dbAdmin } = await import('@/lib/firebase/server');
    if (dbAdmin) {
      const snapshot = await dbAdmin.collection('clientes').get();
      const batchSize = 450;
      const docs = snapshot.docs;
      for (let i = 0; i < docs.length; i += batchSize) {
        const batch = dbAdmin.batch();
        docs.slice(i, i + batchSize).forEach((doc: { ref: any }) => batch.delete(doc.ref));
        await batch.commit();
      }
    }

    logger.info('[Clientes] Todos los clientes eliminados por admin.', { deletedCount });
    return { success: true, deletedCount };
  } catch (error: any) {
    logger.error('[Clientes] Error al reiniciar clientes:', error);
    return { success: false, error: error.message || 'Error al reiniciar los clientes.' };
  }
}

export async function addDocumentReferenceToCustomer(
  customerId: string,
  documentType: 'contract' | 'budget' | 'salonContract',
  filename: string,
): Promise<{ success: boolean; error?: string }> {
  const auth = await requirePermisoParaTocarClientes();
  if (!auth.ok) return { success: false, error: auth.error };

  if (!SIN_BASE()) {
    const actualizado = await mutateDataItem<Customer>(CUSTOMERS_FILE, CUSTOMERS_COLLECTION, customerId, (actual) => {
      const next = { ...actual };
      if (documentType === 'contract') next.contractFileName = filename;
      else if (documentType === 'budget') next.budgetFileName = filename;
      else if (documentType === 'salonContract') next.salonContractFileName = filename;
      return next;
    });
    if (!actualizado) return { success: false, error: `Cliente con ID ${customerId} no encontrado.` };
    return { success: true };
  }

  return customersMutex.runExclusive(async () => {
    const customers = await readData<Customer[]>(CUSTOMERS_FILE, []);
    const customerIndex = customers.findIndex(c => c.id === customerId);
    if (customerIndex === -1) {
      return { success: false, error: `Cliente con ID ${customerId} no encontrado.` };
    }

    if (documentType === 'contract') {
      customers[customerIndex].contractFileName = filename;
    } else if (documentType === 'budget') {
      customers[customerIndex].budgetFileName = filename;
    } else if (documentType === 'salonContract') {
      customers[customerIndex].salonContractFileName = filename;
    }

    await writeData(CUSTOMERS_FILE, customers);
    return { success: true };
  });
}
