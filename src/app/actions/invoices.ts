'use server';

import { createHash } from 'crypto';
import type { Invoice, InvoiceItem, Payment } from '@/types/invoice';
import type { Presupuesto } from '@/types/presupuesto';
import { readData, writeData, mutateDataItem } from '@/lib/data-service';
import { forceDeleteDocFromFirestore } from '@/lib/firebase-sync';
import { AsyncMutex } from '@/lib/mutex';
import { addPagoToPresupuesto, markPresupuestoAsFacturado, getPresupuestos } from './presupuestos';
import { addInvoiceId, removeInvoiceId } from './fiesta/fiesta.actions';
import * as logger from '@/lib/logger';
import { uploadToStorage } from '@/lib/firebase/storage';
import { verifySession } from '@/lib/auth/session-token';
import { findMatchingClientPayment, parseCleanMoney } from '@/lib/budget/financial-guardrails';
import { findExistingDepositReceipt, isDepositReceiptInvoice } from '@/lib/commercial-flow/ledger-service';
import { calcularAvisosPendientes } from '@/lib/cobros/escaneo-recordatorios';
import { triggerWhatsAppAutomation } from '@/lib/whatsapp-automation-engine';
import { getScheduledMessages } from '@/app/actions/scheduled-messages';
import { invoiceMoneyTolerance, roundInvoiceMoney } from '@/lib/invoice-money';
import { requirePermiso } from '@/lib/auth/require-session';
import { hoyEnUruguay } from '@/lib/utils';
import { leerFacturasSinGuardia } from '@/lib/invoices/leer-facturas';
import { esLecturaFallida } from '@/lib/marca-de-lectura';
import { cobrosDeFacturaSinPasarAlPresupuesto, referenciaDelCobro } from '@/lib/commercial-flow/cobros-sin-pasar-al-presupuesto';
import { PERMISOS, puede } from '@/lib/auth/perfiles';
import { WHATSAPP_AUTOMATION_INTERNAL_TOKEN } from '@/lib/whatsapp/internal-token';
import {
  buildDepositPaymentBreakdown,
  mapDepositMethodToBudgetMethod,
  mapDepositMethodToInvoiceMethod,
} from '@/lib/payments/deposit-payment';

const INVOICES_FILE = 'invoices.json';

type NewInvoiceInput = Omit<Invoice, 'id' | 'items' | 'payments'> & {
  items: Omit<InvoiceItem, 'id'>[];
  payments?: Payment[];
};

function normalizeQuantity(value: unknown): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.round(parsed * 1000) / 1000);
}

function normalizeTaxRate(value: unknown): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

function getInvoicePaidAmount(invoice: Pick<Invoice, 'payments' | 'currency'>): number {
  return (invoice.payments || []).reduce((sum, payment) => sum + roundInvoiceMoney(payment.amount, invoice.currency), 0);
}

function getInvoiceBalance(invoice: Pick<Invoice, 'totalAmount' | 'payments' | 'currency'>): number {
  return Math.max(0, saldoReal(invoice));
}

/**
 * El saldo sin recortar a cero: negativo si ya se cobró de más dentro de la tolerancia. El tope
 * de un pago nuevo se mide con éste. Con el recortado, la tolerancia se volvía a regalar en cada
 * pago y una factura de 1000 terminaba cobrada 1003 (Codex, 2/10/2026, COB-04).
 */
function saldoReal(invoice: Pick<Invoice, 'totalAmount' | 'payments' | 'currency'>): number {
  return roundInvoiceMoney(invoice.totalAmount, invoice.currency) - getInvoicePaidAmount(invoice);
}

/**
 * El monto escrito en el formulario, en la moneda de la factura. Fuera de pesos uruguayos lleva
 * centavos: `parseCleanMoney` redondea a entero y USD 12,50 se guardaba como 13 (COB-05).
 */
function montoDelFormulario(texto: string, currency: string): number {
  if (String(currency || 'UYU').toUpperCase() === 'UYU') return roundInvoiceMoney(parseCleanMoney(texto), currency);
  const limpio = String(texto ?? '').replace(/[^0-9,.-]/g, '');
  const normal = limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio;
  return roundInvoiceMoney(Number(normal), currency);
}

function hasSameInvoiceItems(
  current: InvoiceItem[],
  incoming: Array<InvoiceItem | Omit<InvoiceItem, 'id'>>,
  currency: string,
): boolean {
  return current.length === incoming.length && current.every((item, index) => {
    const candidate = incoming[index];
    return item.description.trim() === candidate.description.trim()
      && normalizeQuantity(item.quantity) === normalizeQuantity(candidate.quantity)
      && roundInvoiceMoney(item.unitPrice, currency) === roundInvoiceMoney(candidate.unitPrice, currency);
  });
}

function hasSamePayment(current: Payment, incoming: Payment, currency: string): boolean {
  return current.id === incoming.id
    && current.paymentDate === incoming.paymentDate
    && roundInvoiceMoney(current.amount, currency) === roundInvoiceMoney(incoming.amount, currency)
    && (current.method ?? '') === (incoming.method ?? '')
    && (current.notes ?? '') === (incoming.notes ?? '')
    && (current.transactionProofUrl ?? '') === (incoming.transactionProofUrl ?? '')
    && Number(current.baseAmount ?? 0) === Number(incoming.baseAmount ?? 0)
    && Number(current.surchargeAmount ?? 0) === Number(incoming.surchargeAmount ?? 0)
    && Number(current.installments ?? 0) === Number(incoming.installments ?? 0);
}

/**
 * LA PUERTA DE LAS FACTURAS PIDE EL PERMISO DE CONTABILIDAD, NO SOLO SESION.
 *
 * Hasta el 8 de septiembre de 2026 alcanzaba con tener sesion abierta. Eso quiere
 * decir que **un operador de estacion o alguien del personal podia leer todas las
 * facturas de la empresa** llamando a la accion directo, aunque en su pantalla no
 * hubiera ningun boton para hacerlo. Esconder el boton no es un control.
 *
 * Los calculos internos que ya tienen su propia guardia -el tablero, los reportes,
 * el flujo de caja- leen por `leerFacturasSinGuardia`, que no es una accion y no se
 * puede llamar desde el navegador.
 */
export async function getInvoices(): Promise<Invoice[]> {
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) throw new Error(permiso.error);
  return leerFacturasSinGuardia();
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) throw new Error(permiso.error);
  const invoices = await leerFacturasSinGuardia();
  return invoices.find(inv => inv.id === id) || null;
}

