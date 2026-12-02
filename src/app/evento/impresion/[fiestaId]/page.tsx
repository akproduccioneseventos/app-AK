'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { soloAprobados, esAprobadoParaMostrar } from '@/lib/social-fiesta/visibilidad';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Printer, RefreshCw, Loader2, ToggleLeft, ToggleRight, CheckCircle, Check, Slash, AlertCircle, Volume2 } from 'lucide-react';
import { getSocialPosts, getMobilePrintQueueForStation, updateMobilePrintStatus } from '@/app/actions/social-gallery';
import { getFiestaById } from '@/app/actions/fiesta/fiesta.actions';
import { puedeImprimir } from '@/lib/social-fiesta/limite-de-impresion';
import type { MobilePrintRequest } from '@/lib/social-fiesta/cola-impresion';
import type { SocialGalleryPost } from '@/types/social-gallery';
import type { FiestaEnPlanificacion } from '@/types/fiesta';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { ReconnectingIndicator } from '@/components/entretenimiento/ReconnectingIndicator';
import NextImage from 'next/image';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { usePantallaPrendida } from '@/hooks/use-pantalla-prendida';
import { formatearFechaEvento } from '@/lib/fechas/formato-fecha-evento';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';
import { AuthGuard } from '@/components/auth-guard';

const REFRESH_INTERVAL_MS = 3000;

function isVideoPost(post: SocialGalleryPost) {
  return post.mediaType === 'video' || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(post.imageUrl);
}

export default function PrintStationPage() {
  return (
    <AuthGuard>
      <PrintStationContent />
    </AuthGuard>
  );
}

