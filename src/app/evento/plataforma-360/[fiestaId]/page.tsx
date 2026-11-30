'use client';
import { AK_WHATSAPP_NUMBER } from '@/lib/public-contact';
import { AvisoDeDatos } from '@/components/legal/AvisoDeDatos';

import { asegurarCuadroDeVideo } from '@/lib/entertainment/camera-readiness';
import { useCallback, useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  Play,
  CheckCircle,
  ArrowLeft,
  Smartphone,
  Star,
  Radio,
  Zap,
  RefreshCw,
  Volume2,
  VolumeX,
  Loader2,
  Check,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { QrRecuerdo } from '@/components/entretenimiento/QrRecuerdo';
import { getPublicSocialPosts } from '@/app/actions/social-gallery';
import {
  getPublicEntertainmentEvent,
  uploadEntretenimientoMedia,
} from '@/app/actions/fiesta/entretenimiento.actions';
import { conTopeDeEspera } from '@/lib/ui/tope-de-espera';
import {
  getEntertainmentSession,
  startEntertainmentSession,
  updateEntertainmentSessionStatus,
  resetEntertainmentSession,
  completeEntertainmentSessionCycle,
  EntertainmentSession,
} from '@/app/actions/fiesta/sesion-entretenimiento';
import type { PublicEntertainmentEvent } from '@/lib/entertainment/station-config';
import { PublicEntertainmentEventStatus } from '@/components/entertainment/public-entertainment-event-status';
import { KioskUnlockButton } from '@/components/kiosk/kiosk-unlock-button';
import { waitForInitialPublicLoad } from '@/lib/public-experience/wait-for-initial-public-load';
import { AvisoDeFallaEnEstacion } from '@/components/entretenimiento/AvisoDeFallaEnEstacion';
import { saveOfflineMedia, nuevoIdDeCaptura } from '@/lib/offline/offline-db';
import { classifyOfflineUploadError } from '@/lib/offline/offline-upload-policy';
import { SyncStatusIndicator } from '@/components/offline/sync-status-indicator';

const DURATION_OPTIONS = [
  { label: '10 Segundos', value: 10 },
  { label: '15 Segundos', value: 15 },
  { label: '20 Segundos', value: 20 },
];

import { GuiaPosicionamiento } from '@/components/entretenimiento/GuiaPosicionamiento';
import { dibujarMarcoDinamico } from '@/lib/entretenimiento/marcos-dinamicos';
import { usePantallaPrendida } from '@/hooks/use-pantalla-prendida';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';
import { explicarFallaDeCamara } from '@/lib/entertainment/falla-de-camara';
import { armarLineaDeTiempo360, type EstiloEdicion360 } from '@/lib/entretenimiento/edicion-360';

/**
 * Aplica cortina de fundido desde negro al inicio y hacia negro al final
 * directamente sobre el lienzo del video.
 */
function aplicarCortinaVideo(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  frameIndex: number,
  totalFrames: number
) {
  const duracionCortina = Math.max(3, Math.floor(totalFrames * 0.12));
  if (frameIndex < duracionCortina) {
    const alpha = (duracionCortina - frameIndex) / duracionCortina;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, ancho, alto);
  } else if (frameIndex >= totalFrames - duracionCortina) {
    const alpha = (frameIndex - (totalFrames - duracionCortina)) / duracionCortina;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, ancho, alto);
  }
}