export async function getInvoicesByPresupuestoId(presupuestoId: string): Promise<Invoice[]> {
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) throw new Error(permiso.error);
  const invoices = await leerFacturasSinGuardia();

  const exactMatches = invoices.filter((inv) => inv.sourcePresupuestoId === presupuestoId);
  if (exactMatches.length > 0) {
    return exactMatches;
  }

  if (presupuestoId.startsWith('pres_hist_')) {
    const suffix = presupuestoId.slice(-5);
    const legacyMatches = invoices.filter((inv) => {
      if (inv.sourcePresupuestoId && inv.sourcePresupuestoId !== presupuestoId) {
        return false;
      }
      if (inv.sourcePresupuestoId) {
        return false;
      }
      return (
        inv.invoiceNumber === ('HIST-' + suffix) ||
        (typeof inv.invoiceNumber === 'string' && inv.invoiceNumber.endsWith(suffix))
      );
    });
    const expectedCustomerId = `cust_${presupuestoId.slice('pres_'.length)}`;
    const sameCustomer = legacyMatches.filter(inv => inv.customer?.id === expectedCustomerId);
    if (sameCustomer.length === 1) return sameCustomer;
    if (sameCustomer.length > 1 || legacyMatches.some(inv => !inv.customer?.id)) {
      throw new Error('Hay una factura histórica sin vínculo verificable. Revisá su cliente y presupuesto antes de reintentar.');
    }
  }

  return [];
}

// Todas estas funciones hacen leer-modificar-escribir sobre el mismo archivo de
// facturas. Sin turno, dos guardados simultaneos se pisan y se pierde una
// factura entera. `presupuestos.ts` ya usaba este mismo mecanismo; facturas no.
// OJO: `registerBookingDeposit` NO se envuelve, porque llama a `saveInvoice`
// aca adentro y el turno no es reentrante: se colgaria la app al cobrar una sena.
const invoicesMutex = new AsyncMutex();

export async function saveInvoice(
  ...args: Parameters<typeof saveInvoiceInner>
): ReturnType<typeof saveInvoiceInner> {
  return invoicesMutex.runExclusive(() => saveInvoiceInner(...args));
}

export async function deleteInvoice(
  ...args: Parameters<typeof deleteInvoiceInner>
): ReturnType<typeof deleteInvoiceInner> {
  return invoicesMutex.runExclusive(() => deleteInvoiceInner(...args));
}

export async function resetAllInvoices(): ReturnType<typeof resetAllInvoicesInner> {
  return invoicesMutex.runExclusive(() => resetAllInvoicesInner());
}

export async function addPaymentToInvoice(
  ...args: Parameters<typeof addPaymentToInvoiceInner>
): ReturnType<typeof addPaymentToInvoiceInner> {
  return invoicesMutex.runExclusive(() => addPaymentToInvoiceInner(...args));
}

