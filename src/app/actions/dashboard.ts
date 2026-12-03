'use server';
import { hoyEnUruguay, parseUruguayDate } from '@/lib/utils';
import { diaCalendario } from '@/lib/reportes/rango-de-dias';
import { calcularGananciaDeEvento } from '@/lib/costos/ganancia-evento';
import { requirePermisoAlguno } from '@/lib/auth/require-session';
import { PERMISOS } from '@/lib/auth/perfiles';

import { getPresupuestos } from './presupuestos';
import { getInvoices } from './invoices';
import { getAllFiestas } from './fiesta/fiesta.actions';
import { checkAndCreateTaskReminders, checkAndCreateReunionReminders, getNotifications } from './notifications';
import { subMonths, format, isBefore, startOfToday, addDays, isSameDay, addMonths, isAfter } from 'date-fns';
import { es } from 'date-fns/locale';
import { getCrmLeadsForDashboard } from './crm';
import { getRoles } from './roles';
import { calculateFinancialLedger, getReconciledSalePayments, isFirmSalesInvoice } from '@/lib/commercial-flow/ledger-service';
import { dedupeImportedEventCopies } from '@/lib/events/event-ordering';
import { getPrioridadesDescartadas } from './alertas.actions';
import { getBudgetPaymentSummary } from '@/lib/budget/financial-guardrails';
import { verifySession } from '@/lib/auth/session-token';
import { requireAppSession } from '@/lib/auth/require-session';

export interface MonthlyChartData {
  month: string;
  ventas: number;
  pagos: number;
}

export interface CashFlowMonth {
  month: string;
  income: number;
  expenses: number;
  balance: number;
}

export interface GlobalAlert {
  id: string;
  type: 'task' | 'payment' | 'meeting' | 'budget';
  title: string;
  description: string;
  severity: 'high' | 'medium';
  href: string;
}

export type DashboardSourceStatus = {
  presupuestos: boolean;
  facturas: boolean;
  fiestas: boolean;
  prospectos: boolean;
  notificaciones?: boolean;
};

type DashboardSourceName = keyof DashboardSourceStatus;

async function loadDashboardSource<T>(
  source: DashboardSourceName,
  loader: () => Promise<T>,
  fallback: T,
  status: DashboardSourceStatus,
): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    status[source] = false;
    console.error(`Dashboard ${source} failed:`, error);
    return fallback;
  }
}

function isFirmBudgetStatus(estado?: string) {
  return estado === 'Aceptado' || estado === 'Facturado';
}

function getMonthKey(date: Date) {
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return format(date, 'MMM yyyy', { locale: es });
}

function cashFlowCalendarDate(value: string | Date): Date {
  const day = diaCalendario(value);
  return day ? parseUruguayDate(day) : new Date(NaN);
}

function roundMoney(value: unknown) {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.round(parsed));
}

function getInvoicePaidAmount(invoice: { payments?: { amount?: number }[] }) {
  return (invoice.payments ?? []).reduce((sum, payment) => sum + roundMoney(payment.amount), 0);
}

