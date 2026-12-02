'use client';
import { volverAlPortal } from '@/lib/portal/volver-al-portal';
import { AvisoDeDatos } from '@/components/legal/AvisoDeDatos';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, FileSignature, CheckCircle2, ShieldCheck, Info, AlertTriangle, User, Building2, Calendar, DollarSign, Star, Clock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { signContractDigitally, getContractSigningSummary } from '@/app/actions/fiesta-actual';
import { getFiestaForPortalSession, getClientPromotionalPhotoConsent, setClientPromotionalPhotoConsent } from '@/app/actions/fiesta/portal.actions';
import { getCompanyInfoPublica } from '@/app/actions/settings';
import { esSesionDelAuditor } from '@/app/actions/sesion';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import type { CompanyInfo } from '@/types/settings';
import { Separator } from '@/components/ui/separator';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { hoyEnUruguay, cn } from '@/lib/utils';
import NextImage from 'next/image';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';

/** sha256 en hexadecimal, igual que la huella que guarda el servidor en la constancia. */
async function huellaDelTexto(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto);
  const resumen = await crypto.subtle.digest('SHA-256', datos);
  return Array.from(new Uint8Array(resumen)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

import { diaCalendario } from '@/lib/reportes/rango-de-dias';

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(amount);
}

function formatDate(iso?: string) {
  if (!iso) return '—';
  const dia = diaCalendario(iso);
  if (!dia) return '—';
  const [anio, mes, d] = dia.split('-').map(Number);
  if (!anio || !mes || !d) return '—';
  const fecha = new Date(anio, mes - 1, d);
  if (Number.isNaN(fecha.getTime())) return '—';
  return fecha.toLocaleDateString('es-UY', { day: '2-digit', month: 'long', year: 'numeric' });
}