async function saveInvoiceInner(
  invoiceDataInput: NewInvoiceInput | Invoice,
  sourcePresupuestoId?: string,
  /** Identidad del intento (pregunta 58): el mismo UUID en cada reintento de "Crear factura". */
  operationId?: string
): Promise<{ success: boolean; id?: string; invoice?: Invoice; error?: string; aviso?: string }> {
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) return { success: false, error: permiso.error };
  if (operationId !== undefined && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(operationId)) {
    return { success: false, error: 'La identidad de la operación no es válida.' };
  }
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error };
  if (!invoiceDataInput.items || invoiceDataInput.items.some(item => normalizeQuantity(item.quantity) <= 0)) {
    return { success: false, error: 'La cantidad de cada ítem debe ser un número positivo.' };
  }
  if (invoiceDataInput.items.some(item => !item.description || item.description.trim() === '')) {
    return { success: false, error: 'Todos los ítems de la factura deben tener una descripción.' };
  }

  try {
    let invoices = await leerFacturasSinGuardia();
    let finalInvoiceData: Invoice;
    let invoiceId: string;

    // Reintento de una creación cuya respuesta se perdió: la factura ya está, se devuelve esa
    // (sin numerar de nuevo ni chocar con su propio número).
    const idDelIntento = operationId && !('id' in invoiceDataInput && invoiceDataInput.id)
      ? `inv_op_${createHash('sha256').update(operationId).digest('hex').slice(0, 32)}`
      : undefined;
    if (idDelIntento) {
      const yaCreada = invoices.find(inv => inv.id === idDelIntento);
      if (yaCreada) return { success: true, id: yaCreada.id, invoice: yaCreada };
    }

    // Dos facturas con el mismo numero rompen la busqueda y los reportes.
    // Los recibos de sena quedan afuera a proposito: comparten el numero por
    // evento cuando el cliente paga la sena en varias veces, y la duplicacion
    // real ya la corta findExistingDepositReceipt.
    const numeroPedido = invoiceDataInput.invoiceNumber?.trim();
    const idPropio = 'id' in invoiceDataInput ? invoiceDataInput.id : undefined;
    const esRecibaDeSena = numeroPedido
      ? isDepositReceiptInvoice({ documentKind: invoiceDataInput.documentKind, invoiceNumber: numeroPedido })
      : false;
    if (numeroPedido && !esRecibaDeSena
        && invoices.some(inv => inv.invoiceNumber?.trim() === numeroPedido && inv.id !== idPropio)) {
      return { success: false, error: `Ya existe otra factura con el número ${numeroPedido}.` };
    }

    if ('id' in invoiceDataInput && invoiceDataInput.id) {
      invoiceId = invoiceDataInput.id;
      const index = invoices.findIndex(inv => inv.id === invoiceId);
      if (index === -1) {
        return { success: false, error: `Factura con ID ${invoiceId} no encontrada.` };
      }
      const { id, ...dataToUpdate } = invoiceDataInput;
      const facturaActual = invoices[index];
      const tienePagos = (facturaActual.payments ?? []).length > 0;

      // Una factura ya cobrada es un comprobante: no se le cambia el numero, la
      // moneda ni se la vuelve a poner en borrador. El cliente ya estaba
      // protegido asi en la pantalla; faltaba el resto, y faltaba en el servidor.
      if (tienePagos) {
        if (dataToUpdate.invoiceNumber && dataToUpdate.invoiceNumber !== facturaActual.invoiceNumber) {
          return { success: false, error: 'No se puede cambiar el número de una factura con pagos registrados.' };
        }
        if (dataToUpdate.currency && dataToUpdate.currency !== facturaActual.currency) {
          return { success: false, error: 'No se puede cambiar la moneda de una factura con pagos registrados.' };
        }
        if (dataToUpdate.customer?.id !== facturaActual.customer?.id) {
          return { success: false, error: 'No se puede cambiar el cliente de una factura con pagos registrados.' };
        }
        if (dataToUpdate.issueDate !== facturaActual.issueDate) {
          return { success: false, error: 'No se puede cambiar la fecha de emisión de una factura con pagos registrados.' };
        }
        if (!hasSameInvoiceItems(facturaActual.items, dataToUpdate.items, facturaActual.currency)) {
          return { success: false, error: 'No se pueden cambiar los ítems de una factura con pagos registrados.' };
        }
        if (normalizeTaxRate(dataToUpdate.taxRate) !== normalizeTaxRate(facturaActual.taxRate)) {
          return { success: false, error: 'No se pueden cambiar los impuestos de una factura con pagos registrados.' };
        }

        const currentPayments = facturaActual.payments ?? [];
        const incomingPayments = dataToUpdate.payments;
        if (incomingPayments) {
          const preservesExistingPayments = incomingPayments.length >= currentPayments.length
            && currentPayments.every((payment, paymentIndex) => (
              hasSamePayment(payment, incomingPayments[paymentIndex], facturaActual.currency)
            ));
          if (!preservesExistingPayments) {
            return { success: false, error: 'Los pagos ya registrados no se pueden borrar ni modificar.' };
          }

          const appendedPayments = incomingPayments.slice(currentPayments.length);
          const paymentIds = new Set(currentPayments.map(payment => payment.id));
          for (const payment of appendedPayments) {
            if (
              !payment.id
              || paymentIds.has(payment.id)
              || roundInvoiceMoney(payment.amount, facturaActual.currency) <= 0
              || !payment.paymentDate
              || Number.isNaN(new Date(payment.paymentDate).getTime())
            ) {
              return { success: false, error: 'El pago nuevo no es válido o ya fue registrado.' };
            }
            paymentIds.add(payment.id);
          }
        }
      }
      // Una factura "Pagada" sin ningún cobro anotado (las que nacían así por el margen de redondeo) sí puede volver a
      // otro estado, y después borrarse: no hay plata que se pierda. Con cobros, sigue cerrada.
      if (facturaActual.status === 'Paid' && (facturaActual.payments ?? []).length > 0 && dataToUpdate.status && dataToUpdate.status !== 'Paid') {
        return { success: false, error: 'Una factura pagada no puede volver a otro estado. Registrá una nota de crédito o un ajuste.' };
      }

      const currency = dataToUpdate.currency || invoices[index].currency || 'UYU';

      const updatedItems = (dataToUpdate.items || invoices[index].items).map((item, idx) => {
        const quantity = normalizeQuantity(item.quantity);
        const unitPrice = roundInvoiceMoney(item.unitPrice, currency);
        const total = roundInvoiceMoney(quantity * unitPrice, currency);
        return {
          ...item,
          quantity,
          unitPrice,
          total,
          id: (item as InvoiceItem).id || `item_${invoiceId}_${idx + 1}_${Date.now()}_update`,
        };
      });

      const subtotal = updatedItems.reduce((sum, item) => sum + roundInvoiceMoney(item.total, currency), 0);
      const taxRate = normalizeTaxRate(dataToUpdate.taxRate ?? invoices[index].taxRate ?? 0);
      const taxAmount = roundInvoiceMoney((subtotal * taxRate) / 100, currency);
      const totalAmount = roundInvoiceMoney(subtotal + taxAmount, currency);
      const payments = (dataToUpdate.payments || invoices[index].payments || []).map(payment => ({
        ...payment,
        amount: roundInvoiceMoney(payment.amount, currency),
      }));
      const totalPaid = getInvoicePaidAmount({ payments, currency });
      if (totalPaid > totalAmount + invoiceMoneyTolerance(currency)) {
        return { success: false, error: 'Los pagos registrados superan el total de la factura.' };
      }
      if (dataToUpdate.status === 'Paid' && (totalPaid <= 0 || totalAmount - totalPaid > invoiceMoneyTolerance(currency))) {
        return { success: false, error: 'No se puede marcar como pagada una factura con saldo pendiente.' };
      }

      invoices[index] = {
        ...invoices[index],
        ...dataToUpdate,
        items: updatedItems as InvoiceItem[],
        payments,
        currency,
        subtotal,
        taxRate,
        taxAmount,
        totalAmount,
      };
      finalInvoiceData = invoices[index];
    } else {
      invoiceId = idDelIntento ?? `inv_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const currency = invoiceDataInput.currency || 'UYU';
      const itemsWithIds: InvoiceItem[] = invoiceDataInput.items.map((item, index) => {
        const quantity = normalizeQuantity(item.quantity);
        const unitPrice = roundInvoiceMoney(item.unitPrice, currency);
        const total = roundInvoiceMoney(quantity * unitPrice, currency);
        return {
          ...item,
          quantity,
          unitPrice,
          total,
          id: `item_${invoiceId}_${index + 1}_${Date.now()}_create`,
        };
      });
      const subtotal = itemsWithIds.reduce((sum, item) => sum + roundInvoiceMoney(item.total, currency), 0);
      const taxRate = normalizeTaxRate(invoiceDataInput.taxRate ?? 0);
      const taxAmount = roundInvoiceMoney((subtotal * taxRate) / 100, currency);
      const totalAmount = roundInvoiceMoney(subtotal + taxAmount, currency);
      const inputPayments = ('payments' in invoiceDataInput ? invoiceDataInput.payments : []) || [];
      const payments = inputPayments.map((payment) => ({
        ...payment,
        amount: roundInvoiceMoney(payment.amount, currency),
      }));
      const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
      if (totalPaid > totalAmount + invoiceMoneyTolerance(currency)) {
        return { success: false, error: 'Los pagos registrados superan el total de la factura.' };
      }
      finalInvoiceData = {
        ...(invoiceDataInput as Omit<Invoice, 'id' | 'items' | 'payments'> & { items: Omit<InvoiceItem, 'id'>[] }),
        id: invoiceId,
        items: itemsWithIds,
        subtotal,
        taxRate,
        taxAmount,
        totalAmount,
        currency,
        payments,
        // Sin ningún cobro no hay factura pagada: con el margen de redondeo, una factura de $1 nacía "Pagada" con $0
        // cobrado y quedaba atrapada (auditor, pruebas funcionales 17/11/2026).
        status: totalAmount > 0 && totalPaid > 0 && totalPaid >= totalAmount - invoiceMoneyTolerance(currency)
          ? 'Paid'
          : invoiceDataInput.status,
        sourcePresupuestoId: invoiceDataInput.sourcePresupuestoId || sourcePresupuestoId,
      };
      invoices.push(finalInvoiceData);
    }
    await writeData(INVOICES_FILE, invoices, (a,b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime());

    let aviso: string | undefined;
    if (sourcePresupuestoId && !('id' in invoiceDataInput)) {
      /**
       * LA FACTURA YA SE GUARDO: ACA NO SE CONTESTA QUE NO.
       *
       * Si se devolviera error, el usuario volveria a crear la factura y quedarian
       * dos por el mismo trabajo, que es peor. Pero tampoco se calla: el presupuesto
       * quedaria sin marcar como facturado y se puede facturar de nuevo sin querer.
       */
      const marcado = await markPresupuestoAsFacturado(sourcePresupuestoId, finalInvoiceData.id);
      if (!marcado?.success) {
        aviso = 'La factura se guardo, pero el presupuesto no quedo marcado como facturado. Revisalo antes de volver a facturarlo.';
        logger.error('No se pudo marcar el presupuesto como facturado', { presupuestoId: sourcePresupuestoId, invoiceId: finalInvoiceData.id });
      }
    }

    return { success: true, id: invoiceId, invoice: finalInvoiceData, aviso };
  } catch (error: any) {
    console.error('Error guardando factura:', error);
    return { success: false, error: error.message || 'Error al guardar la factura.' };
  }
}

export async function registerBookingDeposit(data: {
  fiestaId: string;
  amount: number;
  method: string;
  date: string;
  installments?: number;
  skipBudgetPayment?: boolean;
  skipFiestaSave?: boolean;
}): Promise<{ success: boolean; invoiceId?: string; error?: string; avisoAMedias?: string }> {
  try {
    // La seña es plata: contabilidad, no cualquier sesión (auditoría con las 35 preguntas).
    const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
    if (!permiso.ok) return { success: false, error: permiso.error };
    const baseAmount = parseCleanMoney(data.amount);
    if (baseAmount <= 0) return { success: false, error: 'El monto de la seña debe ser mayor a cero.' };
    if (!data.date || Number.isNaN(new Date(data.date).getTime())) return { success: false, error: 'La fecha de la seña no es válida.' };
    const paymentBreakdown = buildDepositPaymentBreakdown(
      baseAmount,
      data.method,
      data.installments,
    );
    const chargedAmount = paymentBreakdown.chargedAmount;

    const fiesta = await readData<any>(`fiestas/${data.fiestaId}.json`, null);
    if (!fiesta) throw new Error('Fiesta no encontrada.');

    // El día que eligió quien anota la seña, en hora de Uruguay (no siempre hoy).
    const paymentDay = hoyEnUruguay(new Date(data.date));
    const paymentReference = [
      'Seña registrada',
      data.fiestaId,
      paymentDay,
      baseAmount,
      chargedAmount,
      paymentBreakdown.installments ?? 0,
    ].join(':');
    let linkedBudget: Presupuesto | null = null;

    if (fiesta.presupuestoId) {
      const { getPresupuestoById } = await import('./presupuestos');
      linkedBudget = await getPresupuestoById(fiesta.presupuestoId);
    }

    const existingReceipt = findExistingDepositReceipt(await leerFacturasSinGuardia(), {
      fiestaId: data.fiestaId,
      invoiceIds: fiesta.invoiceIds,
      amount: chargedAmount,
      date: data.date,
    });

    if (existingReceipt) {
      if (linkedBudget && !data.skipBudgetPayment) {
        const paymentAlreadyRegistered = Boolean(findMatchingClientPayment(
          linkedBudget.pagosCliente,
          baseAmount,
          data.date,
        ));
        if (!paymentAlreadyRegistered) {
          const paymentResult = await addPagoToPresupuesto(fiesta.presupuestoId, {
            fecha: data.date,
            monto: baseAmount,
            metodoPago: paymentBreakdown.budgetMethod,
            referencia: paymentReference,
            estadoPago: 'confirmado',
            montoCobrado: chargedAmount,
            recargoFinanciero: paymentBreakdown.surchargeAmount,
            cuotasFinanciacion: paymentBreakdown.installments,
          });
          if (!paymentResult.success) return { success: false, error: paymentResult.error };
        }
      }
      if (!data.skipFiestaSave && !(fiesta.invoiceIds || []).includes(existingReceipt.id)) {
        // Si esto falla, el recibo existe pero el evento no lo lista: el equipo no
        // encuentra el comprobante de la sena cobrada.
        const enganchado = await addInvoiceId(data.fiestaId, existingReceipt.id, { esReciboDeSena: true });
        if (!enganchado?.success) {
          logger.error('El recibo de sena no quedo enganchado al evento', { fiestaId: data.fiestaId, invoiceId: existingReceipt.id });
          return {
            success: true,
            invoiceId: existingReceipt.id,
            avisoAMedias: 'La sena quedo registrada, pero el recibo NO quedo enganchado al evento. Buscalo en Facturas y engancharlo a mano, o volve a intentar.',
          };
        }
      }
      return { success: true, invoiceId: existingReceipt.id };
    }

    if (linkedBudget && !data.skipBudgetPayment) {
      const { validatePaymentAgainstBudget } = await import('@/lib/budget/financial-guardrails');
      if (linkedBudget) {
        const validation = validatePaymentAgainstBudget(linkedBudget, baseAmount, { includePendingForLimit: true });
        if (!validation.ok) return { success: false, error: validation.error };
      }
    }

    const invoiceItems: Omit<InvoiceItem, 'id'>[] = [{
      description: `Seña para reserva de evento: ${fiesta.configuracion.nombreEvento}`,
      quantity: 1,
      unitPrice: baseAmount,
      total: baseAmount,
    }];
    if (paymentBreakdown.surchargeAmount > 0) {
      invoiceItems.push({
        description: `Recargo de financiación Mercado Pago (${paymentBreakdown.installments} cuotas)`,
        quantity: 1,
        unitPrice: paymentBreakdown.surchargeAmount,
        total: paymentBreakdown.surchargeAmount,
      });
    }

    const newInvoice: NewInvoiceInput = {
      invoiceNumber: `SEÑA-${data.fiestaId.slice(-5)}`,
      customer: { id: fiesta.configuracion.clienteId, name: fiesta.configuracion.clienteNombre || fiesta.configuracion.nombreEvento?.split(' de ')[1] || 'Cliente' },
      issueDate: data.date,
      dueDate: data.date,
      items: invoiceItems,
      subtotal: chargedAmount,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: chargedAmount,
      status: 'Paid',
      currency: 'UYU',
      vendorName: 'AK Producciones',
      documentKind: 'deposit_receipt',
      sourceFiestaId: data.fiestaId,
      sourcePresupuestoId: fiesta.presupuestoId,
      payments: [{
        id: `pay_dep_${Date.now()}`,
        paymentDate: data.date,
        amount: chargedAmount,
        method: paymentBreakdown.invoiceMethod,
        notes: paymentBreakdown.installmentOption
          ? `Seña inicial. ${paymentBreakdown.installmentOption.label}.`
          : 'Seña inicial de contratación',
        baseAmount,
        surchargeAmount: paymentBreakdown.surchargeAmount,
        installments: paymentBreakdown.installments,
      }],
    };

    const invoiceResult = await saveInvoice(newInvoice);
    if (!invoiceResult.success || !invoiceResult.id) throw new Error(invoiceResult.error || 'Error al crear recibo de seña.');

    if (fiesta.presupuestoId && !data.skipBudgetPayment) {
      // Si el paso al presupuesto TIRA (pregunta 32), el recibo ya quedó: no se sabe si el pago
      // llegó. Se dice la verdad y se deja reintentar: el reintento reconoce el recibo
      // (`findExistingDepositReceipt`) y el pago (`findMatchingClientPayment`), no duplica.
      let paymentResult: { success: boolean; error?: string };
      try {
        paymentResult = await addPagoToPresupuesto(fiesta.presupuestoId, {
        fecha: data.date,
        monto: baseAmount,
        metodoPago: paymentBreakdown.budgetMethod,
        referencia: paymentReference,
        estadoPago: 'confirmado',
        montoCobrado: chargedAmount,
        recargoFinanciero: paymentBreakdown.surchargeAmount,
        cuotasFinanciacion: paymentBreakdown.installments,
      });
      } catch (error) {
        logger.error('[Seña] Falló el paso de la seña al presupuesto:', error);
        return {
          success: false,
          invoiceId: invoiceResult.id,
          error: 'El recibo de la seña quedó creado, pero no se pudo confirmar que el pago llegó al presupuesto. Volvé a tocar "Registrar": no se duplica.',
        };
      }
      if (!paymentResult.success) {
        // Deshacer el recibo recien creado tambien es leer-modificar-escribir:
        // va con turno, o pisa lo que otro guardo entremedio.
        await invoicesMutex.runExclusive(async () => {
          const invoicesWithoutDeposit = (await leerFacturasSinGuardia()).filter((invoice) => invoice.id !== invoiceResult.id);
          await writeData(INVOICES_FILE, invoicesWithoutDeposit);
          // La lista entera ya no borra facturas por omision: se borra explicito.
          if (invoiceResult.id && process.env.AK_USE_LOCAL_JSON_ONLY !== 'true') await forceDeleteDocFromFirestore('facturas', invoiceResult.id);
        });
        throw new Error(paymentResult.error || 'No se pudo registrar la sena en el presupuesto.');
      }
    }

    if (!data.skipFiestaSave) {
      const enganchadoNuevo = await addInvoiceId(data.fiestaId, invoiceResult.id, { esReciboDeSena: true });
      if (!enganchadoNuevo?.success) {
        // LA PLATA ENTRO PERO EL COMPROBANTE NO APARECE EN EL EVENTO.
        // Antes esto solo se anotaba en el registro y la pantalla decia "Sena
        // Registrada" a secas: despues el equipo buscaba el recibo en la fiesta
        // y no estaba. Ahora se dice, para que alguien lo enganche a mano.
        logger.error('El recibo de sena no quedo enganchado al evento', { fiestaId: data.fiestaId, invoiceId: invoiceResult.id });
        return {
          success: true,
          invoiceId: invoiceResult.id,
          avisoAMedias: 'La sena quedo registrada, pero el recibo NO quedo enganchado al evento. Buscalo en Facturas y engancharlo a mano, o volve a intentar.',
        };
      }
    }
    return { success: true, invoiceId: invoiceResult.id };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

async function deleteInvoiceInner(id: string, linkedFiestaId?: string): Promise<{ success: boolean; error?: string }> {
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error };
  if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Solo administradores pueden eliminar facturas.' };

  if (process.env.AK_USE_LOCAL_JSON_ONLY !== 'true') {
    const { dbAdmin } = await import('@/lib/firebase/server');
    if (!dbAdmin) {
      return { success: false, error: 'La base de datos no está disponible para eliminar la factura de forma segura.' };
    }
    const ref = dbAdmin.collection('facturas').doc(id);
    let errorMsg: string | undefined;
    let facturaEliminada: Invoice | undefined;

    try {
      await dbAdmin.runTransaction(async (transaction: any) => {
        errorMsg = undefined;
        facturaEliminada = undefined;
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) {
          errorMsg = `Factura con ID ${id} no encontrada para eliminar.`;
          return;
        }
        const data = (typeof snapshot.data === 'function' ? snapshot.data() : snapshot.data) as Invoice;
        if ((data.payments ?? []).length > 0 || data.status === 'Paid') {
          errorMsg = 'Esta factura ya tiene un cobro. No se puede borrar.';
          return;
        }
        transaction.delete(ref);
        facturaEliminada = data;
      });
    } catch (txError: any) {
      console.error('Error en transacción de Firestore al eliminar factura:', txError);
      return {
        success: false,
        error: txError?.message || 'No se pudo eliminar la factura en la base de datos. Probá de nuevo en unos segundos.',
      };
    }

    if (errorMsg) {
      return { success: false, error: errorMsg };
    }

    if (!facturaEliminada) {
      return { success: false, error: `No se pudo confirmar la eliminación de la factura ${id}.` };
    }

    const originalInvoices = await leerFacturasSinGuardia();
    const invoices = originalInvoices.filter(inv => inv.id !== id);
    try {
      await writeData(INVOICES_FILE, invoices);
      if (linkedFiestaId) {
        const unlinkResult = await removeInvoiceId(linkedFiestaId, id);
        if (!unlinkResult.success) {
          await ref.set(facturaEliminada);
          await writeData(INVOICES_FILE, originalInvoices);
          return { success: false, error: 'No se pudo desvincular la factura del evento. La eliminación fue revertida.' };
        }
      }
      return { success: true };
    } catch (writeError: any) {
      console.error('Error actualizando invoices tras eliminar en Firestore:', writeError);
      return { success: false, error: writeError.message || 'Error al eliminar la factura.' };
    }
  }

  const originalInvoices = await leerFacturasSinGuardia();
  const aBorrar = originalInvoices.find(inv => inv.id === id);
  if (!aBorrar) {
    return { success: false, error: `Factura con ID ${id} no encontrada para eliminar.` };
  }
  if ((aBorrar.payments ?? []).length > 0 || aBorrar.status === 'Paid') {
    return { success: false, error: 'Esta factura ya tiene un cobro. No se puede borrar.' };
  }

  const invoices = originalInvoices.filter(inv => inv.id !== id);
  let deletionPersisted = false;
  try {
    await writeData(INVOICES_FILE, invoices);
    if (process.env.AK_USE_LOCAL_JSON_ONLY !== 'true') {
      await forceDeleteDocFromFirestore('facturas', id);
    }
    deletionPersisted = true;
    if (linkedFiestaId) {
      const unlinkResult = await removeInvoiceId(linkedFiestaId, id);
      if (!unlinkResult.success) {
        await writeData(INVOICES_FILE, originalInvoices);
        return { success: false, error: 'No se pudo desvincular la factura del evento. La eliminación fue revertida.' };
      }
    }
  } catch (writeError: any) {
    console.error('Error deleting invoice:', writeError);
    if (deletionPersisted) {
      try {
        await writeData(INVOICES_FILE, originalInvoices);
      } catch (rollbackError) {
        console.error('Error restoring invoice after unlink failure:', rollbackError);
        return { success: false, error: 'La factura quedó en un estado inconsistente. Recargá y no repitas la operación.' };
      }
    }
    return { success: false, error: writeError.message || 'Error al eliminar la factura.' };
  }
  return { success: true };
}

async function resetAllInvoicesInner(): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
  try {
    const auth = await verifySession();
    if (!auth.success) return { success: false, error: auth.error };
    if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Solo administradores pueden resetear facturas.' };
    // El auditor prueba todo menos los borrados masivos (17/11/2026).
    await (await import('@/lib/auth/solo-lectura')).exigirQueNoBorreTodo();
    const { dbAdmin } = await import('@/lib/firebase/server');
    let deletedCount = 0;
    if (dbAdmin) {
      const snapshot = await dbAdmin.collection('facturas').get();
      deletedCount = snapshot.size;
      const batchSize = 450;
      const docs = snapshot.docs;
      for (let i = 0; i < docs.length; i += batchSize) {
        const batch = dbAdmin.batch();
        docs.slice(i, i + batchSize).forEach((doc: { ref: any }) => batch.delete(doc.ref));
        await batch.commit();
      }
    }

    logger.info('[Facturas] Todas las facturas eliminadas por admin.', { deletedCount });
    return { success: true, deletedCount };
  } catch (error: any) {
    logger.error('[Facturas] Error al reiniciar facturas:', error);
    return { success: false, error: error.message || 'Error al reiniciar las facturas.' };
  }
}

/**
 * El estado de la factura al sacar UN pago que no llegó al presupuesto. Se cuenta sobre los pagos que
 * quedan AHORA, no se vuelve a la foto de antes: si en el medio otro cobro la dejó pagada, volver a la
 * foto la mostraba impaga estando cobrada (pregunta 90, barrido de Codex 218).
 */
function estadoAlSacarElPago(actual: Invoice, restantes: Payment[], estadoAntes: Invoice['status']): Invoice['status'] {
  const base = actual.status === 'Paid' ? (estadoAntes === 'Paid' ? 'Sent' : estadoAntes) : actual.status;
  return estadoTrasElPago({ ...actual, status: base }, restantes);
}

function estadoTrasElPago(invoice: Invoice, pagos: Payment[]): Invoice['status'] {
  const totalPaid = pagos.reduce((sum, p) => sum + roundInvoiceMoney(p.amount, invoice.currency), 0);
  if (totalPaid > 0 && totalPaid >= roundInvoiceMoney(invoice.totalAmount, invoice.currency) - invoiceMoneyTolerance(invoice.currency)) {
    return 'Paid';
  }
  if (totalPaid > 0 && invoice.status !== 'Overdue' && invoice.status !== 'Paid') {
    return invoice.status === 'Draft' ? 'Sent' : invoice.status;
  }
  return invoice.status;
}

/**
 * Pasa al presupuesto un cobro ya guardado en la factura.
 *
 * Si el presupuesto contesta que NO, se saca el pago de la factura (como antes). Si la llamada
 * TIRA un error (Codex, 2/10/2026, COB-01), no se sabe si llegó a guardarse del otro lado: el pago
 * queda en la factura marcado sin pasar, el parte de la mañana lo avisa, una persona lo pasa con
 * «Pasar ahora» (se reconoce por la referencia, no se duplica) y la pantalla dice "no lo ingreses de nuevo". Antes quedaba guardado, la pantalla
 * mostraba un error y el reintento creaba otro registro.
 */
/**
 * Lo que se le dice al equipo cuando el cobro quedó en la factura y no en el presupuesto.
 * No se concilia solo (Codex, COB09, 3/10/2026): lo pasa una persona desde Facturas, con el botón
 * que también ofrece el parte de la mañana.
 */
const PENDIENTE_DE_PASAR =
  'El pago quedó registrado en la factura pero todavía no figura en el presupuesto. No lo ingreses de nuevo: en Facturas tocá «Pasar ahora» (el parte de la mañana también lo avisa).';

/**
 * Una operación que ya está guardada (reintento, o dos servidores a la vez).
 *
 * - Si el importe pedido no es el que quedó guardado, NO se da por hecho (COB08): se dice cuál
 *   quedó y la pantalla abre una operación nueva recién después de mostrarlo.
 * - Si quedó sin pasar al presupuesto, se intenta pasar (se reconoce por la referencia, no se
 *   duplica) y se contesta lo que pasó de verdad, nunca un "listo" a ciegas (COB07).
 */
async function contestarOperacionYaGuardada(
  invoiceId: string,
  factura: Invoice,
  pago: Payment,
  montoPedido: number,
): Promise<{ success: boolean; invoice?: Invoice; error?: string; operacionYaRegistrada?: boolean }> {
  if (Math.abs(pago.amount - montoPedido) > invoiceMoneyTolerance(factura.currency)) {
    return {
      success: false,
      invoice: factura,
      operacionYaRegistrada: true,
      error: `Este cobro ya había quedado registrado por ${pago.amount.toLocaleString('es-UY')} ${factura.currency}, no por ${montoPedido.toLocaleString('es-UY')}. Revisá los pagos de la factura: si falta cobrar algo, cargalo como un pago nuevo.`,
    };
  }
  if (factura.sourcePresupuestoId && pago.pasadoAlPresupuesto === false) {
    return pasarCobroAlPresupuesto(invoiceId, factura, pago, factura, { yaGuardadoAntes: true });
  }
  return { success: true, invoice: factura };
}

async function pasarCobroAlPresupuesto(
  invoiceId: string,
  invoiceAntes: Invoice,
  pago: Payment,
  guardada: Invoice,
  opciones: { yaGuardadoAntes: boolean },
): Promise<{ success: boolean; invoice?: Invoice; error?: string }> {
  const pendiente = PENDIENTE_DE_PASAR;
  let resultado: { success: boolean; error?: string };
  try {
    resultado = await addPagoToPresupuesto(invoiceAntes.sourcePresupuestoId!, {
      fecha: pago.paymentDate,
      monto: pago.amount,
      metodoPago: mapDepositMethodToBudgetMethod(pago.method || 'Transferencia'),
      referencia: referenciaDelCobro(invoiceId, pago.id),
      estadoPago: 'confirmado',
    });
  } catch (error) {
    logger.error('[Facturas] Falló el paso del cobro al presupuesto:', error);
    return { success: false, invoice: guardada, error: pendiente };
  }

  if (resultado.success) {
    await marcarCobroPasadoAlPresupuesto(invoiceId, pago.id, pago).catch((error) => {
      // Si esto falla, el cobro sigue marcado como no pasado y el parte de la mañana lo
      // avisa; pasarlo de nuevo no lo duplica (se reconoce por la referencia).
      logger.warn('[Facturas] No se pudo marcar el cobro como pasado al presupuesto:', error);
    });
    return { success: true, invoice: guardada };
  }

  // Un reintento de un pago que ya estaba guardado no se saca: puede haber llegado al
  // presupuesto en la vuelta anterior. Lo pasa una persona con «Pasar ahora».
  if (opciones.yaGuardadoAntes) return { success: false, invoice: guardada, error: pendiente };

  try {
    // Se saca SOLO este pago de SU factura, releyendola en el momento. Guardar la
    // lista entera no alcanza: los pagos de la base se conservan (una lista vieja no
    // pisa cobros), asi que el pago quedaba puesto aunque aca se dijera que no.
    if (process.env.AK_USE_LOCAL_JSON_ONLY === 'true') {
      const facturas = await leerFacturasSinGuardia();
      const i = facturas.findIndex((f) => f.id === invoiceId);
      if (i >= 0 && !(facturas[i].payments || []).some((p) => p.id === pago.id && p.pasadoAlPresupuesto)) {
        const restantes = (facturas[i].payments || []).filter((p) => p.id !== pago.id);
        facturas[i] = { ...facturas[i], payments: restantes, status: estadoAlSacarElPago(facturas[i], restantes, invoiceAntes.status) };
        await writeData(INVOICES_FILE, facturas);
      }
    } else {
      await mutateDataItem<Invoice>(INVOICES_FILE, 'facturas', invoiceId, (actual) => {
        // Un reintento que ya lo pasó al presupuesto lo dejó marcado: ese cobro no se saca
        // (barrido de la pregunta 93, 23/10).
        if ((actual.payments || []).some((p) => p.id === pago.id && p.pasadoAlPresupuesto)) return actual;
        const restantes = (actual.payments || []).filter((p) => p.id !== pago.id);
        return { ...actual, payments: restantes, status: estadoAlSacarElPago(actual, restantes, invoiceAntes.status) };
      });
    }
  } catch (rollbackError) {
    logger.error('[Facturas] No se pudo revertir un pago sin sincronizar:', rollbackError);
    return { success: false, invoice: guardada, error: 'El pago quedó pendiente de conciliación. No lo ingreses nuevamente y revisa el presupuesto vinculado.' };
  }
  return { success: false, error: resultado.error || 'No se pudo sincronizar el pago con el presupuesto vinculado.' };
}

async function addPaymentToInvoiceInner(
  invoiceId: string,
  formData: FormData
): Promise<{ success: boolean; invoice?: Invoice; error?: string; operacionYaRegistrada?: boolean }> {
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) return { success: false, error: permiso.error };
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error };
  const paymentDate = formData.get('paymentDate') as string || new Date().toISOString();
  const amountStr = formData.get('amount') as string;
  const rawMethod = formData.get('method') as string || 'Transferencia';
  const method = mapDepositMethodToInvoiceMethod(rawMethod);
  const notes = formData.get('notes') as string | undefined;
  const transactionProofFile = formData.get('transactionProof') as File | null;

  let invoices = await leerFacturasSinGuardia();
  const invoiceIndex = invoices.findIndex(inv => inv.id === invoiceId);
  if (invoiceIndex === -1) return { success: false, error: 'Esa factura ya no existe.' };

  const invoice = invoices[invoiceIndex];
  const amount = montoDelFormulario(amountStr, invoice.currency);
  const balance = getInvoiceBalance(invoice);
  const operacionId = String(formData.get('operacionId') || '').trim() || undefined;

  // Reintento de la misma operación: el pago ya existe. No se crea otro; si quedó sin pasar al
  // presupuesto, se intenta pasarlo de nuevo (se reconoce por la referencia, no se duplica).
  const yaRegistrado = operacionId ? (invoice.payments || []).find((p) => p.operacionId === operacionId) : undefined;
  if (yaRegistrado) return contestarOperacionYaGuardada(invoiceId, invoice, yaRegistrado, amount);

  if (amount <= 0) return { success: false, error: 'El monto del pago debe ser mayor a cero.' };
  if (amount > saldoReal(invoice) + invoiceMoneyTolerance(invoice.currency)) return { success: false, error: `El pago supera el saldo pendiente. Saldo: ${balance.toLocaleString('es-UY')} ${invoice.currency}.` };
  if (!paymentDate || Number.isNaN(new Date(paymentDate).getTime())) return { success: false, error: 'La fecha del pago no es válida.' };

  const payments = invoice.payments || [];
  const paymentId = `pay_${invoiceId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let transactionProofUrl: string | undefined = undefined;

  if (transactionProofFile && transactionProofFile.size > 0) {
    try {
      const bytes = await transactionProofFile.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const uniqueFilename = `proof_${paymentId}_${transactionProofFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const storagePath = `payment-proofs/${uniqueFilename}`;
      transactionProofUrl = await uploadToStorage(buffer, storagePath, transactionProofFile.type || 'application/octet-stream', false);
    } catch (fileError: any) {
      console.error('Error saving payment proof file:', fileError);
      return { success: false, error: `Error al guardar el comprobante: ${fileError.message}` };
    }
  }

  const newPayment: Payment = {
    id: paymentId,
    paymentDate,
    amount,
    method,
    notes: notes?.trim() || undefined,
    transactionProofUrl,
    ...(operacionId ? { operacionId } : {}),
    ...(invoice.sourcePresupuestoId ? { pasadoAlPresupuesto: false } : {}),
  };

  const updatedPayments = [...payments, newPayment];
  const newStatus = estadoTrasElPago(invoice, updatedPayments);

  if (process.env.AK_USE_LOCAL_JSON_ONLY === 'true') {
    invoices[invoiceIndex] = { ...invoice, payments: updatedPayments, status: newStatus };
    await writeData(INVOICES_FILE, invoices);
  } else {
    // El saldo se vuelve a mirar ADENTRO de la transaccion, con la factura leida en ese
    // momento. El turno cuida un solo servidor: dos cobros en dos servidores pasaban el
    // control con el mismo saldo viejo y la factura quedaba cobrada de mas.
    let saldoAlGuardar: number | null = null;
    let yaEstaba: Payment | undefined;
    let facturaAlGuardar: Invoice | undefined;
    const guardada = await mutateDataItem<Invoice>(INVOICES_FILE, 'facturas', invoiceId, (actual) => {
      // Dos reintentos a la vez de la misma operación: el segundo encuentra el pago adentro del turno.
      yaEstaba = operacionId ? (actual.payments || []).find((p) => p.operacionId === operacionId) : undefined;
      facturaAlGuardar = actual;
      if (yaEstaba) return null;
      if (amount > saldoReal(actual) + invoiceMoneyTolerance(actual.currency)) {
        saldoAlGuardar = getInvoiceBalance(actual);
        return null;
      }
      saldoAlGuardar = null;
      return { ...actual, payments: [...(actual.payments || []), newPayment], status: estadoTrasElPago(actual, [...(actual.payments || []), newPayment]) };
    });
    if (!guardada) {
      // Lo guardó otro servidor con la misma operación (COB07): se contesta con la factura de la
      // base y el estado real del paso al presupuesto, no con un "listo" de la factura vieja.
      const ya = yaEstaba as Payment | undefined;
      const enLaBase = facturaAlGuardar as Invoice | undefined;
      if (ya && enLaBase) return contestarOperacionYaGuardada(invoiceId, enLaBase, ya, amount);
      if (saldoAlGuardar !== null) {
        return { success: false, error: `El pago supera el saldo pendiente. Saldo: ${(saldoAlGuardar as number).toLocaleString('es-UY')} ${invoice.currency}.` };
      }
      return { success: false, error: 'Esa factura ya no existe.' };
    }
    invoices[invoiceIndex] = guardada;
  }

  if (invoice.sourcePresupuestoId) {
    return pasarCobroAlPresupuesto(invoiceId, invoice, newPayment, invoices[invoiceIndex], { yaGuardadoAntes: false });
  }

  return { success: true, invoice: invoices[invoiceIndex] };
}

/**
 * Una fecha de vencimiento escrita como dia suelto se toma como ese dia, sin hora. Tiene que
 * quedar en la misma base que el "hoy" de Uruguay que usa el escaneo: si una se mide en hora del
 * servidor y la otra en hora de aca, los avisos salen corridos un dia.
 */
function parseDateStringLocal(dateStr: string): Date {
  const match = (dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  }
  return new Date(dateStr);
}

/**
 * Arma y programa los recordatorios de pago. Lo usan dos caminos: el boton del
 * equipo (con sesion) y la tarea programada (con su clave). La decision de a
 * quien avisar vive en `escaneo-recordatorios.ts`, aparte, para poder probarla.
 */
export async function ejecutarEscaneoDeRecordatorios(
  internalToken?: symbol,
): Promise<{ success: boolean; triggeredCount: number; errors: string[] }> {
  if (internalToken !== WHATSAPP_AUTOMATION_INTERNAL_TOKEN) {
    const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
    if (!permiso.ok) return { success: false, triggeredCount: 0, errors: [permiso.error] };
  }
  // La guardia ya se paso arriba (permiso de contabilidad, o la llave interna de la tarea
  // programada). `getInvoices()` volvia a pedir sesion: desde el despertador no hay ninguna,
  // tiraba y la tarea no preparaba ningun recordatorio (Codex, auditoria 81).
  let invoices: any[];
  let scheduledMessages: any[];
  const lecturaFallidaMsg = 'No pudimos leer las facturas o los mensajes programados. No se preparan avisos para evitar duplicados.';
  try {
    [invoices, scheduledMessages] = await Promise.all([
      leerFacturasSinGuardia(),
      getScheduledMessages(internalToken),
    ]);
  } catch (err: any) {
    const errorMsg = 'No pudimos leer los mensajes programados. No se preparan avisos para evitar duplicados.';
    return { success: false, triggeredCount: 0, errors: [err?.message || errorMsg] };
  }

  if (esLecturaFallida(invoices) || esLecturaFallida(scheduledMessages)) {
    return { success: false, triggeredCount: 0, errors: [lecturaFallidaMsg] };
  }

  const avisos = calcularAvisosPendientes(invoices, scheduledMessages, {
    saldoDeFactura: getInvoiceBalance,
    leerFecha: parseDateStringLocal,
  });

  let triggeredCount = 0;
  const errors: string[] = [];

  for (const { trigger, invoice: inv, invoices: groupedInvoices, balance } of avisos) {
    const todasLasFacturas = groupedInvoices && groupedInvoices.length > 0 ? groupedInvoices : [inv];
    const detalleFacturas = todasLasFacturas.map((f) => f.invoiceNumber || f.id).join(', ');
    const ctx = {
      targetId: inv.customer.id,
      targetName: inv.customer.name,
      targetType: 'cliente' as const,
      targetPhone: inv.customer.phone,
      fiestaId: inv.sourceFiestaId,
      invoiceId: inv.id,
      dueDate: inv.dueDate,
      nombre: inv.customer.name,
      saldo: `${inv.currency || 'UYU'} ${balance}`,
      fecha: inv.dueDate,
      facturas: detalleFacturas,
      link: `${process.env.NEXT_PUBLIC_APP_URL || ''}/portal/${inv.sourceFiestaId || ''}`,
    };

    const result = await triggerWhatsAppAutomation(trigger, ctx, internalToken);
    if (result.scheduled > 0) triggeredCount += result.scheduled;
    if (result.errors.length > 0) errors.push(...result.errors);
  }

  // SI ALGUNO NO SALIO, NO SE DICE QUE SALIO TODO.
  // Antes esto contestaba que si con la lista de errores adentro, y la pantalla
  // miraba solo el "si": clientes con deuda se quedaban sin su recordatorio y
  // nadie se enteraba.
  return { success: errors.length === 0, triggeredCount, errors };
}

export async function scanAndTriggerPaymentReminders(): Promise<{ success: boolean; triggeredCount: number; errors: string[] }> {
  const auth = await verifySession();
  if (!auth.success) throw new Error('No autorizado');
  return ejecutarEscaneoDeRecordatorios();
}

/** Marca un cobro de factura como ya pasado al presupuesto. */
async function marcarCobroPasadoAlPresupuesto(invoiceId: string, paymentId: string, pagoSiFalta?: Payment): Promise<void> {
  const marcar = (factura: Invoice): Invoice => {
    const pagos = factura.payments || [];
    // Si la vuelta atrás de otro intento lo sacó de la factura mientras éste lo pasaba al
    // presupuesto, se vuelve a poner: la plata ya está en el presupuesto (pregunta 93).
    if (pagoSiFalta && !pagos.some((p) => p.id === paymentId)) {
      const conElPago = [...pagos, { ...pagoSiFalta, pasadoAlPresupuesto: true }];
      return { ...factura, payments: conElPago, status: estadoTrasElPago(factura, conElPago) };
    }
    return { ...factura, payments: pagos.map((p) => (p.id === paymentId ? { ...p, pasadoAlPresupuesto: true } : p)) };
  };
  if (process.env.AK_USE_LOCAL_JSON_ONLY === 'true') {
    const todas = await leerFacturasSinGuardia();
    await writeData(INVOICES_FILE, todas.map((f) => (f.id === invoiceId ? marcar(f) : f)));
    return;
  }
  await mutateDataItem<Invoice>(INVOICES_FILE, 'facturas', invoiceId, (actual) => marcar(actual));
}

/**
 * Pasa al presupuesto los cobros de factura que quedaron a medio camino (un corte del servidor
 * entre los dos pasos). Lo toca una persona de contabilidad; no corre solo porque es plata.
 * Pasarlo dos veces no lo duplica: el presupuesto reconoce el cobro por su referencia.
 */
export async function pasarCobrosPendientesAlPresupuesto(): Promise<{ success: boolean; pasados: number; error?: string }> {
  const permiso = await requirePermiso(PERMISOS.CONTABILIDAD);
  if (!permiso.ok) return { success: false, pasados: 0, error: permiso.error };
  const [facturas, presupuestos] = await Promise.all([leerFacturasSinGuardia(), getPresupuestos()]);
  if (esLecturaFallida(facturas) || esLecturaFallida(presupuestos)) {
    return {
      success: false,
      pasados: 0,
      error: 'No se pudieron leer las facturas o los presupuestos desde la base de datos.',
    };
  }
  const pendientes = cobrosDeFacturaSinPasarAlPresupuesto(facturas, presupuestos);
  let pasados = 0;
  for (const c of pendientes) {
    const r = await addPagoToPresupuesto(c.presupuestoId, {
      fecha: c.fecha,
      monto: c.monto,
      metodoPago: mapDepositMethodToBudgetMethod(c.metodo),
      referencia: c.referencia,
      estadoPago: 'confirmado',
    });
    if (!r.success) {
      return { success: false, pasados, error: r.error || `No se pudo pasar el cobro de la factura ${c.invoiceNumber}.` };
    }
    await marcarCobroPasadoAlPresupuesto(c.invoiceId, c.paymentId);
    pasados += 1;
  }
  return { success: true, pasados };
}