export async function getDashboardKpiData() {
  try {
    const auth = await verifySession();
    if (!auth.success) {
      return { success: false, error: 'SESSION_EXPIRED' };
    }
    const { puede } = await import('@/lib/auth/perfiles');
    const veLaPlata = puede(auth.user, PERMISOS.CONTABILIDAD);

    checkAndCreateTaskReminders().catch(err => console.warn('Background task reminder check failed:', err));
    checkAndCreateReunionReminders().catch(err => console.warn('Background meeting reminder check failed:', err));

    const sourceStatus: DashboardSourceStatus = {
      presupuestos: true,
      facturas: true,
      fiestas: true,
      prospectos: true,
      notificaciones: true,
    };
    const [
      presupuestosData,
      invoicesData,
      fiestasRaw,
      leadsData,
      notificationsData,
      prioridadesDescartadas,
    ] = await Promise.all([
      loadDashboardSource('presupuestos', getPresupuestos, [], sourceStatus),
      loadDashboardSource('facturas', getInvoices, [], sourceStatus),
      loadDashboardSource('fiestas', getAllFiestas, [], sourceStatus),
      loadDashboardSource('prospectos', getCrmLeadsForDashboard, [], sourceStatus),
      loadDashboardSource('notificaciones', getNotifications, [], sourceStatus),
      getPrioridadesDescartadas().catch(() => new Set<string>()),
    ]);
    const { esFiestaDemo } = await import('@/lib/events/event-ordering');
    const fiestasData = fiestasRaw.filter(f => !esFiestaDemo(f));

    if (Object.values(sourceStatus).every((available) => !available)) {
      return { success: false, error: 'DASHBOARD_DATA_UNAVAILABLE' };
    }

    const now = new Date();
    const hoyStr = hoyEnUruguay(now);
    const tomorrowStr = hoyEnUruguay(new Date(now.getTime() + 24 * 60 * 60 * 1000));
    const diaDeTexto = (raw: string) => (raw.includes('T') ? hoyEnUruguay(new Date(raw)) : raw.slice(0, 10));
    const today = parseUruguayDate(hoyStr) || now;
    const tomorrow = addDays(today, 1);

    const ledger = calculateFinancialLedger(presupuestosData, invoicesData);
    const ventasTotales = ledger.ventasTotales;
    const montoPagado = ledger.totalCobrado;
    const totalPendiente = ledger.saldoPendiente;
    const prospectosActivos = leadsData.filter((lead) => lead.currentStageId !== 's4' && lead.currentStageId !== 's5').length;

    const activeFiestas = dedupeImportedEventCopies(
      fiestasData.filter(f => f && f.estado !== 'Archivado' && f.estado !== 'Demo AK' && !f.id?.startsWith('demo_'))
    );
    const activeCustomerIds = new Set(
      activeFiestas
        .filter(f => {
          const fecha = f.configuracion?.fechaEvento || (f as any).fecha;
          const dia = fecha ? diaCalendario(fecha) : null;
          return Boolean(dia && dia >= hoyStr);
        })
        .map(f => f.configuracion?.clienteId || (f as any).clienteId)
        .filter(Boolean)
    );
    const clientesActivos = activeCustomerIds.size;
    const fiestasPasadas = activeFiestas.filter(f => {
      const fecha = f.configuracion?.fechaEvento || (f as any).fecha;
      const dia = fecha ? diaCalendario(fecha) : null;
      return Boolean(dia && dia < hoyStr);
    }).length;
    const fiestasFuturas = activeFiestas.filter(f => {
      const fecha = f.configuracion?.fechaEvento || (f as any).fecha;
      const dia = fecha ? diaCalendario(fecha) : null;
      return Boolean(dia && dia >= hoyStr);
    }).length;

    const alerts: GlobalAlert[] = [];

    fiestasData.forEach(fiesta => {
      fiesta.tareas?.forEach(tarea => {
        if (!tarea.completada && tarea.fechaLimite) {
          const dueDia = diaDeTexto(tarea.fechaLimite);
          if (dueDia && dueDia < hoyStr) {
            alerts.push({
              id: tarea.id,
              type: 'task',
              title: `Tarea Vencida: ${tarea.texto}`,
              description: `Evento: ${fiesta.configuracion.nombreEvento}`,
              severity: 'high',
              href: `/fiestas/nueva/tareas?fiestaId=${fiesta.id}`,
            });
          }
        }
      });
    });

    invoicesData.forEach(inv => {
      if (inv.status !== 'Paid' && inv.dueDate) {
        const dueDia = diaDeTexto(inv.dueDate);
        if (dueDia && dueDia < hoyStr) {
          alerts.push({
            id: inv.id,
            type: 'payment',
            title: `Pago Pendiente: Factura ${inv.invoiceNumber}`,
            description: `Cliente: ${inv.customer.name || inv.customer.companyName}`,
            severity: 'high',
            href: `/invoices/${inv.id}`,
          });
        }
      }
    });

    if (veLaPlata) {
      presupuestosData.forEach(pres => {
        if (!isFirmBudgetStatus(pres.estado)) return;
        const summary = getBudgetPaymentSummary(pres, { includeAnnualAdjustment: true });
        if (summary.balance > 0 && pres.eventoFecha && parseUruguayDate(diaCalendario(pres.eventoFecha) || pres.eventoFecha) <= addDays(today, 7)) {
          alerts.push({
            id: `budget_balance_${pres.id}`,
            type: 'payment',
            title: `Saldo pendiente: ${pres.clienteNombre}`,
            description: `Faltan ${summary.balance.toLocaleString('es-UY')} UYU para completar el presupuesto.`,
            severity: 'high',
            href: `/presupuestos/${pres.id}/ver`,
          });
        }
      });
    }

    leadsData.forEach(lead => {
      if (!lead.followUpDate) return;
      const meetingDate = new Date(lead.followUpDate);
      const meetingDia = diaDeTexto(lead.followUpDate);
      if (meetingDia === hoyStr || meetingDia === tomorrowStr) {
        const esHoy = meetingDia === hoyStr;
        alerts.push({
          id: `meet_${lead.id}`,
          type: 'meeting',
          title: `Reunión ${esHoy ? 'HOY' : 'MAÑANA'}: ${lead.name}`,
          description: `Cita agendada para las ${meetingDate.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Montevideo' })}hs`,
          severity: esHoy ? 'high' : 'medium',
          href: `/contabilidad/crm/agenda?date=${meetingDia}`,
        });
      }
    });

    presupuestosData.forEach(pres => {
      if (pres.estado !== 'Enviado') return;
      const createdDate = new Date(pres.timestamp);
      const expiryDia = hoyEnUruguay(addDays(createdDate, 30));
      if (expiryDia < hoyStr) {
        alerts.push({
          id: `expire_${pres.id}`,
          type: 'budget',
          title: `Presupuesto vencido: ${pres.clienteNombre || 'Sin nombre'}`,
          description: 'Enviado hace más de 30 días. Requiere seguimiento o actualización.',
          severity: 'medium',
          href: `/presupuestos/${pres.id}/ver`,
        });
      }
    });

    const monthlyData: MonthlyChartData[] = [];
    const ledgerMonthsMap = new Map(ledger.porMes.map(m => [m.mes, m]));

    for (let i = 11; i >= 0; i--) {
      const date = subMonths(now, i);
      const monthName = getMonthKey(date);
      const monthKey = format(date, 'yyyy-MM');
      const ledgerMonth = ledgerMonthsMap.get(monthKey);

      monthlyData.push({
        month: monthName,
        ventas: ledgerMonth ? ledgerMonth.ventas : 0,
        pagos: ledgerMonth ? ledgerMonth.cobros : 0,
      });
    }

    return {
      success: true,
      data: {
        fiestasPasadas,
        fiestasFuturas,
        clientesActivos,
        prospectosActivos,
        // Las cifras de plata, sólo a quien tiene contabilidad: el operador ("nada de plata") ve el
        // panel sin ventas ni cobros (revisión de plata, 6/10/2026).
        ventasTotales: veLaPlata ? ventasTotales : 0,
        montoPagado: veLaPlata ? montoPagado : 0,
        totalPendiente: veLaPlata ? totalPendiente : 0,
        monthlyChartData: veLaPlata ? monthlyData : [],
        alerts: alerts.filter(a => !prioridadesDescartadas.has(a.id)).sort((a, b) => a.severity === 'high' ? -1 : 1).slice(0, 6),
        notificacionesNoLeidas: sourceStatus.notificaciones ? notificationsData.filter(n => !n.leida).length : null,
        notificacionesLecturaIncompleta: !sourceStatus.notificaciones,
        lecturaIncompleta: Object.values(sourceStatus).some((available) => !available),
        proximoEvento: (() => {
          const futuras = activeFiestas
            .filter(f => {
              const dia = f.configuracion.fechaEvento ? diaCalendario(f.configuracion.fechaEvento) : null;
              return Boolean(dia && dia >= hoyStr);
            })
            .sort((a, b) =>
              parseUruguayDate(diaCalendario(a.configuracion.fechaEvento!) || a.configuracion.fechaEvento!).getTime() -
              parseUruguayDate(diaCalendario(b.configuracion.fechaEvento!) || b.configuracion.fechaEvento!).getTime()
            );
          if (futuras.length === 0) return null;
          const next = futuras[0];
          return {
            nombre: next.configuracion.nombreEvento || 'Evento sin nombre',
            fecha: next.configuracion.fechaEvento!,
          };
        })(),
        presupuestosPendientes: presupuestosData.filter(p => p.estado === 'Enviado').length,
        facturasPorVencer: (() => {
          const in7days = addDays(today, 7);
          return invoicesData.filter(inv => {
            if (inv.status !== 'Sent' && inv.status !== 'Overdue') return false;
            if (!inv.dueDate) return false;
            const due = new Date(inv.dueDate);
            return due >= today && due <= in7days;
          }).length;
        })(),
        sourceStatus,
        unavailableSources: Object.entries(sourceStatus)
          .filter(([, available]) => !available)
          .map(([source]) => source),
      },
    };
  } catch (error: any) {
    console.error('Error fetching dashboard KPI data:', error);
    return { success: false, error: 'Failed to load dashboard data.' };
  }
}