export default function Plataforma360Page() {
  usePantallaPrendida();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fiestaId = params.fiestaId as string;
  const role = searchParams.get('role') || 'display'; // 'display' | 'operator'
  const accessToken = searchParams.get('access') || undefined;
  const guestId = searchParams.get('guestId') || undefined;
  const guestAccessToken = searchParams.get('guestAccessToken') || searchParams.get('token') || undefined;
  const nombreInvitado = searchParams.get('nombre') || searchParams.get('name') || undefined;

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const resetLocalStateRef = useRef<() => void>(() => undefined);
  const startDisplayCaptureRef = useRef<(duration: number) => void>(() => undefined);
  const localStatusRef = useRef<'idle' | 'countdown' | 'recording' | 'processing' | 'done'>('idle');
  const autoResetTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentSessionIdRef = useRef<string>(`sess_360_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
  const sesionCaptureIdRef = useRef<string | undefined>(undefined);

  const [fiesta, setFiesta] = useState<PublicEntertainmentEvent | null>(null);
  const [isEventLoading, setIsEventLoading] = useState(true);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment'); // environment default for 360 arms
  const [recentVideos, setRecentVideos] = useState<any[]>([]);

  // Real-time Firestore sync
  const [session, setSession] = useState<EntertainmentSession | null>(null);
  const [localStatus, setLocalStatus] = useState<'idle' | 'countdown' | 'recording' | 'processing' | 'done'>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [recordingTimeLeft, setRecordingTimeLeft] = useState(0);

  const [finalVideoUrl, setFinalVideoUrl] = useState<string | null>(null);
  const [pendingVideoBlob, setPendingVideoBlob] = useState<Blob | null>(null);
  const [uploadedPostUrl, setUploadedPostUrl] = useState<string | null>(null);
  const [avisoDelMuro, setAvisoDelMuro] = useState<string | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [guardadoEnEsteEquipo, setGuardadoEnEsteEquipo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [operatorError, setOperatorError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDuration, setSelectedDuration] = useState(15);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [customAudioUrl, setCustomAudioUrl] = useState<string | null>(null);
  const [capturedFrames, setCapturedFrames] = useState<(ImageBitmap | HTMLCanvasElement)[]>([]);
  const [estiloEdicion360, setEstiloEdicion360] = useState<EstiloEdicion360>('lento_y_vuelta');
  const captureTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [retakesCount, setRetakesCount] = useState(0);
  const customAudioRef = useRef<HTMLAudioElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vueltas360 = fiesta?.station.vueltas360 || 2;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const customAudioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const customAudioDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  const speak = (text: string) => {
    if (!voiceEnabled) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'es-ES';
      const voices = window.speechSynthesis.getVoices();
      const esVoice = voices.find(v => v.lang.startsWith('es'));
      if (esVoice) utterance.voice = esVoice;
      window.speechSynthesis.speak(utterance);
    } catch (e) {}
  };

  const playBeep = (freq = 880, duration = 0.15) => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  };

  const selectCustomAudio = (file: File) => {
    setCustomAudioUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      return URL.createObjectURL(file);
    });
  };

  useEffect(() => {
    return () => {
      if (customAudioUrl) URL.revokeObjectURL(customAudioUrl);
    };
  }, [customAudioUrl]);

  useEffect(() => {
    return () => {
      if (finalVideoUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(finalVideoUrl);
      }
    };
  }, [finalVideoUrl]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
      audioCtxRef.current = null;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Bandera de desmontado: si se sale de la pantalla mientras el navegador pide el permiso,
  // lo que llega después se apaga en vez de quedar prendido.
  const desmontadoRef = useRef(false);
  useEffect(() => {
    desmontadoRef.current = false;
    return () => {
      desmontadoRef.current = true;
    };
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    try {
      let mediaStream: MediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1080 }, height: { ideal: 1920 } },
          audio: true,
        });
      } catch {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1080 }, height: { ideal: 1920 } },
          audio: false,
        });
      }
      if (desmontadoRef.current) {
        mediaStream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = mediaStream;
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.error('No se pudo acceder a la cámara:', err);
      const message = explicarFallaDeCamara(err);
      setCameraError(message);
      void updateEntertainmentSessionStatus(
        fiestaId,
        'plataforma360',
        'idle',
        { lastError: message },
        accessToken,
      ).catch((statusError) => console.error('No se pudo avisar la falla de cámara al operador:', statusError));
    }
  }, [accessToken, facingMode, fiestaId, stopCamera]);

  const loadRecentVideos = useCallback(async () => {
    try {
      const posts = await getPublicSocialPosts(fiestaId);
      const videos = posts
        .filter(p => p.sourceModule === 'plataforma360' || p.source === 'plataforma360' || p.imageUrl.endsWith('.mp4'))
        .slice(0, 4);
      setRecentVideos(videos);
    } catch (e) {}
  }, [fiestaId]);

  // 1. Initial load
  useEffect(() => {
    let active = true;
    setFiesta(null);
    setLoadError(null);
    setIsEventLoading(true);
    const loadTask = getPublicEntertainmentEvent(fiestaId, 'plataforma360', accessToken)
      .then((result) => {
        if (!active) return;
        if (result.success && result.event) {
          setFiesta(result.event);
          setLoadError(null);
          setSelectedDuration(result.event.station.recordingDurationSeconds);
        } else {
          setLoadError(result.error || 'No se pudo abrir esta estación.');
        }
      })
      .catch(() => {
        if (active) setLoadError('No se pudo abrir esta estación.');
      });
    void waitForInitialPublicLoad(loadTask).then((result) => {
      if (!active) return;
      if (result === 'timeout') setLoadError('La validacion del evento demoro demasiado. Intenta nuevamente.');
      setIsEventLoading(false);
    });
    void loadRecentVideos();
    return () => {
      active = false;
      stopCamera();
      if (autoResetTimerRef.current) {
        clearTimeout(autoResetTimerRef.current);
        autoResetTimerRef.current = null;
      }
      if (captureTimerRef.current) {
        clearInterval(captureTimerRef.current);
        captureTimerRef.current = null;
      }
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {}
    };
  }, [accessToken, fiestaId, loadRecentVideos]);

  useEffect(() => {
    localStatusRef.current = localStatus;
  }, [localStatus]);

  // Keep one remote-control channel alive during the full recording workflow.
  useEffect(() => {
    let pollInFlight = false;
    const interval = setInterval(async () => {
      if (pollInFlight) return;
      pollInFlight = true;
      try {
        const s = await getEntertainmentSession(fiestaId, 'plataforma360', accessToken);
        setSession(s);

        if (s?.settings?.estiloEdicion360) {
          setEstiloEdicion360(s.settings.estiloEdicion360 as EstiloEdicion360);
        }
        const currentStatus = localStatusRef.current;
        if (role === 'display' && s && s.status !== currentStatus) {
          if (s.status === 'countdown' && currentStatus === 'idle') {
            startDisplayCaptureRef.current(s.settings?.duration || 15);
          } else if (s.status === 'idle') {
            resetLocalStateRef.current();
          }
        }
      } finally {
        pollInFlight = false;
      }
    }, 2000);

    return () => {
      clearInterval(interval);
      stopCamera();
    };
  }, [accessToken, fiestaId, role, stopCamera]);

  // 2. Camera feed management for Display
  useEffect(() => {
    if (fiesta && role === 'display' && (localStatus === 'idle' || localStatus === 'countdown' || localStatus === 'recording')) {
      startCamera();
    } else {
      stopCamera();
    }
  }, [fiesta, localStatus, role, startCamera, stopCamera]);

  const toggleCamera = () => {
    setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
  };

  const resetLocalState = () => {
    if (autoResetTimerRef.current) {
      clearTimeout(autoResetTimerRef.current);
      autoResetTimerRef.current = null;
    }
    currentSessionIdRef.current = `sess_360_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    sesionCaptureIdRef.current = undefined;
    setLocalStatus('idle');
    setCountdown(null);
    if (captureTimerRef.current) {
      clearInterval(captureTimerRef.current);
      captureTimerRef.current = null;
    }
    setCapturedFrames((prev) => {
      prev.forEach((frame) => {
        if ('close' in frame && typeof frame.close === 'function') {
          try { frame.close(); } catch {}
        }
      });
      return [];
    });
    setRecordingProgress(0);
    setRecordingTimeLeft(0);
    setFinalVideoUrl(null);
    setPendingVideoBlob(null);
    setUploadedPostUrl(null);
    setQrCodeUrl('');
    setGuardadoEnEsteEquipo(false);
    setUploadError(null);
    setIsUploading(false);
    setProgress(0);
    setProgressMsg('');
    if (customAudioRef.current) {
      customAudioRef.current.pause();
      customAudioRef.current.currentTime = 0;
    }
    if (role === 'display') {
      startCamera();
    }
  };

  const completeGuestCycle = () => {
    if (autoResetTimerRef.current) {
      clearTimeout(autoResetTimerRef.current);
      autoResetTimerRef.current = null;
    }
    setRetakesCount(0);
    void completeEntertainmentSessionCycle(fiestaId, 'plataforma360', accessToken);
    resetLocalState();
  };

  const handleGuestRetake = () => {
    if (autoResetTimerRef.current) {
      clearTimeout(autoResetTimerRef.current);
      autoResetTimerRef.current = null;
    }
    setRetakesCount((prev) => prev + 1);
    void completeEntertainmentSessionCycle(fiestaId, 'plataforma360', accessToken);
    resetLocalState();
  };

  // 3. Capture Flow
  const startDisplayCapture = async (duration: number) => {
    setLocalStatus('countdown');
    if (role === 'display') {
      // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
      await updateEntertainmentSessionStatus(
        fiestaId,
        'plataforma360',
        'countdown',
        {},
        accessToken
      );
    }

    let count = fiesta?.station.countdownSeconds || 5;
    setCountdown(count);
    playBeep(550, 0.2);
    speak("Iniciando plataforma. Sujétense bien.");

    const timer = setInterval(async () => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        playBeep(550, 0.2);
        if (count === 4) speak("Cuatro");
        if (count === 3) speak("Tres");
        if (count === 2) speak("Dos");
        if (count === 1) speak("Uno");
      } else {
        clearInterval(timer);
        setCountdown(null);
        recordVideoDuration(duration);
      }
    }, 1000);
  };

  useEffect(() => {
    resetLocalStateRef.current = resetLocalState;
    startDisplayCaptureRef.current = (duration) => { void startDisplayCapture(duration); };
  });

  const drawWatermark = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const eventName = fiesta?.station?.brandText || fiesta?.eventName || 'AK Producciones';
    const bannerHeight = h * 0.12;
    const grad = ctx.createLinearGradient(0, h - bannerHeight, 0, h);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.3, 'rgba(0, 0, 0, 0.7)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.9)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, h - bannerHeight, w, bannerHeight);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.max(16, h * 0.03)}px sans-serif`;
    ctx.fillText(eventName, w / 2, h - bannerHeight * 0.4);
  };

  const recordVideoDuration = async (targetDurationSec: number) => {
    const currentStream = streamRef.current;
    if (!currentStream || !videoRef.current) {
      setProgressMsg('La cámara aun no esta lista.');
      setLocalStatus('idle');
      return;
    }

    // Antes de juntar cuadros, el video tiene que estar andando y con imagen (pausado se dibuja negro).
    try {
      if (streamRef.current && videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      await asegurarCuadroDeVideo(videoRef.current);
    } catch {
      setProgressMsg('La cámara no esta entregando imagen. Intenta nuevamente.');
      setLocalStatus('idle');
      return;
    }

    setLocalStatus('recording');
    // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
    void updateEntertainmentSessionStatus(fiestaId, 'plataforma360', 'recording', {}, accessToken).then((res) => {
      if (res?.captureId) {
        sesionCaptureIdRef.current = res.captureId;
      }
    }).catch(() => undefined);
    speak("¡A bailar!");

    if (customAudioRef.current) {
      customAudioRef.current.currentTime = 0;
      // no pasa nada si falla: el navegador puede bloquear el audio hasta que el invitado toque
      // la pantalla. El video se graba igual.
      customAudioRef.current.play().catch(() => {});
    }

    // Grabar durante todo el tiempo real elegido (selectedDuration), no solo un tercio
    const realCaptureSeconds = targetDurationSec;
    const captureFps = 30;
    const maxFrames = realCaptureSeconds * captureFps;
    const intervalMs = 1000 / captureFps;

    const frames: (ImageBitmap | HTMLCanvasElement)[] = [];
    let count = 0;

    // Detección de baja potencia o memoria reducida en móviles
    const esBajaPotencia =
      typeof navigator !== 'undefined' &&
      ((navigator as any).deviceMemory !== undefined && (navigator as any).deviceMemory <= 2);

    let captureW = esBajaPotencia ? 540 : 720;
    const videoAspect =
      videoRef.current.videoHeight > 0 && videoRef.current.videoWidth > 0
        ? videoRef.current.videoHeight / videoRef.current.videoWidth
        : 1280 / 720;
    let captureH = Math.round(captureW * videoAspect);

    const intermediateCanvas = document.createElement('canvas');
    intermediateCanvas.width = captureW;
    intermediateCanvas.height = captureH;
    const intermediateCtx = intermediateCanvas.getContext('2d');
    let useFallback540 = esBajaPotencia;

    if (captureTimerRef.current) {
      clearInterval(captureTimerRef.current);
    }

    const captureTimer = setInterval(async () => {
      count++;
      setRecordingTimeLeft(Math.max(0, realCaptureSeconds - Math.floor(count / captureFps)));
      setRecordingProgress(Math.min(100, (count / maxFrames) * 100));

      if (intermediateCtx && videoRef.current) {
        intermediateCtx.drawImage(videoRef.current, 0, 0, captureW, captureH);
        drawWatermark(intermediateCtx, captureW, captureH);

        let frameItem: ImageBitmap | HTMLCanvasElement;
        if (typeof createImageBitmap === 'function') {
          try {
            frameItem = await createImageBitmap(intermediateCanvas);
          } catch {
            // Fallback automático a 540 si falla la asignación
            if (!useFallback540 && captureW > 540) {
              useFallback540 = true;
              captureW = 540;
              captureH = Math.round(captureW * videoAspect);
              intermediateCanvas.width = captureW;
              intermediateCanvas.height = captureH;
              intermediateCtx.drawImage(videoRef.current, 0, 0, captureW, captureH);
              drawWatermark(intermediateCtx, captureW, captureH);
              try {
                frameItem = await createImageBitmap(intermediateCanvas);
              } catch {
                const cvs = document.createElement('canvas');
                cvs.width = captureW;
                cvs.height = captureH;
                cvs.getContext('2d')?.drawImage(intermediateCanvas, 0, 0);
                frameItem = cvs;
              }
            } else {
              const cvs = document.createElement('canvas');
              cvs.width = captureW;
              cvs.height = captureH;
              cvs.getContext('2d')?.drawImage(intermediateCanvas, 0, 0);
              frameItem = cvs;
            }
          }
        } else {
          const cvs = document.createElement('canvas');
          cvs.width = captureW;
          cvs.height = captureH;
          cvs.getContext('2d')?.drawImage(intermediateCanvas, 0, 0);
          frameItem = cvs;
        }
        frames.push(frameItem);
      }

      if (count >= maxFrames) {
        clearInterval(captureTimer);
        captureTimerRef.current = null;
        setCapturedFrames(frames);
        processSlowMotionVideo(frames, targetDurationSec);
      }
    }, intervalMs);

    captureTimerRef.current = captureTimer;
  };

  const processSlowMotionVideo = async (
    frames: (ImageBitmap | HTMLCanvasElement)[],
    _targetDurationSec: number
  ) => {
    setLocalStatus('processing');
    // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
    void updateEntertainmentSessionStatus(fiestaId, 'plataforma360', 'processing', {}, accessToken).catch(() => undefined);
    setProgressMsg('Procesando efecto cámara lenta...');

    if (frames.length === 0) {
      setProgressMsg('No se capturaron cuadros. Revisa la cámara e intenta nuevamente.');
      setLocalStatus('idle');
      return;
    }

    const drawCanvas = document.createElement('canvas');
    drawCanvas.width = frames[0].width;
    drawCanvas.height = frames[0].height;
    const ctx = drawCanvas.getContext('2d');
    if (!ctx) return;

    // Generar secuencia de cuadros según estilo seleccionado
    const outputFps = 30;
    const lineaDeTiempo = armarLineaDeTiempo360(frames.length, outputFps, estiloEdicion360);
    const totalFramesFinal = lineaDeTiempo.length;

    const canvasStream = drawCanvas.captureStream(outputFps);

    let combinedStream = canvasStream;
    // Si hay musica, agregarla al stream
    if (customAudioRef.current) {
      if (!audioCtxRef.current) audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      if (!customAudioDestinationRef.current) {
        customAudioDestinationRef.current = audioCtxRef.current.createMediaStreamDestination();
      }
      if (!customAudioSourceRef.current) {
        customAudioSourceRef.current = audioCtxRef.current.createMediaElementSource(customAudioRef.current);
        customAudioSourceRef.current.connect(customAudioDestinationRef.current);
        customAudioSourceRef.current.connect(audioCtxRef.current.destination);
      }

      const audioTracks = customAudioDestinationRef.current.stream.getAudioTracks();
      if (audioTracks.length > 0) {
         combinedStream = new MediaStream([
           ...canvasStream.getVideoTracks(),
           ...audioTracks
         ]);
      }
    }

    let mimeType = 'video/webm';
    const supportedTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    for (const t of supportedTypes) {
      if (MediaRecorder.isTypeSupported(t)) {
        mimeType = t;
        break;
      }
    }

    try {
      const mediaRecorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 2500000 });
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        if (customAudioRef.current) {
          customAudioRef.current.pause();
          customAudioRef.current.currentTime = 0;
        }
        // Liberar bitmaps en memoria para celulares
        frames.forEach((f) => {
          if ('close' in f && typeof f.close === 'function') {
            try {
              f.close();
            } catch {}
          }
        });
        const videoBlob = new Blob(chunks, { type: mimeType });
        const videoUrl = URL.createObjectURL(videoBlob);
        setFinalVideoUrl(videoUrl);
        setPendingVideoBlob(videoBlob);
        await handleVideoUpload(videoBlob);
      };

      mediaRecorder.start();

      const startTime = performance.now();
      // Se dibuja a los cuadros por segundo de SALIDA: la grabadora graba en tiempo real, así que dibujar
      // más rápido acorta el video (medido: 5 s en vez de 12 a 20). El armado tarda lo que dura el video.
      const renderInterval = 1000 / outputFps;
      let stepIndex = 0;

      const drawFrame = () => {
        if (stepIndex >= totalFramesFinal) {
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
          return;
        }

        const frameIdx = lineaDeTiempo[stepIndex] ?? 0;
        const currentFrame = frames[frameIdx] ?? frames[frames.length - 1];

        ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
        ctx.drawImage(currentFrame, 0, 0, drawCanvas.width, drawCanvas.height);

        // Marco dinámico animado sobre el video
        dibujarMarcoDinamico(ctx, drawCanvas.width, drawCanvas.height, {
          estilo: 'elegante',
          nombreAgasajado: fiesta?.nombreAgasajado,
          nombreEvento: fiesta?.eventName,
          fechaEvento: fiesta?.eventDate,
          colorPrimario: fiesta?.primaryColor || fiesta?.station.accentColor || '#d97706',
          progresoAnimacion: stepIndex / (totalFramesFinal || 1),
        });

        // Cortina de entrada y salida grabada dentro del video
        aplicarCortinaVideo(ctx, drawCanvas.width, drawCanvas.height, stepIndex, totalFramesFinal);

        stepIndex++;
        if (stepIndex >= totalFramesFinal) {
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
          return;
        }

        const nextExpectedTime = startTime + (stepIndex * renderInterval);
        const delay = Math.max(0, nextExpectedTime - performance.now());
        setTimeout(drawFrame, delay);
      };

      drawFrame();
    } catch (e) {
      console.error(e);
      setLocalStatus('idle');
    }
  };

  const handleVideoUpload = async (blob: Blob) => {
    if (isUploading) return;
    setUploadError(null);
    setLocalStatus('processing');
    const sessionForThisUpload = currentSessionIdRef.current;
    const isLiveSession = () => currentSessionIdRef.current === sessionForThisUpload;
    const capturedGuestId = guestId;
    const capturedGuestAccessToken = guestAccessToken;
    const capturedAccessToken = accessToken;
    // Una identidad por captura, la misma en la primera subida y en cualquier reintento sin
    // conexión: si la primera termina después del tope de espera, el reintento no la duplica.
    const idDeLaCaptura = nuevoIdDeCaptura();
    const capturaDeLaSesion = sesionCaptureIdRef.current || session?.captureId;

    // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
    // Se ESPERA: si el "listo" de abajo llegara antes que este "procesando", la sesión quedaba
    // trabada en "procesando" (de "listo" se puede volver a "procesando"). Ya se sacó una vez: no se saca.
    await updateEntertainmentSessionStatus(
      fiestaId,
      'plataforma360',
      'processing',
      {},
      capturedAccessToken
    ).catch(() => undefined);

    setIsUploading(true);
    setProgressMsg('Subiendo tu video 360 al muro...');
    setGuardadoEnEsteEquipo(false);

    try {
      const ext = blob.type.includes('webm') ? '.webm' : '.mp4';
      const fileName = `360-video-${Date.now()}${ext}`;

      // Si estamos sin conexión, guardar directamente en IndexedDB
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        try {
          await saveOfflineMedia({
            id: idDeLaCaptura,
            fiestaId,
            moduleId: 'plataforma-360',
            fileBlob: blob,
            fileName,
            mimeType: blob.type || 'video/mp4',
            authorName: 'Plataforma 360',
            guestId: capturedGuestId,
            guestAccessToken: capturedGuestAccessToken,
            accessToken: capturedAccessToken,
          });
        } catch (errorAlGuardar: any) {
          const sinEspacio =
            errorAlGuardar?.name === 'QuotaExceededError' ||
            /quota|space|storage/i.test(String(errorAlGuardar?.message || ''));
          setProgressMsg(
            sinEspacio
              ? 'Esta computadora se quedó sin lugar para guardar videos. Avisale al encargado.'
              : 'No se pudo guardar el video en esta computadora. Avisale al encargado antes de seguir.'
          );
          setLocalStatus('idle');
          return;
        }

        setGuardadoEnEsteEquipo(true);
        setUploadError(null);
        setProgress(100);
        setQrCodeUrl('');
        setLocalStatus('done');
        speak("¡Buenísimo! Tu video quedó guardado y se subirá apenas vuelva la señal.");

        if (autoResetTimerRef.current) clearTimeout(autoResetTimerRef.current);
        autoResetTimerRef.current = setTimeout(() => {
          if (isLiveSession()) completeGuestCycle();
        }, (fiesta?.station.reviewSeconds || 20) * 1000);
        return;
      }

      const file = new File([blob], fileName, { type: blob.type });
      const formData = new FormData();
      formData.append('fiestaId', fiestaId);
      formData.append('file', file);
      formData.append('authorName', 'Plataforma 360');
      formData.append('moduleId', 'plataforma-360');
      formData.append('clientMediaId', idDeLaCaptura);
      if (capturedAccessToken) formData.append('accessToken', capturedAccessToken);
      if (capturedGuestId) formData.append('guestId', capturedGuestId);
      if (capturedGuestAccessToken) formData.append('guestAccessToken', capturedGuestAccessToken);

      const res = await conTopeDeEspera(uploadEntretenimientoMedia(formData));

      if (res.success) {
        const mediaUrl = res.media?.url || '';
        setProgress(100);
        setUploadedPostUrl(mediaUrl);
        setQrCodeUrl(mediaUrl);
        setGuardadoEnEsteEquipo(false);
        // Guardada no es publicada: si quedó esperando al equipo, se dice tal cual.
        const esperaAlEquipo = res.muro?.estado === 'pendiente_aprobacion' && res.muro.sinRevisar;
        setAvisoDelMuro(esperaAlEquipo ? 'Tu video quedó guardado y está esperando la aprobación del equipo para salir en el muro.' : null);
        setUploadError(null);
        setLocalStatus('done');
        // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
        await updateEntertainmentSessionStatus(
          fiestaId,
          'plataforma360',
          'done',
          { mediaUrl, lastError: null, ...(capturaDeLaSesion ? { captureId: capturaDeLaSesion } : {}) },
          capturedAccessToken
        ).catch(() => undefined);
        speak(esperaAlEquipo ? 'Tu video quedó guardado y espera la aprobación del equipo.' : "¡Buenísimo! Tu video ya está subido.");
        loadRecentVideos();

        // Auto reset after review seconds
        if (autoResetTimerRef.current) clearTimeout(autoResetTimerRef.current);
        autoResetTimerRef.current = setTimeout(() => {
          if (isLiveSession()) completeGuestCycle();
        }, (fiesta?.station.reviewSeconds || 20) * 1000);
      } else {
        throw new Error(res.error || 'Error de subida');
      }
    } catch (err: any) {
      console.warn('[Plataforma360] Error al subir video, comprobando política offline...', err);
      const errMessage = err?.message || 'Error de subida';
      const decision = classifyOfflineUploadError(errMessage);

      if (decision === 'permanent') {
        const message = errMessage || 'No se pudo subir el video.';
        setProgressMsg('No se pudo publicar tu video. Avisale al equipo.');
        setGuardadoEnEsteEquipo(false);
        setUploadError(message);
        setQrCodeUrl('');
        setLocalStatus('done');
        await updateEntertainmentSessionStatus(
          fiestaId,
          'plataforma360',
          'done',
          { lastError: message, ...(capturaDeLaSesion ? { captureId: capturaDeLaSesion } : {}) },
          capturedAccessToken,
        ).catch(() => undefined);
        speak("Tu video no se pudo publicar. Avisale al equipo.");
        return;
      }

      // Si es retryable (falla de conexión / timeout / corte de red)
      try {
        const ext = blob.type.includes('webm') ? '.webm' : '.mp4';
        await saveOfflineMedia({
          id: idDeLaCaptura,
          fiestaId,
          moduleId: 'plataforma-360',
          fileBlob: blob,
          fileName: `360-video-${Date.now()}${ext}`,
          mimeType: blob.type || 'video/mp4',
          authorName: 'Plataforma 360',
          guestId: capturedGuestId,
          guestAccessToken: capturedGuestAccessToken,
          accessToken: capturedAccessToken,
        });
        setGuardadoEnEsteEquipo(true);
        setUploadError(null);
        setProgress(100);
        setLocalStatus('done');
        speak("Tu video quedó guardado y se subirá cuando vuelva la señal.");
        if (autoResetTimerRef.current) clearTimeout(autoResetTimerRef.current);
        autoResetTimerRef.current = setTimeout(() => {
          if (isLiveSession()) completeGuestCycle();
        }, (fiesta?.station.reviewSeconds || 20) * 1000);
        return;
      } catch (fallbackErr: any) {
        console.error('[Plataforma360] Error al encolar en IndexedDB:', fallbackErr);
        const sinEspacio =
          fallbackErr?.name === 'QuotaExceededError' ||
          /quota|space|storage/i.test(String(fallbackErr?.message || ''));
        const message = sinEspacio
          ? 'Esta computadora se quedó sin lugar para guardar videos. Avisale al encargado.'
          : 'No se pudo guardar el video en esta computadora. Avisale al encargado antes de seguir.';
        setProgressMsg(message);
        setGuardadoEnEsteEquipo(false);
        setUploadError(message);
        setQrCodeUrl('');
        setLocalStatus('idle');
        return;
      }
    } finally {
      if (isLiveSession()) {
        setIsUploading(false);
      }
    }
  };

  // 4. Operator Handlers
  const handleOperatorStart = async () => {
    setOperatorError(null);
    const result = await startEntertainmentSession(
      fiestaId,
      'plataforma360',
      {
        duration: selectedDuration,
        vueltas360,
        countdownSeconds: fiesta?.station.countdownSeconds || 5,
        operatorName: fiesta?.station.operatorName,
        estiloEdicion360,
      },
      accessToken
    );
    if (!result.success) setOperatorError(result.error || 'No se pudo iniciar la plataforma 360.');
  };

  const handleOperatorReset = async () => {
    setOperatorError(null);
    const result = await resetEntertainmentSession(fiestaId, 'plataforma360', accessToken);
    if (!result.success) setOperatorError(result.error || 'No se pudo reiniciar la plataforma 360.');
  };

  if (isEventLoading || !fiesta) {
    return <PublicEntertainmentEventStatus isLoading={isEventLoading} error={loadError} />;
  }

  // Operator view UI
  if (role === 'operator') {
    return (
      <div className="min-h-screen bg-zinc-950 p-4 text-white sm:p-6">
        <div className="mx-auto max-w-md space-y-5">
          <AvisoDeFallaEnEstacion mensaje={session?.lastError} cuando={session?.lastErrorAt} />

          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <button onClick={() => router.back()} aria-label="Volver" title="Volver" className="rounded-lg p-2 transition hover:bg-white/10">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="flex items-center gap-2 text-base font-black uppercase tracking-wide text-violet-300">
              <Radio className="h-5 w-5 text-violet-300 motion-safe:animate-pulse" /> Operador 360
            </h1>
            <div className="w-9" />
          </div>

          <div className="space-y-5 rounded-lg border border-white/10 bg-zinc-900 p-5">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Estado del Brazo 360</p>
              <div className="flex items-center gap-3 rounded-lg border border-white/5 bg-black/30 px-4 py-3">
                <Radio className={`w-5 h-5 ${session?.status === 'idle' ? 'text-slate-500' : 'text-purple-500 animate-pulse'}`} />
                <span className="font-bold capitalize text-sm">{session?.status || 'Desconectado'}</span>
              </div>
            </div>

            {/* Music Upload */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Música de Fondo</p>
              <label className="flex h-12 items-center justify-center gap-2 rounded-lg border border-white/5 bg-black/20 px-4 text-xs font-bold transition hover:border-white/10 cursor-pointer text-purple-300">
                <Volume2 className="w-4 h-4" />
                Cargar Archivo MP3
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    // En una app real, esto debería subir a Storage y actualizar Firebase.
                    // Para el MVP y demostración rápida, alertamos que se cargó:
                    if (file) selectCustomAudio(file);
                  }}
                />
              </label>
            </div>

            {/* Duration selector */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Duración de Captura</p>
              <div className="grid grid-cols-3 gap-2">
                {DURATION_OPTIONS.map((d) => (
                  <button
                    key={d.value}
                    onClick={() => setSelectedDuration(d.value)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-lg border p-3 text-xs font-bold transition ${
                      selectedDuration === d.value
                        ? 'border-purple-500 bg-purple-500/10 text-purple-300'
                        : 'border-white/5 bg-black/20 text-slate-400 hover:border-white/10'
                    }`}
                  >
                    <span>{d.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Estilo de Edición 360 */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Estilo de Edición</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'lento_y_vuelta' as EstiloEdicion360, label: 'Lento y vuelta' },
                  { id: 'solo_camara_lenta' as EstiloEdicion360, label: 'Sólo cámara lenta' },
                  { id: 'normal' as EstiloEdicion360, label: 'Normal' },
                ].map((opcion) => (
                  <button
                    key={opcion.id}
                    type="button"
                    onClick={() => setEstiloEdicion360(opcion.id)}
                    className={`flex flex-col items-center justify-center text-center rounded-lg border p-3 text-xs font-bold transition ${
                      estiloEdicion360 === opcion.id
                        ? 'border-purple-500 bg-purple-500/20 text-purple-300 shadow-sm shadow-purple-500/20'
                        : 'border-white/5 bg-black/20 text-slate-400 hover:border-white/10'
                    }`}
                  >
                    <span>{opcion.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Vueltas del Brazo 360 */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Vueltas del Brazo</p>
              <div className="flex items-center justify-between rounded-lg border border-white/5 bg-black/30 px-4 py-3 text-xs font-bold text-purple-300">
                <span>Vueltas configuradas</span>
                <span className="text-sm font-black">{vueltas360} vueltas</span>
              </div>
            </div>

            {/* Remote commands */}
            <div className="space-y-3 pt-2">
              <button
                onClick={handleOperatorStart}
                disabled={session?.status && session.status !== 'idle' && session.status !== 'done'}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-violet-500 text-base font-black text-white transition hover:bg-violet-400 disabled:pointer-events-none disabled:opacity-50"
              >
                <Zap className="w-6 h-6 fill-white" />
                Iniciar cuenta regresiva
              </button>
              {operatorError && <p className="text-center text-xs font-bold text-rose-400">{operatorError}</p>}

              <button
                onClick={handleOperatorReset}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 text-sm font-bold text-slate-300 transition hover:bg-white/10"
              >
                <RefreshCw className="w-4 h-4" />
                Reiniciar sesion
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-zinc-900 p-4 text-center">
            <p className="text-xs text-slate-400">
              Esta pantalla graba con la camara web. El brazo 360 se opera fuera de esta aplicacion.
            </p>
          </div>

        </div>
      </div>
    );
  }

  // Display View UI
  return (
    <div className="fixed inset-0 bg-zinc-950 text-white flex flex-col overflow-hidden select-none">

      {/* HEADER */}
      <div className="absolute top-0 left-0 right-0 z-20 p-4 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
        <button type="button" onClick={() => router.back()} aria-label="Volver" title="Volver" className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 backdrop-blur-md transition hover:bg-white/20">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <div className="text-center drop-shadow-md">
          <h1 className="text-sm font-black uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-fuchsia-400">
            Plataforma 360°
          </h1>
          {fiesta && <p className="text-xs font-semibold text-zinc-300">{fiesta.eventName}</p>}
        </div>
        <div className="flex items-center gap-2">
          {role === 'operator' && localStatus === 'idle' && (
            <label className="flex h-11 items-center justify-center gap-2 rounded-lg bg-white/10 px-4 text-xs font-bold transition hover:bg-white/20 cursor-pointer text-purple-300">
              Música Cargable
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) selectCustomAudio(file);
                }}
              />
            </label>
          )}
          {customAudioUrl && (
            <audio id="custom-music" ref={customAudioRef} src={customAudioUrl} loop crossOrigin="anonymous" />
          )}

          {localStatus === 'idle' && (
            <>
              <button
                type="button"
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                aria-label={voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
                title={voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
                className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition ${
                  voiceEnabled ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' : 'bg-white/10 text-white'
                }`}
              >
                {voiceEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>
              <button type="button" onClick={toggleCamera} aria-label="Cambiar cámara" title="Cambiar cámara" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 backdrop-blur-md transition hover:bg-white/20">
                <RefreshCw className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* VIEWPORT AREA */}
      <div className="flex-1 relative w-full h-full flex items-center justify-center overflow-hidden bg-black">
        <GuiaPosicionamiento
          nombreInvitado={nombreInvitado}
          estado={localStatus}
          countdown={countdown}
          mensajeGuia={
            localStatus === 'idle'
              ? 'Subite a la plataforma y hacé tu mejor pose'
              : localStatus === 'recording'
              ? '¡El brazo está girando en cámara lenta!'
              : undefined
          }
        />

        {/* Idle Splash Screen */}
        {localStatus === 'idle' && (
          <div className="relative w-full h-full">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover opacity-35 ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-zinc-950/80">
              <div className="relative z-10 space-y-6 max-w-sm">
                {(() => {
                  const accentColor = fiesta?.station.accentColor || fiesta?.primaryColor || '#8b5cf6';
                  return (
                    <div
                      className="mx-auto flex h-20 w-20 items-center justify-center rounded-lg shadow-lg"
                      style={{ backgroundColor: accentColor, boxShadow: `0 10px 25px ${accentColor}40` }}
                    >
                      <Play className="w-10 h-10 text-white fill-white ml-1" />
                    </div>
                  );
                })()}
                <div className="space-y-2">
                  <h2 className="text-3xl font-black tracking-tight text-white md:text-4xl">Plataforma 360</h2>
                  <p className="text-sm text-zinc-300">Preparate. La plataforma empezará a girar y grabará en cámara lenta. ¡Hacé tu mejor pose!</p>
                  <div className="pt-1 flex justify-center">
                    <BotonComoFunciona clave="plataforma-360" variant="dark" />
                  </div>
                  {cameraError && <p className="text-sm text-rose-300" role="alert">{cameraError}</p>}
                </div>

                <div className="pt-4 space-y-3">
                  <button
                    onClick={() => startDisplayCapture(selectedDuration)}
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-white text-sm font-black text-zinc-950 transition hover:bg-zinc-200"
                  >
                    <Camera className="w-5 h-5" />
                    Grabar video
                  </button>

                  <div className="flex justify-center gap-1.5 overflow-x-auto py-2">
                    {DURATION_OPTIONS.map((d) => (
                      <button
                        key={d.value}
                        onClick={() => setSelectedDuration(d.value)}
                        className={`rounded-lg border px-3 py-1.5 text-[10px] font-black transition ${
                          selectedDuration === d.value
                            ? 'border-purple-500 bg-purple-500/20 text-purple-300'
                            : 'border-zinc-800 bg-zinc-900/60 text-zinc-400'
                        }`}
                      >
                        {d.value}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Countdown */}
        {localStatus === 'countdown' && (
          <div className="relative w-full h-full flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
            <div className="absolute inset-0 bg-black/40" />
            <AnimatePresence>
              {countdown !== null && (
                <motion.div
                  key={countdown}
                  initial={{ scale: 0.3, opacity: 0 }}
                  animate={{ scale: 1.3, opacity: 1 }}
                  exit={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="relative z-10"
                >
                  <span className="text-8xl font-black text-white sm:text-9xl">
                    {countdown}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Recording */}
        {localStatus === 'recording' && (
          <div className="relative w-full h-full flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />

            <div className="absolute bottom-10 left-10 right-10 z-10 flex flex-col items-center space-y-2">
              <span className="flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-black/60 px-4 py-1.5 text-sm font-black uppercase tracking-wide text-violet-200">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 motion-safe:animate-pulse" /> Grabando ({recordingTimeLeft}s)
              </span>
              <div className="w-full max-w-xs h-2 bg-zinc-900 rounded-full overflow-hidden border border-white/5">
                <motion.div
                  className="h-full bg-purple-500"
                  initial={{ width: 100 }}
                  animate={{ width: `${recordingProgress}%` }}
                  transition={{ ease: 'linear' }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Processing */}
        {localStatus === 'processing' && (
          <div className="absolute inset-0 z-40 bg-zinc-950 flex flex-col items-center justify-center text-center p-6">
            <Loader2 className="w-16 h-16 text-purple-500 animate-spin mb-4" />
            <h3 className="text-2xl font-black text-white mb-2">Procesando Video 360°...</h3>
            <p className="text-sm text-zinc-400 max-w-xs">{progressMsg}</p>
          </div>
        )}

        {/* Done / QR Screen */}
        {localStatus === 'done' && !uploadError && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-start gap-6 overflow-y-auto overscroll-contain bg-zinc-950 px-4 pb-8 pt-20 md:flex-row md:justify-center md:gap-8 md:p-6">

            {/* Video preview */}
            <div className="relative h-[52dvh] max-h-[32rem] w-auto max-w-full shrink-0 aspect-[9/16] overflow-hidden rounded-lg border border-white/10 bg-zinc-900 shadow-2xl md:h-[80dvh] md:max-h-[48rem]">
              {finalVideoUrl && (
                <video
                  src={finalVideoUrl}
                  className="w-full h-full object-cover"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
              )}
              <div className="absolute left-4 top-4 flex items-center gap-1 rounded-lg bg-violet-500 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-white">
                <Star className="w-3 h-3 text-white" /> Previsualizacion lista
              </div>
            </div>

            {/* QR sharing code */}
            <div className="flex flex-col items-center text-center space-y-6 max-w-xs">
              <div className="space-y-2">
                <h3 className="text-2xl font-black text-white">{fiesta?.station?.brandText || 'Guarda o comparte tu video'}</h3>
                <p className="text-sm text-zinc-400">{fiesta?.station?.qrCallout || 'Escanea el QR desde tu celular para abrir el enlace de esta captura web.'}</p>
                {avisoDelMuro && (
                  <p data-testid="aviso-foto-pendiente" className="rounded-xl bg-amber-500/15 px-3 py-2 text-sm font-bold text-amber-300">{avisoDelMuro}</p>
                )}
              </div>

              {/* QR Container */}
              {guardadoEnEsteEquipo ? (
                <div className="bg-emerald-950/80 border border-emerald-500/30 text-emerald-200 p-6 rounded-3xl shadow-2xl text-center space-y-2 max-w-xs">
                  <p className="text-sm font-black uppercase tracking-wider text-emerald-400">Video guardado en este equipo</p>
                  <p className="text-xs text-emerald-300/90 leading-relaxed">
                    Tu video quedó guardado en este equipo y se subirá cuando vuelva la señal.
                  </p>
                </div>
              ) : (
                <div className="bg-white p-4 rounded-3xl shadow-2xl relative">
                  <QrRecuerdo qrCodeUrl={qrCodeUrl} error={uploadError} />
                </div>
              )}

              <div className="space-y-3 w-full">
                {fiesta?.station.allowGuestRetake && fiesta.station.maxRetakes > 0 && retakesCount < fiesta.station.maxRetakes && (
                  <button
                    onClick={handleGuestRetake}
                    className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm border border-white/10 transition flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" /> Grabar otro video
                  </button>
                )}
                {role !== 'operator' && (
                  <div className="pt-2 flex flex-col items-center gap-1.5 border-t border-white/10 w-full text-center">
                    <div className="text-[11px] font-bold text-zinc-300 flex items-center gap-1.5 justify-center">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>{fiesta?.station?.footerText || 'Esto lo hizo AK Producciones'}</span>
                    </div>
                    <a
                      href={`https://wa.me/${AK_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                        fiesta?.station?.shareMessage ||
                        `¡Hola AK Producciones! Me grabé en la Plataforma 360 de la fiesta de ${fiesta?.eventName || 'un evento'} y me encantó. Quería consultarles para mi propio evento.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Escribinos por WhatsApp</span>
                    </a>
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {localStatus === 'done' && uploadError && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-start gap-6 overflow-y-auto overscroll-contain bg-zinc-950 px-4 pb-8 pt-20 text-center md:justify-center md:p-6">
            <div className="h-[52dvh] max-h-[32rem] w-auto max-w-full shrink-0 aspect-[9/16] overflow-hidden rounded-lg border border-white/10 bg-black md:h-[72dvh] md:max-h-[44rem]">
              {finalVideoUrl && <video src={finalVideoUrl} controls loop playsInline className="h-full w-full object-cover" />}
            </div>
            <div className="max-w-md">
              <h3 className="text-2xl font-black text-white">No se pudo publicar el video</h3>
              <p className="mt-2 text-sm text-rose-300">{uploadError}</p>
              <p className="mt-2 text-sm text-zinc-400">Reintentá la subida o avisale al equipo. No mostramos un QR hasta tener un enlace válido.</p>
            </div>
            <div className="flex w-full max-w-sm flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => pendingVideoBlob && handleVideoUpload(pendingVideoBlob)}
                disabled={!pendingVideoBlob || isUploading}
                className="h-14 flex-1 rounded-lg bg-purple-600 px-5 font-black text-white hover:bg-purple-500 disabled:opacity-50"
              >
                {isUploading ? 'Subiendo...' : 'Reintentar subida'}
              </button>
              <button
                type="button"
                onClick={completeGuestCycle}
                className="h-14 flex-1 rounded-lg border border-white/15 bg-white/5 px-5 font-bold text-white hover:bg-white/10"
              >
                Grabar otro
              </button>
            </div>
          </div>
        )}

      </div>

      {/* RECENT VIDEOS PREVIEW */}
      {localStatus === 'idle' && recentVideos.length > 0 && (
        <div className="absolute bottom-20 left-0 right-0 max-w-md mx-auto px-4 space-y-2 z-10">
          <p className="text-xs font-black uppercase text-center text-zinc-400 tracking-wider">Últimos Videos Subidos</p>
          <div className="grid grid-cols-4 gap-2">
            {recentVideos.map((post) => (
              <div key={post.id} className="aspect-[9/16] bg-zinc-900 rounded-lg overflow-hidden border border-white/5 relative">
                <video src={post.imageUrl} className="w-full h-full object-cover" autoPlay muted loop playsInline />
              </div>
            ))}
          </div>
        </div>
      )}

      <KioskUnlockButton />
      <SyncStatusIndicator
        fiestaId={fiestaId}
        moduleId="plataforma-360"
        accessToken={accessToken}
        guestId={guestId}
        guestAccessToken={guestAccessToken}
      />
      <div className="pt-2 text-center"><AvisoDeDatos para="invitado" /></div>
</div>
  );
}