export default function ClientContractPage() {
  const params = useParams<{ fiestaId: string }>();
  const fiestaId = params.fiestaId;
  const { toast } = useToast();

  const [fiesta, setFiesta] = useState<FiestaEnPlanificacion | null>(null);
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [esSoloLectura, setEsSoloLectura] = useState(false);
  const [isSigning, setIsSaving] = useState(false);
  const [signerFullName, setSignerFullName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPlanPagos, setAcceptedPlanPagos] = useState(false);
  const [photoConsent, setPhotoConsent] = useState<boolean | null>(null);
  const [savingPhotoConsent, setSavingPhotoConsent] = useState(false);
  const [summary, setSummary] = useState<{
    nombreEvento: string;
    clienteNombre: string;
    salon: string;
    fechaEvento: string;
    totalEstimado: number;
    senia: number;
    saldo: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const [data, companyData, summaryData, soloLectura] = await Promise.all([
          getFiestaForPortalSession(fiestaId),
          getCompanyInfoPublica(),
          getContractSigningSummary(fiestaId).catch(() => ({ success: false, summary: undefined })),
          esSesionDelAuditor().catch(() => false),
      ]);
      setFiesta(data);
      setEsSoloLectura(soloLectura);
      setCompanyInfo(companyData);
      if (summaryData && 'summary' in summaryData && summaryData.summary) {
        setSummary(summaryData.summary);
      }
    } catch (e) {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [fiestaId]);

  const cargarPermisoFotos = useCallback(async () => {
    setPhotoConsent(null);
    try {
      const permiso = await getClientPromotionalPhotoConsent(fiestaId);
      if (typeof permiso?.authorized !== 'boolean') return;
      setPhotoConsent(permiso.authorized);
    } catch {
      // El permiso de fotos no debe impedir leer o firmar el contrato.
    }
  }, [fiestaId]);

  const togglePhotoConsent = async () => {
    if (photoConsent === null) return;
    setSavingPhotoConsent(true);
    try {
      const result = await setClientPromotionalPhotoConsent(fiestaId, !photoConsent);
      if (!result.success) throw new Error(result.error || 'No se pudo guardar tu decisión.');
      setPhotoConsent(!photoConsent);
      toast({
        title: !photoConsent ? 'Autorización registrada' : 'Autorización revocada',
        description: !photoConsent
          ? 'AK puede usar fotos de esta fiesta con fines promocionales. Podés revocar este permiso cuando quieras.'
          : 'Las fotos de esta fiesta dejarán de usarse en nuevos mensajes promocionales.',
      });
    } catch (error) {
      toast({ title: 'No se pudo guardar', description: error instanceof Error ? error.message : 'Intentá nuevamente.', variant: 'destructive' });
    } finally {
      setSavingPhotoConsent(false);
    }
  };

  useEffect(() => {
    loadData();
    cargarPermisoFotos();
  }, [loadData, cargarPermisoFotos]);

  const handleSign = async () => {
    if (!signerFullName.trim()) {
      toast({
        title: "Tu nombre completo es obligatorio",
        description: "Por favor ingresá tu nombre completo para dejar constancia de la firma.",
        variant: "destructive",
      });
      return;
    }
    if (!acceptedTerms || !fiesta) return;
    const planPagos = fiesta.contratoDatos?.planPagos;
    if (planPagos?.activo && !acceptedPlanPagos) return;

    setIsSaving(true);
    try {
        // La huella del texto que el cliente tiene en pantalla: si el contrato cambió después de que lo
        // abrió, el servidor no le atribuye la versión nueva (Codex 240, C4).
        const huellaVista = await huellaDelTexto(fiesta.contratoServicioTexto || '');
        const result = await signContractDigitally(fiestaId, signerFullName.trim(), acceptedPlanPagos, huellaVista);
        if (result.success) {
            if (result.yaEstabaFirmado) {
                toast({
                    title: "Este contrato ya figura firmado",
                    description: "Ya teníamos registrada una firma vigente para este evento.",
                });
            } else {
                toast({ title: "¡Constancia Registrada!", description: "Se ha registrado tu firma digital como constancia en el portal." });
            }
            await loadData();
        } else throw new Error(result.error);
    } catch (e: any) {
        toast({ title: "No pudimos registrar tu firma", description: e?.message || "Intentá nuevamente. Si el problema continúa, contactá a tu organizador.", variant: "destructive" });
    } finally {
        setIsSaving(false);
    }
  };

  const datosFaltantesContrato = useMemo(() => {
    if (!fiesta?.contratoServicioTexto) return [];
    const text = fiesta.contratoServicioTexto;
    const faltantes: string[] = [];
    if (/\{\{CLIENTE_CI\}\}|C\.I\.\s*_{3,}/i.test(text)) faltantes.push('Cédula de identidad del cliente');
    if (/\{\{CLIENTE_DOMICILIO\}\}|\{\{CLIENTE_DIRECCION\}\}|domicilio\s*(?:en)?\s*_{3,}/i.test(text)) faltantes.push('Domicilio del cliente');
    if (/\{\{CLIENTE_TELEFONO\}\}|teléfono\s*_{3,}/i.test(text)) faltantes.push('Teléfono del cliente');
    if (text.includes('al primer tercio del plazo') || /\{\{HITO_30\}\}/i.test(text)) {
      faltantes.push('Fecha del hito 30% (sin fecha programada)');
    }
    if (text.includes('a la mitad del plazo') || /\{\{HITO_50\}\}/i.test(text)) {
      faltantes.push('Fecha del hito 50% (sin fecha programada)');
    }
    return faltantes;
  }, [fiesta?.contratoServicioTexto]);

  if (isLoading) {
    return <div className="flex h-screen flex-col items-center justify-center gap-4" role="status" aria-live="polite"><Loader2 className="h-12 w-12 animate-spin text-primary" /><p className="text-sm font-medium text-slate-600">Estamos preparando tu contrato.</p></div>;
  }

  if (loadError) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4"><Card className="max-w-md text-center"><CardHeader><AlertTriangle className="mx-auto h-12 w-12 text-amber-500" /><CardTitle>No pudimos cargar tu contrato</CardTitle><CardDescription>Intentá nuevamente. Si el problema continúa, contactá a tu organizador.</CardDescription></CardHeader><CardFooter className="justify-center"><Button onClick={loadData}>Reintentar</Button>  <div className="w-full pt-2 text-center"><AvisoDeDatos para="cliente" /></div>
</CardFooter></Card></div>;
  }

  if (!fiesta || !fiesta.contratoServicioTexto) {
      return (
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
              <Card className="max-w-md text-center">
                  <CardHeader>
                      <AlertTriangle className="w-12 h-12 mx-auto text-amber-500"/>
                      <CardTitle>Todavía no hay contrato para esta fiesta</CardTitle>
                      <CardDescription>El contrato aún no ha sido redactado por el organizador.</CardDescription>
                  </CardHeader>
                  <CardFooter className="justify-center">
                      <Button asChild variant="outline"><Link href={`/portal?fiestaId=${fiestaId}`} onClick={volverAlPortal}>Volver al Portal</Link></Button>
                  </CardFooter>
              </Card>
          </div>
      )
  }

  // La firma del portal es una constancia (la reserva sale del papel), pero ya firmado no se
  // le vuelve a ofrecer firmar.
  const constancia = fiesta.firmaDigitalConstancia;
  const firma = fiesta.contratoFirmaInfo?.isSigned || !constancia
    ? fiesta.contratoFirmaInfo
    // `signedBy` va: sin él la constancia decía "Firmado Digitalmente" sin el nombre del titular
    // (Codex, auditoría 83, CT83-NOMBRE). La IP no se muestra.
    : { isSigned: true, method: 'digital' as const, signedAt: constancia.signedAt, signedBy: constancia.signedBy, ip: constancia.ip };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
        <div className="max-w-4xl mx-auto space-y-8">
            <header className="cabecera-documento flex justify-between items-center">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-primary rounded-2xl shadow-xl shadow-primary/20 text-white">
                        <FileSignature className="w-6 h-6"/>
                    </div>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-lg sm:text-2xl leading-snug font-black text-slate-900 font-headline uppercase tracking-tight">Contrato de Servicio</h1>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest truncate">Revisión y Firma Digital</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                  <BotonComoFunciona clave="contrato-y-pagos" />
                  <Button asChild variant="ghost" size="icon" className="rounded-full"><Link href={`/portal?fiestaId=${fiestaId}`} onClick={volverAlPortal}><ArrowLeft className="w-5 h-5"/></Link></Button>
                </div>
            </header>

            {firma?.isSigned && (
                <div className="bg-emerald-600 text-white p-6 rounded-3xl shadow-xl flex items-center gap-4 animate-in fade-in zoom-in duration-500">
                    <div className="p-3 bg-white/20 rounded-2xl">
                        <ShieldCheck className="w-8 h-8 text-white"/>
                    </div>
                    <div>
                        <p className="font-black uppercase tracking-widest text-xs">
                          {fiesta.contratoFirmaInfo?.isSigned ? 'Contrato Físico Registrado' : 'Constancia de Firma'}
                        </p>
                        <p className="text-sm opacity-90 mt-0.5">
                            {fiesta.contratoFirmaInfo?.isSigned
                                ? `Contrato físico registrado el ${new Date(fiesta.contratoFirmaInfo.signedAt!).toLocaleDateString('es-UY')}.`
                                : `Firmaste el contrato el ${new Date(constancia!.signedAt).toLocaleDateString('es-UY')}. Para confirmar tu reserva falta firmar el contrato en papel con AK.`
                            }
                        </p>
                    </div>
                </div>
            )}

            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="text-base">Uso promocional de fotos</CardTitle>
                <CardDescription>Esta decisión es independiente del contrato y no cambia el precio ni los servicios.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">
                  {photoConsent === null ? 'No se pudo verificar el permiso de fotos. Tu contrato sigue disponible.' : photoConsent
                    ? 'Autorización vigente para usar fotos de esta fiesta en materiales promocionales.'
                    : 'No hay autorización vigente para usar fotos de esta fiesta.'}
                </p>
                <Button variant={photoConsent ? 'outline' : 'default'} disabled={savingPhotoConsent || esSoloLectura} onClick={photoConsent === null ? cargarPermisoFotos : togglePhotoConsent}>
                  {savingPhotoConsent && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {photoConsent === null ? 'Reintentar permiso' : photoConsent ? 'Revocar autorización' : 'Autorizar fotos'}
                </Button>
              </CardContent>
            </Card>

            {/* ── Resumen pre-firma ──────────────────────────── */}
            {!firma?.isSigned && summary && (
              <Card className="border-blue-100 bg-blue-50/50">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base font-black text-blue-800">
                    <Info className="w-5 h-5 text-blue-600" /> Resumen del Contrato
                  </CardTitle>
                  <CardDescription className="text-blue-600 text-xs">Revisá los detalles antes de firmar.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid sm:grid-cols-2 gap-3 text-sm">
                    <div className="flex items-start gap-2 p-3 bg-white rounded-xl border border-blue-100">
                      <User className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Evento</p>
                        <p className="font-semibold text-slate-800">{summary.nombreEvento}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-3 bg-white rounded-xl border border-blue-100">
                      <Building2 className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Salón</p>
                        <p className="font-semibold text-slate-800">{summary.salon}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-3 bg-white rounded-xl border border-blue-100">
                      <Calendar className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Fecha del Evento</p>
                        <p className="font-semibold text-slate-800">{formatDate(summary.fechaEvento)}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-3 bg-white rounded-xl border border-blue-100">
                      <DollarSign className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Monto Total</p>
                        <p className="font-semibold text-slate-800">{summary.totalEstimado > 0 ? formatCurrency(summary.totalEstimado) : 'A definir'}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-3 bg-amber-50 rounded-xl border border-amber-100">
                      <DollarSign className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Seña al Firmar</p>
                        <p className="font-black text-amber-700">{formatCurrency(summary.senia)}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 p-3 bg-white rounded-xl border border-blue-100">
                      <DollarSign className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide">Saldo Restante</p>
                        <p className="font-semibold text-slate-800">{summary.saldo > 0 ? formatCurrency(summary.saldo) : '—'}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border-none shadow-2xl rounded-[2.5rem] overflow-hidden bg-white">
                <CardHeader className="bg-slate-50/50 p-8 border-b border-slate-100">
                    <CardTitle className="text-lg font-black uppercase tracking-widest text-slate-800">Términos y Condiciones</CardTitle>
                    <CardDescription>Por favor, lee atentamente el contrato antes de proceder con la firma.</CardDescription>
                </CardHeader>
                <CardContent className="p-8 md:p-12">
                    <div className="prose prose-slate max-w-none text-slate-700 leading-relaxed font-serif whitespace-pre-wrap text-base md:text-lg">
                        {fiesta.contratoServicioTexto}
                    </div>

                    <div className="mt-20 grid grid-cols-2 gap-10 sm:gap-20 text-center">
                        <div className="border-t border-slate-200 pt-4 relative">
                            {companyInfo?.signatureUrl && (
                                <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-32 h-16">
                                    <NextImage src={companyInfo.signatureUrl} alt="Firma Empresa" layout="fill" objectFit="contain" />
                                </div>
                            )}
                            <p className="font-black text-sm uppercase tracking-tighter text-slate-900">Tec. Alexander Knuth</p>
                            <p className="text-[10px] text-slate-400 font-sans uppercase tracking-widest">Por la Empresa</p>
                        </div>
                        <div className="border-t border-slate-200 pt-4 flex flex-col items-center">
                            {firma?.method === 'digital' && (
                                <div className="mb-2 text-primary rotate-[-5deg]">
                                    <p className="font-dancing text-3xl font-bold opacity-80">{firma.signedBy}</p>
                                    <p className="text-[8px] font-sans font-black uppercase tracking-tighter -mt-1">Firmado Digitalmente</p>
                                </div>
                            )}
                            <p className="font-black text-sm uppercase tracking-tighter text-slate-900">EL CLIENTE</p>
                            <p className="text-[10px] text-slate-400 font-sans uppercase tracking-widest">Firma del Titular</p>
                        </div>
                    </div>
                </CardContent>

                {!firma?.isSigned && (
                    <CardFooter className="bg-slate-50 p-8 flex flex-col gap-6 border-t border-slate-100">

                        {/* ── Plan de Pagos ── */}
                        {fiesta.contratoDatos?.planPagos?.activo && (() => {
                          const plan = fiesta.contratoDatos!.planPagos!;
                          const formatMoney = (n: number) =>
                            new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(n);
                          const formatFecha = (iso: string) =>
                            new Date(iso).toLocaleDateString('es-UY', { day: '2-digit', month: 'long', year: 'numeric' });
                          return (
                            <div className="w-full space-y-4">
                              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 space-y-4">
                                <div className="flex items-center gap-2">
                                  <div className="p-2 bg-blue-100 rounded-xl">
                                    <Star className="w-4 h-4 text-blue-600" />
                                  </div>
                                  <div>
                                    <p className="font-black text-sm text-blue-800">Plan de Pagos del Contrato</p>
                                    <p className="text-[11px] text-blue-600">Al firmar, te comprometés a cumplir con este plan.</p>
                                  </div>
                                </div>
                                <div className="grid sm:grid-cols-2 gap-2 text-xs">
                                  <div className="bg-white rounded-xl p-3 border border-blue-100">
                                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Pago mínimo cada 3 meses</p>
                                    <p className="font-bold text-slate-800 mt-0.5">{formatMoney(plan.pagoMinimoTrimestral)}</p>
                                  </div>
                                  <div className="bg-white rounded-xl p-3 border border-amber-100 bg-amber-50">
                                    <p className="text-[10px] font-black uppercase text-amber-500 tracking-wider">Antes del {formatFecha(plan.fechaLimite30Porciento)}</p>
                                    <p className="font-black text-amber-700 mt-0.5">{formatMoney(plan.montoObjetivo30Porciento)} ({plan.porcentajeMinimoAntesFecha}% del total)</p>
                                  </div>
                                </div>
                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Cuotas programadas</p>
                                  {plan.cuotas.map(cuota => (
                                    <div
                                      key={cuota.id}
                                      className={cn(
                                        'flex items-center justify-between text-xs p-2.5 rounded-xl border',
                                        cuota.esCuotaClave ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-100',
                                      )}
                                    >
                                      <div className="flex items-center gap-2">
                                        {cuota.esCuotaClave
                                          ? <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                          : <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        }
                                        <span className={cn('font-semibold', cuota.esCuotaClave ? 'text-amber-800' : 'text-slate-700')}>
                                          {cuota.descripcion}
                                        </span>
                                      </div>
                                      <div className="text-right shrink-0 ml-2">
                                        <p className={cn('font-bold text-[11px]', cuota.esCuotaClave ? 'text-amber-700' : 'text-slate-600')}>
                                          {cuota.esCuotaClave
                                            ? formatMoney(cuota.montoObjetivo ?? plan.montoObjetivo30Porciento)
                                            : `mín. ${formatMoney(cuota.montoMinimo)}`
                                          }
                                        </p>
                                        <p className="text-[10px] text-slate-400">
                                          {formatFecha(cuota.fechaVencimiento)}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                                  <p className="font-bold">⚠️ Importante:</p>
                                  <p className="mt-0.5">El {plan.porcentajeMinimoAntesFecha}% acumulado funciona como caución: si cancelás el evento antes de completarlo, ese monto queda retenido como penalidad.</p>
                                </div>
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-500 leading-relaxed">
                                  ℹ️ Los montos de las cuotas están fijados al precio vigente a la fecha de firma. El saldo final puede estar sujeto al ajuste anual del 15% pactado en la Cláusula 2 del contrato.
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Bloque para dejar constancia digital */}
                        {esSoloLectura ? (
                          <div className="flex items-center gap-3 p-6 bg-slate-50 border border-slate-200 rounded-3xl w-full text-slate-600">
                            <ShieldCheck className="w-5 h-5 text-slate-500 shrink-0" />
                            <div>
                              <h3 className="font-bold text-slate-800 text-sm">Sesión de sólo lectura</h3>
                              <p className="text-xs text-slate-500">Acceso de auditor: podés consultar el contrato pero no firmar digitalmente.</p>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-4 p-6 bg-slate-50 border border-slate-200 rounded-3xl w-full text-left">
                            <div className="flex items-center gap-3">
                              <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                                <FileSignature className="w-5 h-5" />
                              </div>
                              <div>
                                <h3 className="font-black text-slate-900 uppercase text-xs tracking-wider">Firma Digital (Constancia de Aceptación)</h3>
                                <p className="text-xs text-slate-500">Dejá constancia de haber leído y aceptado el contrato en el portal.</p>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <Label htmlFor="input-nombre-firmante" className="text-xs font-bold text-slate-700">
                                Tu nombre completo <span className="text-red-500">*</span>
                              </Label>
                              <Input
                                id="input-nombre-firmante"
                                placeholder="Escribí tu nombre y apellido completo..."
                                value={signerFullName}
                                onChange={(e) => setSignerFullName(e.target.value)}
                                className="bg-white text-sm"
                              />
                            </div>

                            <div className="flex items-start space-x-2 pt-1">
                              <Checkbox
                                id="acceptedTerms"
                                checked={acceptedTerms}
                                onCheckedChange={(checked) => setAcceptedTerms(checked as boolean)}
                              />
                              <label
                                htmlFor="acceptedTerms"
                                className="text-xs font-medium leading-relaxed text-slate-700 cursor-pointer"
                              >
                                He leído y acepto los Términos y Condiciones del Contrato de Servicio.
                              </label>
                            </div>

                            {fiesta.contratoDatos?.planPagos?.activo && (
                              <div className="flex items-start space-x-2">
                                <Checkbox
                                  id="acceptedPlanPagos"
                                  checked={acceptedPlanPagos}
                                  onCheckedChange={(checked) => setAcceptedPlanPagos(checked as boolean)}
                                />
                                <label
                                  htmlFor="acceptedPlanPagos"
                                  className="text-xs font-medium leading-relaxed text-slate-700 cursor-pointer"
                                >
                                  Acepto el Plan de Pagos programado y las condiciones de caución.
                                </label>
                              </div>
                            )}

                            <Button
                              onClick={handleSign}
                              disabled={isSigning || !signerFullName.trim() || !acceptedTerms || (fiesta.contratoDatos?.planPagos?.activo && !acceptedPlanPagos)}
                              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold h-12 rounded-xl shadow-md"
                            >
                              {isSigning ? (
                                <>
                                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Registrando firma...
                                </>
                              ) : (
                                <>
                                  <FileSignature className="w-4 h-4 mr-2" /> Dejar Constancia de Firma Digital
                                </>
                              )}
                            </Button>
                          </div>
                        )}

                        <div className="flex flex-col items-center gap-4 p-6 bg-amber-50 border border-amber-200 rounded-3xl w-full text-center">
                            <AlertTriangle className="w-8 h-8 text-amber-600"/>
                            <div>
                                <h3 className="font-black text-amber-800 uppercase text-xs tracking-wider">Firma Física Requerida</h3>
                                <p className="text-sm text-amber-700 mt-1">Este contrato debe ser firmado físicamente. Por favor descárguelo o imprímalo, fírmelo y entréguelo al organizador. Una vez escaneado y registrado por el administrador, su validez aparecerá reflejada en este portal.</p>
                            </div>
                            {datosFaltantesContrato.length > 0 && (
                                <div className="w-full text-left p-3.5 bg-red-50 border-2 border-red-500 rounded-2xl text-red-900 space-y-1 print:hidden">
                                    <p className="text-xs font-black uppercase tracking-tight text-red-800 flex items-center gap-1.5">
                                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                                        Atención: faltan datos obligatorios antes de imprimir
                                    </p>
                                    <ul className="list-disc list-inside text-xs text-red-700 font-bold space-y-0.5 pl-1">
                                        {datosFaltantesContrato.map((d: string, i: number) => (
                                            <li key={i}>{d}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <Button onClick={() => window.print()} size="lg" className="w-full h-auto min-h-14 py-3 whitespace-normal text-center leading-tight text-sm sm:text-base rounded-2xl font-black shadow-xl">
                                IMPRIMIR / DESCARGAR CONTRATO (PDF)
                            </Button>
                        </div>
                    </CardFooter>
                )}
                {/* Firmó la constancia digital pero falta el papel: el botón de imprimir sigue a la
                    mano (CT83-PAPEL). Antes se escondía junto con el formulario de firma. No confirma
                    la reserva: eso sale sólo del contrato en papel. */}
                {firma?.isSigned && !fiesta.contratoFirmaInfo?.isSigned && (
                    <CardFooter className="bg-slate-50 p-8 border-t border-slate-100 print:hidden">
                        <div className="flex flex-col items-center gap-4 p-6 bg-amber-50 border border-amber-200 rounded-3xl w-full text-center">
                            <AlertTriangle className="w-8 h-8 text-amber-600"/>
                            <div>
                                <h3 className="font-black text-amber-800 uppercase text-xs tracking-wider">Falta el contrato en papel</h3>
                                <p className="text-sm text-amber-700 mt-1">Imprimí el contrato, firmalo y entregáselo al organizador.</p>
                            </div>
                            {datosFaltantesContrato.length > 0 && (
                                <div className="w-full text-left p-3.5 bg-red-50 border-2 border-red-500 rounded-2xl text-red-900 space-y-1 print:hidden">
                                    <p className="text-xs font-black uppercase tracking-tight text-red-800 flex items-center gap-1.5">
                                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                                        Atención: faltan datos obligatorios antes de imprimir
                                    </p>
                                    <ul className="list-disc list-inside text-xs text-red-700 font-bold space-y-0.5 pl-1">
                                        {datosFaltantesContrato.map((d: string, i: number) => (
                                            <li key={i}>{d}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <Button onClick={() => window.print()} size="lg" className="w-full h-auto min-h-14 py-3 whitespace-normal text-center leading-tight text-sm sm:text-base rounded-2xl font-black shadow-xl">
                                IMPRIMIR / DESCARGAR CONTRATO (PDF)
                            </Button>
                        </div>
                    </CardFooter>
                )}
            </Card>
        </div>
    </div>
  );
}