export async function getCashFlowProjection() {
  await requirePermisoAlguno(PERMISOS.CONTABILIDAD); // revisión de plata, 6/10/2026: no cualquier sesión
  try {
    await requireAppSession();
    /**
     * CERO NO ES LO MISMO QUE "NO SE PUDO LEER".
     *
     * Hasta el 8 de septiembre de 2026, si fallaban las cuatro fuentes esto
     * devolvia seis meses en cero y decia que habia salido bien. En pantalla se
     * veia un flujo de caja vacio, que es exactamente lo que se ve cuando no
     * hay cobros: **el dueno no tenia forma de distinguir "no entro plata" de
     * "no se pudieron leer los datos"**.
     *
     * Ahora se anota que fuente fallo. Si fallan todas, no se muestra un cero
     * falso: se avisa. Si falla alguna, la proyeccion sale igual pero diciendo
     * cual falta.
     */
    const fuentesCaidas: string[] = [];
    const leer = async <T>(nombre: string, cargar: () => Promise<T[]>): Promise<T[]> => {
      try {
        return await cargar();
      } catch (err) {
        console.error(`CashFlow ${nombre} failed:`, err);
        fuentesCaidas.push(nombre);
        return [];
      }
    };
    const [fiestas, invoices, roles, presupuestos] = await Promise.all([
      leer('eventos', getAllFiestas),
      leer('facturas', getInvoices),
      leer('personal', getRoles),
      leer('presupuestos', getPresupuestos),
    ]);

    if (fuentesCaidas.length === 4) {
      return { success: false, error: 'No se pudieron leer los datos del flujo de caja. Los ceros que se ven no son reales.' };
    }

    const today = cashFlowCalendarDate(hoyEnUruguay());
    const projectionMonths: CashFlowMonth[] = [];
    const currentMonthKey = getMonthKey(today);

    for (let i = 0; i < 6; i++) {
      const date = addMonths(today, i);
      projectionMonths.push({ month: getMonthKey(date), income: 0, expenses: 0, balance: 0 });
    }

    const firmInvoiceIds = new Set(invoices.filter(isFirmSalesInvoice).map(invoice => invoice.id));
    const invoicedPresupuestoIds = new Set(
      presupuestos.filter(p => p.invoiceId && firmInvoiceIds.has(p.invoiceId)).map(p => p.id)
    );

    const linkedBudgetByInvoiceId = new Map(
      presupuestos
        .filter(p => p.invoiceId)
        .map(p => [p.invoiceId!, p])
    );

    invoices.forEach(inv => {
      if (!isFirmSalesInvoice(inv)) return;
      if (inv.status === 'Paid') return;
      const reconciledPayments = getReconciledSalePayments(inv, linkedBudgetByInvoiceId.get(inv.id));
      const paidAmount = reconciledPayments.reduce((sum, p) => sum + p.amount, 0);
      const remaining = Math.max(0, roundMoney(inv.totalAmount) - paidAmount);
      if (remaining <= 0) return;
      const dueDate = inv.dueDate ? cashFlowCalendarDate(inv.dueDate) : today;
      const monthKey = isAfter(dueDate, today) || isSameDay(dueDate, today) ? getMonthKey(dueDate) : currentMonthKey;
      const monthEntry = projectionMonths.find(m => m.month === monthKey);
      if (monthEntry) monthEntry.income += remaining;
    });

    presupuestos.forEach(pres => {
      if (!isFirmBudgetStatus(pres.estado)) return;
      if (invoicedPresupuestoIds.has(pres.id)) return;
      if (!pres.eventoFecha) return;
      const eventDate = cashFlowCalendarDate(pres.eventoFecha);
      if (!isAfter(eventDate, today) && !isSameDay(eventDate, today)) return;
      const monthEntry = projectionMonths.find(m => m.month === getMonthKey(eventDate));
      if (!monthEntry) return;
      monthEntry.income += getBudgetPaymentSummary(pres, {
        includeAnnualAdjustment: true,
      }).balance;
    });

    fiestas.forEach(fiesta => {
      if (!fiesta.configuracion?.fechaEvento) return;
      const eventDate = cashFlowCalendarDate(fiesta.configuracion.fechaEvento);
      if (!isAfter(eventDate, today) && !isSameDay(eventDate, today)) return;
      const monthEntry = projectionMonths.find(m => m.month === getMonthKey(eventDate));
      if (!monthEntry) return;

      // Lo que falta gastar de la cuenta oficial (ganancia-evento.ts): lo estimado de cada renglon y
      // de cada bloque (catering, bebidas, reposteria, sueldos con aportes) que todavia no tiene ningun
      // pago cargado, sin la merma de bebidas duplicada. Antes usaba los renglones manuales y los
      // sueldos a mano, y el mismo mes no daba lo mismo que Finanzas y Analiticas. (12/10/2026)
      monthEntry.expenses += calcularGananciaDeEvento(fiesta.gestionCostos, fiesta.pagosProveedores, undefined, fiesta.personalAsignado, roles).sinRendir;
    });

    projectionMonths.forEach(m => {
      m.income = Math.round(m.income);
      m.expenses = Math.round(m.expenses);
      m.balance = m.income - m.expenses;
    });

    return {
      success: true,
      data: projectionMonths,
      fuentesCaidas: fuentesCaidas.length > 0 ? fuentesCaidas : undefined,
    };
  } catch (error: any) {
    console.error('Error calculating cash flow projection:', error);
    return { success: false, error: error.message };
  }
}
