'use client';

import React, { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { diaCalendario } from '@/lib/reportes/rango-de-dias';
import { horaEventoOConfirmar } from '@/lib/fechas/hora-evento';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  CreditCard,
  Banknote,
  Smartphone,
  FileCheck2,
  Download,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Presupuesto, PagoCliente } from '@/types/presupuesto';
import type { Customer } from '@/types/customer';
import { getPresupuestoById } from '@/app/actions/presupuestos';
import { getCustomers } from '@/app/actions/customers';
import { getInvoiceTemplateSettings, getCompanyInfo, getContractSettings } from '@/app/actions/settings';
import Image from 'next/image';
import { fillContractTemplate, buildContractFromSettings } from '@/lib/contract-template';
import type { ContractSettings } from '@/types/settings';
import { getBudgetPaymentSummary, isConfirmedClientPayment } from '@/lib/budget/financial-guardrails';
import { parseEventDate } from '@/lib/public-experience/event-date';

/* ── Helpers ─────────────────────────────────────────────────────────── */

const formatCurrency = (amount?: number) => {
  if (amount === undefined || isNaN(amount)) return 'N/A';
  return new Intl.NumberFormat('es-UY', {
    style: 'currency',
    currency: 'UYU',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatDate = (dateString?: string) => {
  if (!dateString) return '—';
  // Las fechas del evento se guardan como texto sin hora (2026-12-15). Con
  // `new Date` se interpretan en horario universal y en Uruguay salen impresas
  // el dia anterior: un evento del 15 aparecia como 14 en el papel firmado.
  const fecha = parseEventDate(dateString);
  if (!fecha) return '—';
  return fecha.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const CONTRACT_MISSING_EVENT_DATA_ERROR = 'No se puede generar el contrato sin la fecha del evento';

const extractTimeFromDate = (dateString?: string) => {
  if (!dateString || !dateString.includes('T')) return '';
  const [_datePart, timePart = ''] = dateString.split('T');
  const hhmm = timePart.slice(0, 5);
  return /^\d{2}:\d{2}$/.test(hhmm) && hhmm !== '00:00' ? hhmm : '';
};

/** Convert a number to its Spanish words (simplified for common UY amounts). */
function numberToSpanishWords(amount: number): string {
  const ones = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
    'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
  const tens = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const hundreds = ['', 'cien', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos',
    'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

  if (amount === 0) return 'cero';
  if (amount < 20) return ones[amount];
  if (amount < 100) {
    const t = Math.floor(amount / 10);
    const o = amount % 10;
    return o === 0 ? tens[t] : `${tens[t]} y ${ones[o]}`;
  }
  if (amount < 1000) {
    const h = Math.floor(amount / 100);
    const rest = amount % 100;
    const hundredWord = h === 1 && rest > 0 ? 'ciento' : hundreds[h];
    return rest === 0 ? hundredWord : `${hundredWord} ${numberToSpanishWords(rest)}`;
  }
  if (amount < 1000000) {
    const t = Math.floor(amount / 1000);
    const rest = amount % 1000;
    const thousandWord = t === 1 ? 'mil' : `${numberToSpanishWords(t)} mil`;
    return rest === 0 ? thousandWord : `${thousandWord} ${numberToSpanishWords(rest)}`;
  }
  return amount.toString();
}

const MetodoPagoIcon = ({ metodo }: { metodo: string }) => {
  switch (metodo) {
    case 'Efectivo': return <Banknote className="w-3.5 h-3.5" />;
    case 'MercadoPago': return <Smartphone className="w-3.5 h-3.5" />;
    case 'Transferencia Bancaria': return <CreditCard className="w-3.5 h-3.5" />;
    default: return <FileCheck2 className="w-3.5 h-3.5" />;
  }
};

/* ── Main component ──────────────────────────────────────────────────── */

function ReciboContratoContent({ params }: { params: { id: string } }) {
  const presupuestoId = params.id;
  const searchParams = useSearchParams();

  const [presupuesto, setPresupuesto] = useState<Presupuesto | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState('AK Producciones Eventos');
  const [companyAddress, setCompanyAddress] = useState('Gaboto 3390, Salto, Uruguay');
  const [companyContact, setCompanyContact] = useState('akproduccionessalto@gmail.com');
  const [customFooter, setCustomFooter] = useState<string | null>(null);
  const [contractSettings, setContractSettings] = useState<ContractSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedPresupuesto, templateSettings, companyInfo, contractSettingsData, allCustomers] = await Promise.all([
        getPresupuestoById(presupuestoId),
        getInvoiceTemplateSettings(),
        getCompanyInfo(),
        getContractSettings(),
        getCustomers().catch(() => []),
      ]);

      if (!fetchedPresupuesto) {
        setError('Presupuesto no encontrado.');
        return;
      }

      setPresupuesto(fetchedPresupuesto);
      const pAny = fetchedPresupuesto as any;
      // El cliente se busca por su id, o por el teléfono si es UNO solo. Nunca por el nombre: con dos clientes que se llaman
      // igual, el contrato salía con la cédula y el domicilio de otra persona (revisión de la 1429, 18/11/2026).
      const porId = allCustomers.find((c: Customer) => c.id && (pAny.clienteId === c.id || pAny.customerId === c.id));
      const telefono = (fetchedPresupuesto.clienteContacto || '').replace(/\D/g, '');
      const porTelefono = telefono.length >= 8
        ? allCustomers.filter((c: Customer) => c.phone && c.phone.replace(/\D/g, '') === telefono)
        : [];
      const matched = porId || (porTelefono.length === 1 ? porTelefono[0] : undefined);
      setCustomer(matched || null);
      setLogoUrl(templateSettings.logoUrl || null);
      setCompanyName(companyInfo?.companyName || 'AK Producciones Eventos');
      setCompanyAddress(companyInfo?.companyAddress || 'Gaboto 3390, Salto, Uruguay');
      setCompanyContact(companyInfo?.companyContact || 'akproduccionessalto@gmail.com');
      setCustomFooter(companyInfo?.invoiceCustomFooter || null);
      setContractSettings(contractSettingsData);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cargar los datos.');
    } finally {
      setIsLoading(false);
    }
  }, [presupuestoId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const { totalCosto, totalBase, ajusteAnual, totalPagado, saldoPendiente, pagos } = useMemo(() => {
    if (!presupuesto) return { totalCosto: 0, totalBase: 0, ajusteAnual: 0, totalPagado: 0, saldoPendiente: 0, pagos: [] as PagoCliente[] };
    const pagosList: PagoCliente[] = (presupuesto.pagosCliente || []).filter(isConfirmedClientPayment);
    const summary = getBudgetPaymentSummary(presupuesto, {
      includeAnnualAdjustment: true,
    });
    const base = getBudgetPaymentSummary(presupuesto).total;
    const sumPaidReal = pagosList.reduce((s, p) => s + (p.monto || 0), 0);
    const querySenia = searchParams.get('senia');
    const parsedSenia = querySenia && !isNaN(Number(querySenia)) ? Number(querySenia) : 0;
    const effectivePaid = sumPaidReal > parsedSenia ? sumPaidReal : Math.max(summary.paid, parsedSenia);
    const effectiveBalance = Math.max(0, summary.total - effectivePaid);
    return {
      totalCosto: summary.total,
      totalBase: base,
      ajusteAnual: Math.max(0, summary.total - base),
      totalPagado: effectivePaid,
      saldoPendiente: effectiveBalance,
      pagos: pagosList,
    };
  }, [presupuesto, contractSettings, searchParams]);

  /** Build the first seña amount from the first recorded payment, or default to 0. */
  const montoSenia = pagos.find(isConfirmedClientPayment)?.monto ?? 0;
  const presupuestoWithClientFields = presupuesto as (Presupuesto & { clienteCi?: string; clienteDomicilio?: string }) | null;
  const overriddenNombre = searchParams.get('nombre') || presupuesto?.clienteNombre || '';
  const finalCi = searchParams.get('ci')
    || presupuestoWithClientFields?.clienteCi
    || (presupuesto as any)?.ci
    || customer?.ci
    || customer?.taxId
    || '';
  const finalDomicilio = searchParams.get('domicilio')
    || presupuestoWithClientFields?.clienteDomicilio
    || (presupuesto as any)?.domicilio
    || customer?.address
    || (customer as any)?.domicilio
    || '';
  const finalTelefono = searchParams.get('telefono')
    || (presupuesto as any)?.clienteTelefono
    || customer?.phone
    || (customer as any)?.telefono
    || presupuesto?.clienteContacto
    || '';

  const overriddenCi = finalCi || '___________________';
  const overriddenDomicilio = finalDomicilio || '___________________';
  const overriddenTelefono = finalTelefono || '___________________';
  const overriddenSalon = searchParams.get('salon') || presupuesto?.salonFiestas || '___________________';
  const overriddenFecha = searchParams.get('fecha') || presupuesto?.eventoFecha || '';
  const fechaFirmaContrato = searchParams.get('fechaFirma')
    || presupuesto?.fechaFirmaContrato
    || presupuesto?.timestamp
    || undefined;
  const seniaParam = searchParams.get('senia');
  const hasValidSeniaParam = Boolean(seniaParam && !isNaN(Number(seniaParam)) && Number(seniaParam) > 0);
  const overriddenMontoSenia = hasValidSeniaParam
    ? Number(seniaParam)
    : montoSenia;
  const isClubUruguayDoc = searchParams.get('club') === 'uruguay';
  const hasDeposit = overriddenMontoSenia > 0;
  const eventDateSource = overriddenFecha || presupuesto?.eventoFecha;
  const eventStartTimeRaw = horaEventoOConfirmar(presupuesto?.eventoHoraInicio);
  const eventStartTime = (eventStartTimeRaw ?? '').trim();
  const canGenerateContract = Boolean(overriddenFecha);
  const effectiveTotalPagado = hasValidSeniaParam ? overriddenMontoSenia : totalPagado;
  const effectiveSaldoPendiente = Math.max(0, totalCosto - effectiveTotalPagado);
  const requestedDoc = searchParams.get('doc');
  const showRecibo = requestedDoc !== 'contrato' && hasDeposit;
  const showContrato = requestedDoc !== 'recibo' && canGenerateContract;

  const contractText = useMemo(() => {
    if (!presupuesto) return '';
    const today = new Date();
    const ciudadFecha = `Salto, a los ${today.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

    const montoSenaNum = overriddenMontoSenia;
    const montoSenaWords = numberToSpanishWords(montoSenaNum);
    const montoSenaStr = `$ ${montoSenaNum.toLocaleString('es-UY')} (pesos uruguayos ${montoSenaWords})`;

    return fillContractTemplate({
      ciudadFecha,
      fechaFirma: fechaFirmaContrato,
      clienteNombre: overriddenNombre,
      clienteDomicilio: overriddenDomicilio,
      clienteCi: overriddenCi,
      clienteTelefono: overriddenTelefono || '___________________',
      fechaEvento: overriddenFecha
        ? `${diaDelEventoParaElPapel(overriddenFecha)}${eventStartTime ? ` a las ${eventStartTime}` : ''}`
        : '___________________',
      salon: overriddenSalon,
      montoSena: montoSenaStr,
    });
  }, [presupuesto, fechaFirmaContrato, overriddenMontoSenia, overriddenNombre, overriddenDomicilio, overriddenCi, overriddenTelefono, overriddenFecha, eventStartTime, overriddenSalon]);

  const { contractIntro, contractClauses } = useMemo(() => {
    if (!presupuesto || !contractSettings) return { contractIntro: '', contractClauses: [] as { title: string; content: string }[] };
    const today = new Date();
    const ciudadFecha = `Salto, a los ${today.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;

    const montoSenaNum = overriddenMontoSenia;
    const montoSenaWords = numberToSpanishWords(montoSenaNum);
    const montoSenaStr = `$ ${montoSenaNum.toLocaleString('es-UY')} (pesos uruguayos ${montoSenaWords})`;

    const result = buildContractFromSettings(contractSettings, {
      ciudadFecha,
      fechaFirma: fechaFirmaContrato,
      clienteNombre: overriddenNombre,
      clienteDomicilio: overriddenDomicilio,
      clienteCi: overriddenCi,
      clienteTelefono: overriddenTelefono || '___________________',
      fechaEvento: overriddenFecha
        ? `${diaDelEventoParaElPapel(overriddenFecha)}${eventStartTime ? ` a las ${eventStartTime}` : ''}`
        : '___________________',
      salon: overriddenSalon,
      montoSena: montoSenaStr,
    });

    return {
      contractIntro: result.intro,
      contractClauses: result.clauses,
    };
  }, [presupuesto, contractSettings, fechaFirmaContrato, overriddenMontoSenia, overriddenNombre, overriddenDomicilio, overriddenCi, overriddenTelefono, overriddenFecha, eventStartTime, overriddenSalon]);

  const datosFaltantesContrato = useMemo(() => {
    const faltantes: string[] = [];
    if (!finalCi.trim()) faltantes.push('Cédula de identidad del cliente');
    if (!finalDomicilio.trim()) faltantes.push('Domicilio del cliente');
    if (!finalTelefono.trim()) faltantes.push('Teléfono del cliente');

    const introYClausulas = [contractIntro, ...contractClauses.map(c => c.content)].join(' ');
    const tieneHito30ConFecha = !introYClausulas.includes('al primer tercio del plazo') && /primer tercio[^;.]*(\d{1,2} de [a-z]+ de \d{4})/i.test(introYClausulas);
    const tieneHito50ConFecha = !introYClausulas.includes('a la mitad del plazo') && /mitad de ese tiempo[^;.]*(\d{1,2} de [a-z]+ de \d{4})/i.test(introYClausulas);
    const tieneFechaSaldo = !introYClausulas.includes('30 días antes del evento') && /treinta \(30\) días antes del evento[^;.]*(\d{1,2} de [a-z]+ de \d{4})/i.test(introYClausulas);

    if (!tieneHito30ConFecha) faltantes.push('Fecha del hito de pago 30% (primer tercio sin fecha)');
    if (!tieneHito50ConFecha) faltantes.push('Fecha del hito de pago 50% (mitad de plazo sin fecha)');
    if (!tieneFechaSaldo) faltantes.push('Fecha del saldo final (30 días antes)');

    return faltantes;
  }, [finalCi, finalDomicilio, finalTelefono, contractIntro, contractClauses]);

  const handlePrint = () => window.print();

  if (isLoading)
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );

  if (error || !presupuesto)
    return (
      <div className="flex flex-col justify-center items-center h-screen gap-4 text-center p-8">
        <AlertCircle className="w-12 h-12 text-destructive" />
        <p className="text-lg font-bold">{error || 'No se encontró el presupuesto.'}</p>
        <Button asChild variant="outline"><Link href="/presupuestos/nuevo"><ArrowLeft className="mr-2 h-4 w-4" /> Volver</Link></Button>
      </div>
    );

  const isPaid = effectiveSaldoPendiente <= 0;

  return (
    <div className="bg-slate-100 min-h-screen print:bg-white print:min-h-0">

      {/* ── Web-only toolbar ─────────────────────────────────────────── */}
      <div className="print:hidden sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200 px-4 py-3 flex justify-between items-center gap-3 shadow-sm">
        <Button asChild variant="outline" size="sm" className="rounded-xl"><Link href={`/presupuestos/${presupuestoId}/ver`}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver al Presupuesto
          </Link></Button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground hidden sm:block">
            {requestedDoc === 'recibo'
              ? 'El PDF incluirá el recibo de seña'
              : requestedDoc === 'contrato'
                ? 'El PDF incluirá solo el contrato'
                : 'El PDF incluirá únicamente los documentos válidos (recibo con seña y/o contrato con fecha)'}
          </span>
          <Button onClick={handlePrint} size="sm" className="rounded-xl bg-primary hover:bg-primary/90 text-white">
            <Download className="mr-2 h-4 w-4" />
            Descargar PDF
          </Button>
        </div>
      </div>

      {!showRecibo && requestedDoc === 'recibo' && (
        <div className="max-w-2xl mx-auto mt-6 px-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
            No se puede generar recibo de seña porque no hay pagos registrados como seña.
          </div>
        </div>
      )}
      {!showContrato && requestedDoc === 'contrato' && (
        <div className="max-w-2xl mx-auto mt-6 px-4">
          <div className="bg-white border border-rose-200 rounded-xl p-4 text-sm text-rose-700">
            {CONTRACT_MISSING_EVENT_DATA_ERROR}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PAGE 1 — RECIBO DE SEÑA
      ══════════════════════════════════════════════════════════════ */}
      {showRecibo && (
      <div className="print:break-after-page">
        <div className="max-w-2xl mx-auto py-8 px-4 print:p-0 print:py-0">
          <div className="bg-white rounded-3xl print:rounded-none shadow-2xl print:shadow-none overflow-hidden">

            {/* Header bar */}
            <div className="bg-primary px-8 py-7 print:px-6 print:py-5 flex justify-between items-center gap-4">
              <div className="flex items-center gap-4">
                {logoUrl ? (
                  <div className="w-14 h-14 relative shrink-0 bg-white/10 rounded-xl overflow-hidden">
                    <Image src={logoUrl} alt="Logo" fill className="object-contain p-1" />
                  </div>
                ) : (
                  <div className="w-14 h-14 bg-white/10 rounded-xl flex items-center justify-center shrink-0">
                    <span className="text-sm font-black uppercase text-white text-center leading-tight px-1">AK</span>
                  </div>
                )}
                <div className="text-white space-y-0.5">
                  <h1 className="text-xl font-black uppercase tracking-tight">{companyName}</h1>
                  <p className="text-[10px] opacity-75 font-medium">RUT: 220372680019</p>
                  {companyAddress && <p className="text-[10px] opacity-70 font-medium">{companyAddress}</p>}
                  {companyContact && <p className="text-[10px] opacity-70 font-medium">{companyContact}</p>}
                </div>
              </div>
              <div className="text-white text-right shrink-0">
                <p className="text-[9px] font-black uppercase tracking-widest opacity-60">Documento</p>
                <p className="text-base font-black uppercase tracking-tight">Recibo de Pago</p>
                <p className="text-[10px] opacity-60 mt-0.5">
                  {new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })}
                </p>
              </div>
            </div>

            <div className="px-8 py-8 print:px-6 print:py-6 space-y-7">

              {/* Client & event grid */}
              <section className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Cliente</p>
                  <p className="font-bold text-slate-900">{overriddenNombre || '—'}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Tipo de Evento</p>
                  <p className="font-bold text-slate-900">{presupuesto.eventoTipo}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Fecha del Evento</p>
                  <p className="font-bold text-slate-900">{formatDate(overriddenFecha)}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Hora de Inicio</p>
                  <p className="font-bold text-slate-900">{eventStartTime || '—'}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Salón</p>
                  <p className="font-bold text-slate-900">{overriddenSalon || '—'}</p>
                </div>
                {overriddenTelefono && (
                  <div className="space-y-0.5 col-span-2">
                    <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Contacto</p>
                    <p className="font-medium text-slate-700">{overriddenTelefono}</p>
                  </div>
                )}
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">N° de Presupuesto</p>
                  <p className="font-bold text-slate-900">#{presupuesto.numero || presupuesto.id.slice(-6).toUpperCase()}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Invitados</p>
                  <p className="font-bold text-slate-900">{presupuesto.invitadosCantidad}</p>
                </div>
              </section>

              <Separator />

              {/* Financial summary — 3 prominent cards */}
              <section className="space-y-3">
                <h2 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Resumen Financiero</h2>

                {ajusteAnual > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-3 print:rounded-lg">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Subtotal contratado</span>
                      <span className="font-semibold text-slate-700">{formatCurrency(totalBase)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs">
                      <span className="text-slate-500">Ajuste anual por evento en anio posterior</span>
                      <span className="font-semibold text-slate-700">{formatCurrency(ajusteAnual)}</span>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl print:rounded-lg p-4 text-center space-y-1">
                    <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Presupuesto Total</p>
                    <p className="text-lg font-black text-slate-900 leading-tight">{formatCurrency(totalCosto)}</p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl print:rounded-lg p-4 text-center space-y-1">
                    <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest">Total Abonado</p>
                    <p className="text-lg font-black text-slate-900 leading-tight">{formatCurrency(effectiveTotalPagado)}</p>
                  </div>
                  <div className="rounded-2xl print:rounded-lg p-4 text-center space-y-1 border bg-slate-50 border-slate-200">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                      {isPaid ? 'Cuenta Saldada' : 'Saldo Pendiente'}
                    </p>
                    <p className="text-lg font-black leading-tight text-slate-900">
                      {isPaid ? formatCurrency(0) : formatCurrency(effectiveSaldoPendiente)}
                    </p>
                  </div>
                </div>

                {/* Balance row */}
                <div className="flex justify-between items-center rounded-xl px-4 py-3 bg-slate-50 border border-slate-200">
                  <span className="font-black uppercase text-sm tracking-tight flex items-center gap-2 text-slate-700">
                    {isPaid ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                    {isPaid ? 'EVENTO 100% CANCELADO' : 'SALDO PENDIENTE DE PAGO'}
                  </span>
                  <span className="font-black text-2xl text-slate-900">
                    {isPaid ? '✓' : formatCurrency(effectiveSaldoPendiente)}
                  </span>
                </div>
              </section>

              <Separator />

              {/* Payment history table */}
              <section className="space-y-3">
                <h2 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">
                  Historial de Pagos Recibidos
                </h2>
                {pagos.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-sm border border-dashed border-slate-200 rounded-xl">
                    Sin pagos registrados aún
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-[9px] font-black uppercase tracking-widest py-3 pl-4 text-slate-500">#</TableHead>
                          <TableHead className="text-[9px] font-black uppercase tracking-widest py-3 text-slate-500">Fecha</TableHead>
                          <TableHead className="text-[9px] font-black uppercase tracking-widest py-3 text-slate-500">Método</TableHead>
                          <TableHead className="text-[9px] font-black uppercase tracking-widest py-3 text-slate-500">Referencia</TableHead>
                          <TableHead className="text-[9px] font-black uppercase tracking-widest py-3 pr-4 text-right text-slate-500">Monto</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagos.map((pago, idx) => (
                          <TableRow key={pago.id} className="text-sm border-t border-slate-100">
                            <TableCell className="pl-4 py-3 text-slate-400 text-xs font-bold">{idx + 1}</TableCell>
                            <TableCell className="py-3 font-medium text-slate-700">{formatDate(pago.fecha)}</TableCell>
                            <TableCell className="py-3">
                              <Badge variant="secondary" className="flex items-center gap-1 w-fit text-[9px] font-bold uppercase">
                                <MetodoPagoIcon metodo={pago.metodoPago} />
                                {pago.metodoPago}
                              </Badge>
                            </TableCell>
                            <TableCell className="py-3 text-slate-400 text-xs max-w-[100px] truncate">{pago.referencia || '—'}</TableCell>
                            <TableCell className="pr-4 py-3 text-right font-black text-slate-900">{formatCurrency(pago.monto)}</TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="bg-slate-50 border-t-2 border-slate-200">
                          <TableCell colSpan={4} className="pl-4 py-3 text-xs font-black uppercase text-slate-500 tracking-wide">Total Abonado</TableCell>
                          <TableCell className="pr-4 py-3 text-right font-black text-slate-900 text-base">{formatCurrency(effectiveTotalPagado)}</TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>

              <Separator />

              {/* Custom footer from company settings */}
              {customFooter && (
                <div className="text-center p-3 rounded-xl bg-slate-50 border border-slate-100 text-[10px] text-slate-600 whitespace-pre-line">
                  {customFooter}
                </div>
              )}

              {/* Footer note */}
              <div className="text-center space-y-1 pb-2">
                <p className="text-[10px] text-slate-400 font-medium">
                  Documento generado por <strong>{companyName}</strong> · {new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })}
                </p>
                <p className="text-[9px] text-slate-300">
                  Presupuesto #{presupuesto.numero || presupuesto.id.slice(-6).toUpperCase()} · Este documento tiene validez como comprobante de pago.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          PAGES 2–3 — LEGAL CONTRACT
      ══════════════════════════════════════════════════════════════ */}
      {showContrato && (
      <div className="print:break-before-page">
        {datosFaltantesContrato.length > 0 && (
          <div className="max-w-2xl mx-auto my-6 px-4 print:hidden">
            <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-red-900 shadow-md flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-black text-sm uppercase tracking-tight text-red-800">
                  Faltan datos obligatorios antes de imprimir:
                </p>
                <ul className="list-disc list-inside text-xs font-bold space-y-0.5 text-red-700">
                  {datosFaltantesContrato.map((dato, i) => (
                    <li key={i}>{dato}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-red-600 pt-1">
                  Completá los datos del cliente o la fecha del evento para que el contrato salga completo.
                </p>
              </div>
            </div>
          </div>
        )}
        <div className="max-w-2xl mx-auto py-8 px-4 print:p-0 print:py-0 print:max-w-none">
          <div className="bg-white rounded-3xl print:rounded-none shadow-2xl print:shadow-none overflow-hidden">

            {/* Contract header bar */}
            <div className="bg-slate-800 px-8 py-5 print:px-6 print:py-4 flex justify-between items-center gap-4">
              <div className="flex items-center gap-4">
                {logoUrl ? (
                  <div className="w-10 h-10 relative shrink-0 bg-white/10 rounded-lg overflow-hidden">
                    <Image src={logoUrl} alt="Logo" fill className="object-contain p-1" />
                  </div>
                ) : (
                  <div className="w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center shrink-0">
                    <span className="text-xs font-black uppercase text-white">AK</span>
                  </div>
                )}
                <div className="text-white">
                  <p className="font-black uppercase tracking-tight text-sm">{companyName}</p>
                  <p className="text-[9px] opacity-60">RUT: 220372680019</p>
                </div>
              </div>
              <div className="text-right text-white">
                <p className="text-[9px] font-black uppercase tracking-widest opacity-60">Anexo Legal</p>
                <p className="text-sm font-black uppercase tracking-tight">Contrato de Servicios</p>
                <p className="text-[9px] opacity-50 mt-0.5">Cliente: {overriddenNombre}</p>
                <p className="text-[9px] opacity-50">Salón: {overriddenSalon}</p>
                {isClubUruguayDoc && <p className="text-[9px] font-bold mt-0.5">Lugar: Club Uruguay</p>}
              </div>
            </div>

            {/* Contract body */}
            <div className="px-8 py-6 print:px-8 print:py-4">
              {/* Title */}
              <h2 className="text-center text-sm font-black uppercase tracking-wide text-slate-900 mb-4 pb-3 border-b-2 border-slate-200">
                CONTRATO DE PRESTACIÓN DE SERVICIOS PARA EVENTOS
              </h2>

              {/* Intro paragraph */}
              <p className="text-[10px] print:text-[9pt] leading-relaxed text-slate-600 mb-3 text-justify">
                {contractIntro.split(/(_{3,})/g).map((part, idx) =>
                  /^_{3,}$/.test(part) ? (
                    <span key={idx} className="text-red-600 bg-red-100 font-bold px-1 rounded print:text-inherit print:bg-transparent print:p-0 print:font-normal">
                      [Falta dato: {part}]
                    </span>
                  ) : (
                    part
                  )
                )}
              </p>
              <p className="text-[10px] print:text-[9pt] leading-relaxed text-slate-600 mb-3 text-justify">
                Fecha y hora del evento: <strong>{formatDate(overriddenFecha)}{eventStartTime ? ` a las ${eventStartTime}` : ''}</strong>.
              </p>

              {/* Clauses */}
              <div className="space-y-0">
                {contractClauses.map((clause, idx) => (
                  <div key={idx} className={`py-2 ${idx < contractClauses.length - 1 ? 'border-b border-slate-200' : ''}`}>
                    <h3 className="font-black text-slate-900 text-[10px] uppercase tracking-wider mb-0.5">
                      {clause.title}
                    </h3>
                    <p className="text-[10px] print:text-[9pt] leading-relaxed text-slate-600 text-justify">
                      {clause.content.split(/(al primer tercio del plazo|a la mitad del plazo|_{3,})/g).map((part, pIdx) =>
                        part === 'al primer tercio del plazo' || part === 'a la mitad del plazo' ? (
                          <span key={pIdx} className="text-red-600 bg-red-100 font-bold px-1 rounded print:text-inherit print:bg-transparent print:p-0 print:font-normal">
                            [Sin fecha: {part}]
                          </span>
                        ) : /^_{3,}$/.test(part) ? (
                          <span key={pIdx} className="text-red-600 bg-red-100 font-bold px-1 rounded print:text-inherit print:bg-transparent print:p-0 print:font-normal">
                            [Falta dato: {part}]
                          </span>
                        ) : (
                          part
                        )
                      )}
                    </p>
                  </div>
                ))}
              </div>

              {/* Signature block — always shown at bottom of contract */}
              <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-2 gap-8">
                <div>
                  <div className="border-b border-slate-400 h-12" />
                  <p className="text-[9px] font-black uppercase text-slate-500 mt-1 text-center tracking-wider">
                    {contractSettings?.companySignerRole || 'POR AK PRODUCCIONES EVENTOS'}
                  </p>
                  <p className="text-[9px] text-slate-400 text-center">{contractSettings?.companySignerName || 'Tec. Alexander Knuth'}</p>
                </div>
                <div>
                  <div className="border-b border-slate-400 h-12" />
                  <p className="text-[9px] font-black uppercase text-slate-500 mt-1 text-center tracking-wider">
                    EL CLIENTE
                  </p>
                  <p className="text-[9px] text-slate-400 text-center">{overriddenNombre}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ── Print styles ─────────────────────────────────────────────── */}
      <style jsx global>{`
        @media print {
          header, footer, button, .sidebar, .no-print,
          .notifications-hub, .sidebar-inset > header, aside, nav {
            display: none !important;
          }
          body {
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
            font-size: 10pt;
            color: #1e293b;
          }
          .shadow-xl, .shadow-2xl, .shadow-lg, .shadow-md {
            box-shadow: none !important;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .max-w-2xl {
            max-width: 100% !important;
            margin: 0 !important;
          }
          section { page-break-inside: avoid; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #e2e8f0; }
          @page {
            size: A4 portrait;
            margin: 1.2cm 1.5cm;
          }
        }
      `}</style>
    </div>
  );
}

/**
 * El dia del evento como se escribio, sin que la zona horaria lo mueva.
 *
 * **Por que.** `new Date('2026-10-10').toLocaleDateString(...)` entiende el dia suelto como
 * medianoche de Greenwich y en Uruguay lo muestra **un dia antes**. Eso salia impreso en el
 * recibo y en el contrato de sena: el papel que firma el cliente con la fecha de su fiesta
 * corrida un dia. Lo reporto el barrido del 22 de setiembre de 2026.
 */
function diaDelEventoParaElPapel(valor: string): string {
  const dia = diaCalendario(valor);
  if (!dia) return '___________________';
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}

export default function ReciboContratoPage() {
  const params = useParams<{ id: string }>();
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center h-screen">
          <Loader2 className="w-12 h-12 animate-spin text-primary" />
        </div>
      }
    >
      <ReciboContratoContent params={params} />
    </Suspense>
  );
}