function PrintStationContent() {
  usePantallaPrendida();
  const params = useParams();
  const router = useRouter();
  const fiestaId = params.fiestaId as string;
  const { toast } = useToast();

  const [fiesta, setFiesta] = useState<FiestaEnPlanificacion | null>(null);
  const [posts, setPosts] = useState<SocialGalleryPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [disconnectedSince, setDisconnectedSince] = useState<Date | null>(null);
  const [autoPrint, setAutoPrint] = useState(false);
  const [printedIds, setPrintedIds] = useState<Set<string>>(new Set());
  const [printPost, setPrintPost] = useState<SocialGalleryPost | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [pendingPrintConfirmation, setPendingPrintConfirmation] = useState<SocialGalleryPost | null>(null);
  const [pendingMobileRequestId, setPendingMobileRequestId] = useState<string | null>(null);
  const printImgRef = useRef<HTMLImageElement | null>(null);
  const [mobileQueue, setMobileQueue] = useState<MobilePrintRequest[]>([]);
  const [calledTicket, setCalledTicket] = useState<MobilePrintRequest | null>(null);

  // Load printed IDs from localStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = localStorage.getItem(`printed_${fiestaId}`);
    if (stored) {
      try {
        setPrintedIds(new Set(JSON.parse(stored)));
      } catch (_) {}
    }
  }, [fiestaId]);

  const loadData = useCallback(async (showIndicator = true) => {
    if (showIndicator) setLoading(true);
    try {
      const [fiestaData, socialPosts, mobileRes] = await Promise.all([
        getFiestaById(fiestaId),
        getSocialPosts(fiestaId),
        getMobilePrintQueueForStation(fiestaId).catch(() => ({ success: false, queue: [] as MobilePrintRequest[] })),
      ]);
      setFiesta(fiestaData);
      if (mobileRes.success) {
        setMobileQueue(mobileRes.queue);
      }

      // Keep only approved image posts (we cannot print videos directly)
      const approvedImages = socialPosts.filter(
        p => esAprobadoParaMostrar(p) && !isVideoPost(p)
      );
      setPosts(approvedImages);
      setHasError(false);
      setDisconnectedSince(null);
    } catch {
      setHasError(true);
      setDisconnectedSince(prev => prev || new Date());
    } finally {
      if (showIndicator) setLoading(false);
    }
  }, [fiestaId]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => loadData(false), REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [loadData]);

  const waitForImageToLoad = useCallback((imageUrl: string): Promise<void> => {
    if (!imageUrl || typeof window === 'undefined') return Promise.resolve();
    return new Promise((resolve) => {
      const domImg = printImgRef.current;
      if (domImg && domImg.src === imageUrl && domImg.complete && domImg.naturalWidth > 0) {
        resolve();
        return;
      }

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutId);
        resolve();
      };
      const timeoutId = setTimeout(done, 8000);

      const probe = new window.Image();
      probe.onload = done;
      probe.onerror = done;
      probe.src = imageUrl;
      if (probe.complete) {
        done();
      }
    });
  }, []);

  // Handle printing trigger
  const handlePrint = useCallback(async (
    post: SocialGalleryPost,
    retry = false,
    mobileRequestId: string | null = null,
  ) => {
    if (isPrinting || (pendingPrintConfirmation && !retry)) return;
    setIsPrinting(true);
    setPrintPost(post);
    setPendingMobileRequestId(mobileRequestId);

    await waitForImageToLoad(post.imageUrl);
    await new Promise<void>((resolve) => {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 50);
      }
    });

    if (typeof window !== 'undefined') {
      await new Promise<void>((resolve) => {
        let resolved = false;
        const finishPrint = () => {
          if (resolved) return;
          resolved = true;
          window.removeEventListener('afterprint', finishPrint);
          clearTimeout(fallbackTimer);
          resolve();
        };
        window.addEventListener('afterprint', finishPrint, { once: true });
        // Respaldo si el entorno no dispara afterprint tras cerrar window.print()
        const fallbackTimer = setTimeout(finishPrint, 300);
        try {
          window.print();
        } catch {
          finishPrint();
        }
      });
    }

    setIsPrinting(false);
    setPrintPost(null);
    setPendingPrintConfirmation(post);

    toast({
      title: 'Verifica la copia impresa',
      description: 'La foto seguira en la cola hasta que confirmes que salio correctamente.',
      duration: 2000,
    });
  }, [isPrinting, pendingPrintConfirmation, toast, waitForImageToLoad]);

  const confirmPrinted = async () => {
    if (!pendingPrintConfirmation) return;
    const post = pendingPrintConfirmation;
    const mobileId = pendingMobileRequestId;
    setPrintedIds(prev => {
      const next = new Set(prev);
      next.add(post.id);
      localStorage.setItem(`printed_${fiestaId}`, JSON.stringify(Array.from(next)));
      return next;
    });
    if (mobileId) {
      const res = await updateMobilePrintStatus(fiestaId, mobileId, 'printed').catch(() => ({ success: false, error: 'Error de red' }));
      if (!res.success) {
        toast({ title: 'No se pudo actualizar en el servidor', description: (res as any).error || 'Sincronización pendiente.', variant: 'destructive' });
      }
      setMobileQueue((prev) =>
        prev.map((m) => (m.id === mobileId ? { ...m, status: 'printed' } : m)),
      );
    }
    setPendingMobileRequestId(null);
    setPendingPrintConfirmation(null);
    toast({ title: 'Impresión confirmada', description: `Foto de ${post.authorName} completada.` });
  };

  const retryPrint = () => {
    const post = pendingPrintConfirmation;
    const mobileId = pendingMobileRequestId;
    setPendingPrintConfirmation(null);
    if (post) {
      void handlePrint(post, true, mobileId);
    }
  };

  const skipPrint = (postId: string) => {
    setPrintedIds(prev => {
      const next = new Set(prev);
      next.add(postId);
      if (typeof window !== 'undefined') {
        localStorage.setItem(`printed_${fiestaId}`, JSON.stringify(Array.from(next)));
      }
      return next;
    });
    toast({ title: 'Foto omitida de la cola' });
  };

  const resetQueue = () => {
    setPrintedIds(new Set());
    if (typeof window !== 'undefined') {
      localStorage.removeItem(`printed_${fiestaId}`);
    }
    toast({ title: 'Cola de impresión reiniciada' });
  };

  // Compute printed posts list
  const impresos = useMemo(() => {
    return posts.filter(p => printedIds.has(p.id));
  }, [posts, printedIds]);

  const maxImpresiones = fiesta?.socialGallerySettings?.maxImpresionesPorPersona ?? 2;
  const tieneMarcoImpresion =
    fiesta?.socialGallerySettings?.marcoEnImpresion === true ||
    (fiesta?.socialGallerySettings?.marcoEnImpresion !== false &&
      fiesta?.socialGallerySettings?.photoFrame === true);
  const logoUrl = (fiesta?.socialGallerySettings as any)?.brand?.logoUrl || (fiesta?.socialGallerySettings as any)?.templateSettings?.logoUrl || (fiesta?.socialGallerySettings as any)?.companyInfo?.logoUrl;
  const accentColor = fiesta?.socialGallerySettings?.accentColor || '#d97706';
  const eventName = fiesta?.configuracion?.nombreEvento || (fiesta as any)?.nombre || 'Fiesta AK';
  const eventDate = (fiesta as any)?.fecha || fiesta?.configuracion?.fechaEvento || (fiesta?.configuracion as any)?.fechaInicio || '';

  // Auto-Print Trigger effect
  useEffect(() => {
    if (!autoPrint || posts.length === 0 || isPrinting || pendingPrintConfirmation) return;

    // Find first unprinted post (newest approved first) that respects print limit
    const nextToPrint = [...posts]
      .reverse() // check oldest approved first so we print in order of upload
      .find(p => !printedIds.has(p.id) && puedeImprimir(p, impresos, maxImpresiones));

    if (nextToPrint) {
      handlePrint(nextToPrint);
    }
  }, [posts, autoPrint, printedIds, isPrinting, pendingPrintConfirmation, handlePrint, impresos, maxImpresiones]);

  // Compute pending queues count
  const pendingCount = useMemo(() => {
    return posts.filter(p => !printedIds.has(p.id) && puedeImprimir(p, impresos, maxImpresiones)).length;
  }, [posts, printedIds, impresos, maxImpresiones]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-zinc-950 flex flex-col items-center justify-center gap-4 text-white">
        <Loader2 className="w-10 h-10 animate-spin text-amber-400" />
        <p className="text-sm tracking-widest uppercase text-zinc-400">Iniciando Estación de Impresión...</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-zinc-950 text-white flex flex-col overflow-hidden select-none print:bg-white print:text-black">

      {/* 🖨️ PRINT TEMPLATE (Hidden from screen, visible only on @media print) */}
      <div id="print-area" className="hidden print:block print:absolute print:inset-0">
        {printPost && (
          <div className="w-full h-full flex flex-col items-center justify-between p-4 bg-white relative">
            <div
              className={`relative w-full ${tieneMarcoImpresion ? 'h-[82%] rounded-xl overflow-hidden border-4' : 'h-full'}`}
              style={tieneMarcoImpresion ? { borderColor: accentColor } : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={printImgRef}
                src={printPost.imageUrl}
                alt=""
                className="w-full h-full object-contain"
              />
            </div>
            {tieneMarcoImpresion && (
              <div data-testid="impresion-marco-evento" className="w-full border-t border-slate-200 pt-2 flex items-center justify-between px-2 text-slate-800 shrink-0">
                <div className="flex items-center gap-2">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="" className="h-8 max-w-[100px] object-contain" />
                  ) : null}
                  <div className="text-left">
                    <div className="font-bold tracking-wider uppercase text-xs">
                      {eventName}
                    </div>
                    {eventDate && (
                      <div className="text-[10px] text-slate-500">
                        {formatearFechaEvento(String(eventDate))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right text-[10px] text-slate-400">
                  <span>Foto por {printPost.authorName}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SCREEN UI */}
      <div className="flex-1 flex flex-col overflow-hidden print:hidden">

        {/* HEADER */}
        <header className="cabecera-documento p-4 flex items-center justify-between border-b border-zinc-900 bg-zinc-900/40 backdrop-blur-md shrink-0 pt-safe">
          <button onClick={() => router.back()} className="p-2 bg-white/5 rounded-full hover:bg-white/10 transition">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-center">
            <h1 className="text-sm font-black uppercase tracking-widest text-amber-400 flex items-center gap-1.5 justify-center">
              <Printer className="w-4 h-4 animate-pulse" /> Estación de Impresión
            </h1>
            {fiesta && <p className="text-xs text-zinc-400 truncate max-w-[180px]">{fiesta.configuracion?.nombreEvento}</p>}
          </div>
          <div className="flex items-center gap-2">
            <BotonComoFunciona clave="impresion" variant="dark" />
            <Button variant="ghost" size="icon" onClick={() => loadData(true)} className="h-10 w-10 bg-white/5 rounded-full">
              <RefreshCw className="w-4 h-4 text-zinc-400" />
            </Button>
          </div>
        </header>

        {/* PERMANENT OFFLINE / RECONNECTING WARNING BANNER */}
        {hasError && (
          <div className="bg-rose-500/20 border-b border-rose-500/40 text-rose-200 px-6 py-2.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-xs md:text-sm font-bold">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                Sin conexión a internet · No se están recibiendo fotos nuevas
                {disconnectedSince ? ` (desde las ${disconnectedSince.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })})` : ''}
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => loadData(true)}
              className="h-7 text-xs bg-rose-500/30 hover:bg-rose-500/40 text-white rounded-lg gap-1.5"
            >
              <RefreshCw className="w-3 h-3" /> Reintentar ahora
            </Button>
          </div>
        )}

        {/* STATUS & CONTROLS DASHBOARD */}
        <div className="p-6 bg-zinc-900/30 border-b border-zinc-900 grid grid-cols-1 md:grid-cols-3 gap-6 shrink-0 items-center">

          {/* Status Counter */}
          <div className="flex items-center gap-4 bg-zinc-900/60 border border-zinc-800 p-4 rounded-3xl">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl font-black shadow-inner
              ${pendingCount > 0 ? 'bg-amber-400/20 text-amber-400 animate-pulse' : 'bg-zinc-800 text-zinc-500'}`}>
              {pendingCount}
            </div>
            <div>
              <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Pendientes de Impresión</p>
              <p className="text-lg font-black">{posts.length} fotos aprobadas en total</p>
            </div>
          </div>

          {/* Auto-Print Toggle */}
          <div className="flex items-center justify-between bg-zinc-900/60 border border-zinc-800 p-4 rounded-3xl">
            <div className="space-y-0.5">
              <Label className="text-sm font-bold flex items-center gap-1.5">
                Impresión Automática (Auto-Print)
              </Label>
              <p className="text-[11px] text-zinc-400 leading-tight">Imprime fotos apenas son aprobadas.</p>
            </div>
            <Switch checked={autoPrint} onCheckedChange={setAutoPrint} />
          </div>

          {/* Reset Queue */}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" className="border border-zinc-800 bg-transparent text-zinc-400 hover:text-white rounded-2xl" onClick={resetQueue}>
              Reiniciar Cola
            </Button>
            <Button
              className="bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold rounded-2xl gap-2 shadow-lg shadow-amber-950/20"
              onClick={() => {
                const next = posts.find(p => !printedIds.has(p.id) && puedeImprimir(p, impresos, maxImpresiones));
                if (next) handlePrint(next);
                else toast({ title: 'No hay fotos disponibles para imprimir (límite alcanzado o sin fotos).' });
              }}
              disabled={isPrinting || pendingCount === 0}
            >
              {isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
              Imprimir Siguiente
            </Button>
          </div>
        </div>

        {/* PRINT QUEUE LIST */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {calledTicket && (
            <div className="rounded-3xl border-2 border-emerald-400 bg-emerald-500/20 p-5 flex items-center justify-between gap-4 shadow-xl animate-pulse">
              <div className="flex items-center gap-4">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-400 text-zinc-950 text-2xl font-black">
                  #{calledTicket.ticketNumber}
                </span>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-emerald-300">
                    ¡Turno listo para retirar!
                  </p>
                  <p className="text-xl font-black text-white">
                    {calledTicket.requestedBy}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCalledTicket(null)}
                className="rounded-xl border-emerald-300/40 text-emerald-100 hover:bg-emerald-500/30"
              >
                Cerrar aviso
              </Button>
            </div>
          )}

          {mobileQueue.length > 0 && (
            <section className="space-y-3" data-testid="cola-impresion-celular">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-amber-300 uppercase tracking-widest">
                  Pedidos desde el celular (en orden)
                </h2>
                <span className="text-xs font-bold text-zinc-400">
                  {mobileQueue.filter((q) => q.status !== 'printed').length} pendientes
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {mobileQueue.map((req) => (
                  <div
                    key={req.id}
                    className={`rounded-2xl border p-3.5 flex items-center gap-3 ${
                      req.status === 'printed'
                        ? 'border-zinc-800 bg-zinc-900/30 opacity-60'
                        : req.status === 'ready'
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-amber-400/40 bg-amber-400/5'
                    }`}
                  >
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-400 text-zinc-950 text-lg font-black">
                      #{req.ticketNumber}
                    </div>
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                      <NextImage src={req.imageUrl} alt="" fill className="object-cover" unoptimized />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate">{req.requestedBy}</p>
                      <p className="text-[11px] font-semibold text-zinc-400">
                        {req.status === 'ready' ? 'Listo para retirar' : req.status === 'printed' ? 'Entregada' : 'En cola'}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        className="h-8 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold px-2.5"
                        onClick={() => {
                          const targetPost = posts.find((p) => p.id === req.postId) || {
                            id: req.postId,
                            fiestaId,
                            imageUrl: req.imageUrl,
                            authorName: req.authorName,
                            timestamp: req.createdAt,
                            likes: 0,
                            comments: [],
                          };
                          void handlePrint(targetPost, false, req.id);
                        }}
                      >
                        <Printer className="w-3.5 h-3.5 mr-1" /> Imprimir
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 text-xs font-bold px-2.5"
                        onClick={async () => {
                          await updateMobilePrintStatus(fiestaId, req.id, 'ready').catch(() => undefined);
                          setMobileQueue((prev) =>
                            prev.map((m) => (m.id === req.id ? { ...m, status: 'ready' } : m)),
                          );
                          setCalledTicket(req);
                          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                            try {
                              const utter = new SpeechSynthesisUtterance(
                                `Turno número ${req.ticketNumber} para ${req.requestedBy}, tu foto está lista.`,
                              );
                              utter.lang = 'es-UY';
                              window.speechSynthesis.speak(utter);
                            } catch {}
                          }
                          toast({
                            title: `Turno #${req.ticketNumber} cantado`,
                            description: `Foto lista para ${req.requestedBy}`,
                          });
                        }}
                      >
                        <Volume2 className="w-3.5 h-3.5 mr-1" /> Cantar #{req.ticketNumber}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <h2 className="text-sm font-black text-zinc-400 uppercase tracking-widest mb-2">Historial de Fotos y Cola</h2>
          {posts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {posts.map(post => {
                const isPrinted = printedIds.has(post.id);
                const limitReached = !isPrinted && !puedeImprimir(post, impresos, maxImpresiones);
                return (
                  <div
                    key={post.id}
                    className={`border rounded-3xl p-4 bg-zinc-900/20 flex flex-col justify-between gap-4 transition-all relative overflow-hidden
                      ${isPrinted ? 'border-zinc-900/80 opacity-60' : limitReached ? 'border-rose-900/50 bg-rose-950/10' : 'border-zinc-800 shadow-md shadow-black/30'}`}
                  >
                    {/* Status Badge */}
                    <div className="absolute top-6 right-6 z-10">
                      <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider shadow-md
                        ${isPrinted
                          ? 'bg-zinc-800 text-zinc-500 border border-zinc-700/50'
                          : limitReached
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-400 text-zinc-950'}`}>
                        {isPrinted ? 'Impresa' : limitReached ? 'Llegó a su límite' : 'En Cola'}
                      </span>
                    </div>

                    {/* Image Preview */}
                    <div className="relative w-full aspect-[4/3] bg-zinc-950 rounded-2xl overflow-hidden border border-zinc-800/50">
                      <NextImage src={post.imageUrl} alt="" fill className="object-contain" unoptimized />
                    </div>

                    {/* Info */}
                    <div className="space-y-1">
                      <p className="text-xs font-black text-zinc-400 uppercase tracking-wider">Autor</p>
                      <p className="text-sm font-bold text-white truncate">{post.authorName}</p>
                    </div>

                    {/* Actions */}
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      {!isPrinted && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-xl text-zinc-400 hover:text-rose-400 text-xs"
                          onClick={() => skipPrint(post.id)}
                        >
                          Omitir
                        </Button>
                      )}
                      <Button
                        size="sm"
                        className={`rounded-xl text-xs font-bold gap-1.5 flex-1 col-span-${isPrinted ? 2 : 1}
                          ${isPrinted ? 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700' : limitReached ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed' : 'bg-amber-400 hover:bg-amber-300 text-zinc-950'}`}
                        onClick={() => handlePrint(post)}
                        disabled={isPrinting || limitReached}
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {isPrinted ? 'Reimprimir' : 'Imprimir'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-zinc-500 border border-dashed border-zinc-800 rounded-[2rem]">
              <AlertCircle className="w-10 h-10" />
              <p className="text-sm font-medium">Aún no hay fotos aprobadas en este evento.</p>
            </div>
          )}
        </div>

      </div>

      <AlertDialog open={pendingPrintConfirmation !== null}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿La foto salio impresa correctamente?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirmala solamente cuando tengas la copia fisica. Si cancelaste o hubo un error, reintenta sin quitarla de la cola.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={retryPrint}>Reintentar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmPrinted}>Confirmar impresa</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* PRINT STYLES */}
      <style jsx global>{`
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 100% !important;
            background-color: #ffffff !important;
            color: #000000 !important;
          }
          #print-area {
            display: block !important;
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: 100% !important;
            z-index: 9999999 !important;
          }
          /* Hide all screen interface elements */
          body > *:not(#print-area) {
            display: none !important;
          }
          @page {
            size: 4in 6in; /* Standard photobooth size */
            margin: 0;
          }
        }
      `}</style>
      <ReconnectingIndicator isReconnecting={hasError} />
    </div>
  );
}
