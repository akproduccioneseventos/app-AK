'use client';

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { Loader2, AlertTriangle, CheckCircle2, XCircle, AlertCircle, CameraOff, ScanLine, RefreshCw } from 'lucide-react';
import { getFiestaById } from '@/app/actions/fiesta/fiesta.actions';
import { checkInGuest } from '@/app/actions/fiesta/invitados.actions';
import type { FiestaEnPlanificacion, Invitado } from '@/types/fiesta';
import type { Html5QrcodeScanner, QrcodeSuccessCallback } from 'html5-qrcode';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';
import { AuthGuard } from '@/components/auth-guard';

type ScanResult =
  | { status: 'idle' }
  | { status: 'processing' }
  | { status: 'granted'; guest: Invitado }
  | { status: 'already_entered'; guest: Invitado }
  | { status: 'invalid'; message: string };

const DIETARY_LABELS: Record<string, string> = {
  Ninguna: '',
  Celiaco: '🌾 Menú sin gluten',
  Vegetariano: '🥗 Menú vegetariano',
  Vegano: '🌱 Menú vegano',
  Otro: '⚠️ Menú especial',
};

function AccessControlContent() {
  const params = useParams();
  const fiestaId = params.fiestaId as string;

  const [fiesta, setFiesta] = useState<FiestaEnPlanificacion | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult>({ status: 'idle' });

  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const isProcessingRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadFiesta = useCallback(async () => {
    if (!fiestaId) {
      setLoadError('No se especificó un ID de evento.');
      setIsLoading(false);
      return;
    }
    try {
      const data = await getFiestaById(fiestaId);
      if (!data) throw new Error('Evento no encontrado.');
      setFiesta(data);
    } catch (e: any) {
      setLoadError(e.message || 'No se pudo cargar el evento.');
    } finally {
      setIsLoading(false);
    }
  }, [fiestaId]);

  useEffect(() => {
    loadFiesta();
  }, [loadFiesta]);

  const scheduleReset = useCallback((delay = 5000) => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      setScanResult({ status: 'idle' });
      isProcessingRef.current = false;
      if (scannerRef.current) {
        try { scannerRef.current.resume(); } catch (_) {}
      }
    }, delay);
  }, []);

  const onScanSuccess: QrcodeSuccessCallback = useCallback(async (decodedText) => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;

    if (scannerRef.current) {
      try { scannerRef.current.pause(true); } catch (_) {}
    }

    setScanResult({ status: 'processing' });

    try {
      const url = new URL(decodedText, window.location.origin);
      const scannedFiestaId = url.searchParams.get('fiestaId');
      const guestId = url.searchParams.get('guestId');
      const token = url.searchParams.get('token'); // guestAccessToken support

      if (!scannedFiestaId || scannedFiestaId !== fiestaId) {
        setScanResult({ status: 'invalid', message: 'Este QR no pertenece a este evento.' });
        scheduleReset();
        return;
      }

      // Resolve guest: prefer token-based lookup if guestId is absent; server checkInGuest validates token authoritatively.
      let resolvedGuestId = guestId;
      if (!resolvedGuestId && token && fiesta) {
        const match = (fiesta.invitados ?? []).find((i: { id: string; guestAccessToken?: string }) => i.guestAccessToken === token);
        resolvedGuestId = match?.id ?? null;
      } else if (token && fiesta && guestId) {
        const match = (fiesta.invitados ?? []).find((i: { id: string; guestAccessToken?: string }) => i.id === guestId);
        if (match?.guestAccessToken && match.guestAccessToken !== token) {
          setScanResult({ status: 'invalid', message: 'El token del QR no es válido para este invitado.' });
          scheduleReset();
          return;
        }
      }

      if (!resolvedGuestId) {
        setScanResult({ status: 'invalid', message: 'El QR no contiene un ID de invitado.' });
        scheduleReset();
        return;
      }

      // La credencial se vuelve a comparar en el servidor con la vigente, no con la que tiene
      // cargada este lector (puede haber cambiado con la pantalla abierta).
      const result = await checkInGuest(fiestaId, resolvedGuestId, { token });

      if (!result.success) {
        setScanResult({ status: 'invalid', message: result.error || 'Invitado no encontrado.' });
        scheduleReset();
        return;
      }

      if (result.invitado?.checkedIn && result.invitado.checkInTimestamp) {
        const isExistingCheckIn = new Date(result.invitado.checkInTimestamp).getTime() < Date.now() - 2000;
        if (isExistingCheckIn) {
          setScanResult({ status: 'already_entered', guest: result.invitado });
          scheduleReset(6000);
          return;
        }
      }

      setScanResult({ status: 'granted', guest: result.invitado! });
      scheduleReset(6000);
    } catch (_) {
      setScanResult({ status: 'invalid', message: 'Código QR inválido o ilegible.' });
      scheduleReset();
    }
  }, [fiestaId, fiesta, scheduleReset]);

  // Bandera de desmontado: si se sale de la pantalla mientras se pide el permiso o se carga el
  // escáner, no se arranca la cámara después (quedaría prendida sin pantalla).
  const desmontadoRef = useRef(false);
  useEffect(() => {
    desmontadoRef.current = false;
    return () => {
      desmontadoRef.current = true;
    };
  }, []);

  const startScanner = useCallback(() => {
    const init = async () => {
      try {
        const permissionStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        permissionStream.getTracks().forEach((track) => track.stop());
        if (desmontadoRef.current) return;
        setHasCameraPermission(true);
        if (!scannerRef.current) {
          const { Html5QrcodeScanner, Html5Qrcode } = await import('html5-qrcode');
          if (scannerRef.current || desmontadoRef.current) return;
          const { habilitarReintentoQrGirado } = await import('@/lib/qr/lectura-archivo-con-rotaciones');
          if (scannerRef.current || desmontadoRef.current) return;
          habilitarReintentoQrGirado(Html5Qrcode);
          const scanner = new Html5QrcodeScanner(
            'qr-acceso-reader',
            { fps: 15, qrbox: { width: 260, height: 260 }, rememberLastUsedCamera: true },
            false
          );
          scanner.render(onScanSuccess, () => {});
          scannerRef.current = scanner;
        }
      } catch {
        setHasCameraPermission(false);
      }
    };
    init();
  }, [onScanSuccess]);

  useEffect(() => {
    if (!isLoading && fiesta) {
      startScanner();
    }
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (scannerRef.current) {
        // no pasa nada si falla: es apagar la cámara al salir de la pantalla; no guarda ni anuncia nada.
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [isLoading, fiesta, startScanner]);

  const handleManualReset = () => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setScanResult({ status: 'idle' });
    isProcessingRef.current = false;
    if (scannerRef.current) {
      try { scannerRef.current.resume(); } catch (_) {}
    }
  };

  if (isLoading) {
    return (
      <div className="ak-live-stage flex min-h-screen flex-col items-center justify-center text-white">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
        <p className="mt-4 text-slate-400">Cargando sistema de acceso…</p>
      </div>
    );
  }

  if (loadError || !fiesta) {
    return (
      <div className="ak-live-stage flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <AlertTriangle className="w-12 h-12 text-red-400 mb-4" />
        <p className="text-white text-xl font-semibold">{loadError || 'Evento no encontrado.'}</p>
      </div>
    );
  }

  const eventName = fiesta.configuracion?.nombreEvento || 'Evento';

  return (
    <div className="ak-live-stage flex min-h-screen flex-col text-white">
      {/* Header */}
      <div className="ak-live-header flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <ScanLine className="w-5 h-5 text-primary" />
          <span className="font-bold text-sm">Control de Acceso</span>
        </div>
        <div className="flex items-center gap-2">
          <BotonComoFunciona clave="staff-cronograma" variant="dark" />
          <span className="text-xs text-slate-400 truncate max-w-[160px]">{eventName}</span>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-start p-4 gap-4">
        {/* Feedback overlay */}
        <AnimatePresence mode="wait">
          {scanResult.status !== 'idle' && scanResult.status !== 'processing' && (
            <motion.div
              key={scanResult.status}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              transition={{ duration: 0.3, type: 'spring', damping: 20 }}
              className={cn(
                'ak-live-panel w-full max-w-sm p-6 text-center',
                scanResult.status === 'granted'
                  ? '!border-green-500 !bg-green-950'
                  : scanResult.status === 'already_entered'
                  ? '!border-yellow-500 !bg-yellow-950'
                  : '!border-red-500 !bg-red-950'
              )}
            >
              {scanResult.status === 'granted' && (
                <>
                  <CheckCircle2 className="w-16 h-16 mx-auto text-green-400 mb-4" />
                  <p className="text-2xl font-black text-green-300 mb-2">✅ ACCESO PERMITIDO</p>
                  <p className="text-xl font-bold text-white mb-3">{scanResult.guest.nombre}</p>
                  {scanResult.guest.rsvp && scanResult.guest.rsvp !== 'Confirmado' && (
                    <div className="mb-2 rounded-lg bg-yellow-900/50 px-4 py-2">
                      <p className="text-sm font-semibold text-yellow-300">Estado RSVP: {scanResult.guest.rsvp}</p>
                    </div>
                  )}
                  {scanResult.guest.dietaryRestriction && scanResult.guest.dietaryRestriction !== 'Ninguna' && (
                    <div className="mb-2 rounded-lg bg-green-900/50 px-4 py-2">
                      <p className="text-sm font-semibold text-green-300">
                        {DIETARY_LABELS[scanResult.guest.dietaryRestriction] || scanResult.guest.dietaryRestriction}
                      </p>
                      {scanResult.guest.alergiasEspecificas && (
                        <p className="text-xs text-green-400 mt-1">{scanResult.guest.alergiasEspecificas}</p>
                      )}
                    </div>
                  )}
                  {scanResult.guest.requiereAccesibilidad && (
                    <div className="mb-2 rounded-lg bg-blue-900/50 px-4 py-2">
                      <p className="text-sm font-semibold text-blue-300">♿ Requiere accesibilidad</p>
                    </div>
                  )}
                  {scanResult.guest.tableNumber && (
                    <p className="text-sm text-green-400 mb-1">Mesa: <strong>{scanResult.guest.tableNumber}</strong></p>
                  )}
                  {scanResult.guest.partySize && scanResult.guest.partySize > 1 && (
                    <p className="text-sm text-green-400 mb-1">Grupo: <strong>{scanResult.guest.partySize} personas</strong></p>
                  )}
                  {scanResult.guest.companionNames && scanResult.guest.companionNames.length > 0 && (
                    <p className="text-xs text-green-500">Acompañantes: {scanResult.guest.companionNames.join(', ')}</p>
                  )}
                </>
              )}
              {scanResult.status === 'already_entered' && (
                <>
                  <AlertCircle className="w-16 h-16 mx-auto text-yellow-400 mb-4" />
                  <p className="text-2xl font-black text-yellow-300 mb-2">⚠️ YA INGRESÓ</p>
                  <p className="text-xl font-bold text-white mb-2">{scanResult.guest.nombre}</p>
                  {scanResult.guest.tableNumber && (
                    <p className="text-sm text-yellow-400 mb-1">Mesa: <strong>{scanResult.guest.tableNumber}</strong></p>
                  )}
                  {scanResult.guest.checkInTimestamp && (
                    <p className="text-sm text-yellow-400">Ingresó: {new Date(scanResult.guest.checkInTimestamp).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' })}</p>
                  )}
                  <p className="text-xs text-yellow-500 mt-2">Este QR ya fue utilizado anteriormente.</p>
                </>
              )}
              {scanResult.status === 'invalid' && (
                <>
                  <XCircle className="w-16 h-16 mx-auto text-red-400 mb-4" />
                  <p className="text-2xl font-black text-red-300 mb-2">❌ QR INVÁLIDO</p>
                  <p className="text-sm text-red-400">{scanResult.message}</p>
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleManualReset}
                className="mt-4 text-slate-400 hover:text-white"
              >
                <RefreshCw className="w-4 h-4 mr-2" /> Escanear otro
              </Button>
            </motion.div>
          )}

          {scanResult.status === 'processing' && (
            <motion.div
              key="processing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="ak-live-panel w-full max-w-sm p-6 text-center"
            >
              <Loader2 className="w-12 h-12 mx-auto animate-spin text-primary mb-3" />
              <p className="text-slate-300 font-semibold">Verificando invitado…</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scanner */}
        <div className="w-full max-w-sm">
          {hasCameraPermission === false && (
            <div className="ak-live-panel flex flex-col items-center gap-4 p-6 text-center">
              <CameraOff className="w-12 h-12 text-red-400" />
              <p className="text-slate-300 font-medium">Se requiere acceso a la cámara</p>
              <p className="text-sm text-slate-500">Habilita los permisos de cámara en tu navegador.</p>
              <Button onClick={startScanner} variant="outline">Reintentar</Button>
            </div>
          )}
          <div
            id="qr-acceso-reader"
            className={cn(
              'w-full overflow-hidden rounded-lg border border-white/10',
              scanResult.status !== 'idle' && scanResult.status !== 'processing' ? 'opacity-30 pointer-events-none' : ''
            )}
          />
        </div>
      </div>
    </div>
  );
}

export default function AccesosPage() {
  return (
    <AuthGuard>
      <Suspense
        fallback={
          <div className="ak-live-stage flex min-h-screen items-center justify-center">
            <Loader2 className="w-10 h-10 animate-spin text-white" />
          </div>
        }
      >
        <AccessControlContent />
      </Suspense>
    </AuthGuard>
  );
}
