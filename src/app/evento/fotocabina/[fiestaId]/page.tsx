'use client';
import { AK_WHATSAPP_NUMBER } from '@/lib/public-contact';

import { useCallback, useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  SwitchCamera,
  Download,
  Send,
  ArrowLeft,
  Loader2,
  PartyPopper,
  RefreshCw,
  Volume2,
  VolumeX,
  FileImage,
  Radio,
  Zap,
  Check,
  Printer,
  Share2,
  MessageCircle,
  Sparkles,
  Edit3,
  Film,
} from 'lucide-react';
import { QrRecuerdo } from '@/components/entretenimiento/QrRecuerdo';
import { AvisoDeFallaEnEstacion } from '@/components/entretenimiento/AvisoDeFallaEnEstacion';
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
import { isVideoFrameReady, asegurarCuadroDeVideo } from '@/lib/entertainment/camera-readiness';
import { appendCommercialAttribution } from '@/lib/commercial/acquisition';
import { QuinceaneraLeadPrompt } from '@/components/public/QuinceaneraLeadPrompt';
import { saveOfflineMedia, nuevoIdDeCaptura } from '@/lib/offline/offline-db';
import { classifyOfflineUploadError } from '@/lib/offline/offline-upload-policy';
import { SyncStatusIndicator } from '@/components/offline/sync-status-indicator';
import {
  componerTiraDeFotos,
  FOTOS_POR_TANDA,
  SEGUNDOS_PRIMERA_FOTO,
  GUIA_POR_FOTO,
} from '@/lib/entretenimiento/tira-fotocabina';
import { imprimirRecuerdo, type TamanoPapelImpresion, type DisenoImpresion } from '@/lib/entretenimiento/imprimir-recuerdo';
import { dibujarMarcoDinamico } from '@/lib/entretenimiento/marcos-dinamicos';
import { LienzoDibujoCompartido, type LienzoDibujoHandles } from '@/components/entretenimiento/LienzoDibujoCompartido';
import { waitForInitialPublicLoad } from '@/lib/public-experience/wait-for-initial-public-load';
import { parseEventDate } from '@/lib/public-experience/event-date';
import { aplicarFiltroBelleza } from '@/lib/entretenimiento/filtro-belleza';
import { aplicarEstiloAK } from '@/lib/entretenimiento/estilo-ak';
import { obtenerEstiloFotosAK } from '@/app/actions/estilo-fotos';
import {
  obtenerModosCapturaHabilitados,
  obtenerDimensionesPorOrientacion,
  METADATOS_MODOS_CAPTURA,
} from '@/lib/entretenimiento/modos-captura';
import {
  aplicarChromaKey,
  procesarFondoCanvas,
  cargarSegmentadorSinTela,
  type OpcionFondo,
} from '@/lib/entretenimiento/segmentacion-fondo';
import { usePantallaPrendida } from '@/hooks/use-pantalla-prendida';
import { cargarDetectorDeCaras, detectarCarasEnFuente, dibujarFiltroDeCara, reflejarCarasEnHorizontal, FILTROS_DISPONIBLES, iniciarNuevoIntentoRuleta } from '@/lib/entretenimiento/filtros-cara';
import { explicarFallaDeCamara } from '@/lib/entertainment/falla-de-camara';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';

const FRAMES = [
  { id: 'none', label: 'Sin Marco', bg: 'transparent' },
  { id: 'golden', label: 'Dorado', bg: 'border-[16px] border-amber-400/80 rounded-3xl' },
  { id: 'neon', label: 'Neón', bg: 'border-[12px] border-purple-500/80 shadow-[inset_0_0_20px_#a855f7] rounded-3xl' },
  { id: 'flowers', label: 'Flores', bg: 'border-[16px] border-pink-400/80 rounded-3xl' },
  { id: 'ak_brand', label: 'AK Brand', bg: 'border-b-[40px] border-zinc-900 rounded-b-3xl' },
  { id: 'animado', label: 'Marco Dinámico', bg: 'border-[16px] border-amber-500 rounded-3xl' },
];

const STICKERS = ['★', '♡', '✦', '✧', 'AK', '15', 'VIP', 'Love', 'Party', 'Smile', 'Wow', 'Gold'];

export default function FotocabinaPage() {
  usePantallaPrendida();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fiestaId = params.fiestaId as string;
  const role = searchParams.get('role') || 'display'; // 'display' | 'operator'
  const accessToken = searchParams.get('access') || undefined;
  const guestId = searchParams.get('guestId') || undefined;
  const guestAccessToken = searchParams.get('guestAccessToken') || searchParams.get('token') || undefined;

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamFacingRef = useRef<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const takePhotoRef = useRef<() => void>(() => undefined);
  const retakeRef = useRef<() => void>(() => undefined);
  const acceptAndPublishRef = useRef<() => void>(() => undefined);
  const localStatusRef = useRef<'idle' | 'countdown' | 'recording' | 'processing' | 'done'>('idle');

  const [fiesta, setFiesta] = useState<PublicEntertainmentEvent | null>(null);
  const [isEventLoading, setIsEventLoading] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [selectedFrame, setSelectedFrame] = useState('none');
  const [activeStickers, setActiveStickers] = useState<string[]>([]);
  const [selectedFiltroCara, setSelectedFiltroCara] = useState<string | null>(null);
  const carasDetectadasRef = useRef<any[]>([]);

  useEffect(() => {
    if (selectedFiltroCara) {
      if (selectedFiltroCara === 'ruleta_invitado') {
        iniciarNuevoIntentoRuleta();
      }
      void cargarDetectorDeCaras();
    }
  }, [selectedFiltroCara]);
  const [mostrarOpciones, setMostrarOpciones] = useState(false);
  const toggleSticker = (s: string) => {
    setActiveStickers((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };
  const [fondoVirtual, setFondoVirtual] = useState<OpcionFondo>({ id: 'ninguno', nombre: 'Sin fondo', tipo: 'ninguno' });
  const recorteSinTela = fiesta?.station.recorteSinTela ?? false;
  const [recorteSinTelaActivo, setRecorteSinTelaActivo] = useState<boolean>(false);

  useEffect(() => {
    if (fiesta?.station.recorteSinTela !== undefined) {
      setRecorteSinTelaActivo(fiesta.station.recorteSinTela);
      if (fiesta.station.recorteSinTela) {
        cargarSegmentadorSinTela();
      }
    }
  }, [fiesta?.station.recorteSinTela]);

  const imagenFondoRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (fiesta?.imagenFondoUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = fiesta.imagenFondoUrl;
      img.onload = () => {
        imagenFondoRef.current = img;
      };
    } else {
      imagenFondoRef.current = null;
    }
  }, [fiesta?.imagenFondoUrl]);

  // Bucle de vista previa en vivo sobre el canvas de espera y countdown
  useEffect(() => {
    let animId: number;
    const renderLivePreview = () => {
      const video = videoRef.current;
      const canvas = previewCanvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          if (facingMode === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
          }
          procesarFondoCanvas({
            canvasDestino: canvas,
            videoOrigen: video,
            fondoSeleccionado: fondoVirtual,
            imagenFondo: fondoVirtual.tipo === 'imagen' ? imagenFondoRef.current : null,
            toleranciaChroma: 90,
            recorteSinTela: recorteSinTelaActivo,
          });
          ctx.restore();
        }
      }
      animId = requestAnimationFrame(renderLivePreview);
    };
    animId = requestAnimationFrame(renderLivePreview);
    return () => cancelAnimationFrame(animId);
  }, [fondoVirtual, facingMode, recorteSinTelaActivo]);

  // Sync
  const [session, setSession] = useState<EntertainmentSession | null>(null);
  const [localStatus, setLocalStatus] = useState<'idle' | 'countdown' | 'recording' | 'processing' | 'done'>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [avisoDelMuro, setAvisoDelMuro] = useState<string | null>(null);
  const [guardadaEnEsteEquipo, setGuardadaEnEsteEquipo] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avisoDeImpresion, setAvisoDeImpresion] = useState<string | null>(null);
  const [photoSessionId, setPhotoSessionId] = useState<string>(() => `cab_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
  const currentPhotoSessionIdRef = useRef<string>(photoSessionId);
  const sesionCaptureIdRef = useRef<string | undefined>(undefined);
  const resetTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    currentPhotoSessionIdRef.current = photoSessionId;
  }, [photoSessionId]);

  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [estiloAK, setEstiloAK] = useState<any>(null);

  useEffect(() => {
    void obtenerEstiloFotosAK().then((estilo) => {
      if (estilo) setEstiloAK(estilo);
    });
  }, []);

  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');

  // Tanda de fotos, como las cabinas clasicas: se sacan varias seguidas y
  // recien al final se arma el recuerdo con todas juntas.
  const [fotosDeLaTanda, setFotosDeLaTanda] = useState<string[]>([]);
  const [fotoEnCurso, setFotoEnCurso] = useState(0);
  const fotosDeLaTandaRef = useRef<string[]>([]);
  const [isPrinting, setIsPrinting] = useState(false);
  // Marca que la copia automatica ya salio, para que no se dispare dos veces
  // al volver a dibujarse la pantalla y para poder ofrecer "otra copia".
  const [yaSeImprimio, setYaSeImprimio] = useState(false);
  // Cantidad de copias que el operador configuró en copiasImpresion (default 1).
  const copiasImpresion = Math.max(1, Math.min(10, fiesta?.station.copiasImpresion ?? 1));
  // Tamaño de papel configurado en la estación (default '10x15').
  const tamanoPapel: TamanoPapelImpresion = (fiesta?.station.tamanoPapel as TamanoPapelImpresion) || '10x15';
  // Diseño de la hoja de impresión ('una' | 'dos' | 'tira', default 'tira').
  const disenoImpresion: DisenoImpresion = fiesta?.station.disenoImpresion || 'tira';
  // Efecto / velocidad del recuerdo ('normal' | 'boomerang'). Si viene 'lenta' guardada, se trata como 'normal'.
  const velocidadRecuerdoRaw = fiesta?.station.velocidadRecuerdo || 'normal';
  const velocidadRecuerdo: 'normal' | 'boomerang' = velocidadRecuerdoRaw === 'boomerang' ? 'boomerang' : 'normal';
  const lienzoDibujoRef = useRef<LienzoDibujoHandles | null>(null);
  const [mostrarLienzoDibujo, setMostrarLienzoDibujo] = useState(false);
  const [videoRecuerdoUrl, setVideoRecuerdoUrl] = useState<string | null>(null);
  const [duracionToma, setDuracionToma] = useState<number>(0);
  const [duracionVideo, setDuracionVideo] = useState<number>(0);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);

  // Si el cliente no contrato el muro, el recuerdo no tiene a donde subir: la
  // cabina lo imprime ahi mismo en vez de dejar al invitado con las manos vacias.
  const hayMuro = fiesta?.socialWallEnabled !== false;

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
    } catch (e) {
      console.error('SpeechSynthesis error:', e);
    }
  };

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playBeep = (freq = 880, duration = 0.1) => {
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioContextCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {}
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, []);

  // Bandera de desmontado: si se sale de la pantalla mientras el navegador pide el permiso,
  // lo que llega después se apaga en vez de quedar prendido.
  const desmontadoRef = useRef(false);
  useEffect(() => {
    desmontadoRef.current = false;
    return () => {
      desmontadoRef.current = true;
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
      audioCtxRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (videoRecuerdoUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(videoRecuerdoUrl);
      }
    };
  }, [videoRecuerdoUrl]);

  const startCamera = useCallback(async () => {
    setErrorMsg(null);
    // Este efecto se vuelve a disparar en cada cambio de estado (espera, cuenta, foto).
    // Si la señal sigue viva y es de la misma cámara, no se la corta: se la vuelve a
    // enganchar al video si hace falta. Cortarla y pedirla de nuevo dejaba un video
    // sin cuadro justo cuando se dibujaba la foto.
    const viva = streamRef.current;
    if (
      viva
      && streamFacingRef.current === facingMode
      && viva.getVideoTracks().some((t) => t.readyState === 'live')
    ) {
      if (videoRef.current && videoRef.current.srcObject !== viva) videoRef.current.srcObject = viva;
      return;
    }
    stopCamera();
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1080 }, height: { ideal: 1920 } },
        audio: false
      });
      if (desmontadoRef.current) {
        mediaStream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = mediaStream;
      streamFacingRef.current = facingMode;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      const cameraError = explicarFallaDeCamara(err);
      setErrorMsg(cameraError);
      void updateEntertainmentSessionStatus(
        fiestaId,
        'fotocabina',
        'idle',
        { lastError: cameraError },
        accessToken,
      ).catch((statusError) => console.error('No se pudo avisar la falla de cámara al operador:', statusError));
    }
  }, [accessToken, facingMode, fiestaId, stopCamera]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // 1. Load details
  useEffect(() => {
    let active = true;
    setFiesta(null);
    setErrorMsg(null);
    setIsEventLoading(true);
    const loadTask = getPublicEntertainmentEvent(fiestaId, 'fotocabina', accessToken)
      .then((result) => {
        if (!active) return;
        if (result.success && result.event) {
          setFiesta(result.event);
          setErrorMsg(null);
        } else {
          setErrorMsg(result.error || 'No se pudo abrir esta estación.');
        }
      })
      .catch(() => {
        if (active) setErrorMsg('No se pudo abrir esta estación.');
      });

    void waitForInitialPublicLoad(loadTask).then((result) => {
      if (!active) return;
      if (result === 'timeout') setErrorMsg('La validacion del evento demoro demasiado. Intenta nuevamente.');
      setIsEventLoading(false);
    });

    return () => {
      active = false;
    };
  }, [accessToken, fiestaId]);

  useEffect(() => {
    localStatusRef.current = localStatus;
  }, [localStatus]);

  // Keep one remote-control channel alive during the full capture workflow.
  useEffect(() => {
    let pollInFlight = false;
    const interval = setInterval(async () => {
      if (pollInFlight) return;
      pollInFlight = true;
      try {
        const s = await getEntertainmentSession(fiestaId, 'fotocabina', accessToken);
        setSession(s);

        const currentStatus = localStatusRef.current;
        if (role === 'display' && s && s.status !== currentStatus) {
          if (s.status === 'countdown' && currentStatus === 'idle') {
            const frameToUse = s.settings?.frameId || 'none';
            setSelectedFrame(frameToUse);
            takePhotoRef.current();
          } else if (s.status === 'idle') {
            retakeRef.current();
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

  // 2. Camera controller for display
  useEffect(() => {
    if (fiesta && role === 'display' && (localStatus === 'idle' || localStatus === 'countdown' || localStatus === 'recording')) {
      startCamera();
    } else {
      stopCamera();
    }
  }, [fiesta, localStatus, role, startCamera, stopCamera]);

  const toggleCamera = () => {
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  };

  /**
   * Captura una ráfaga de cuadros desde la cámara para generar efectos de video
   * (boomerang) en la fotocabina.
   */
  const capturarCuadrosDeCamara = useCallback(async (duracionSec = 2, totalCuadros = 12): Promise<HTMLCanvasElement[]> => {
    const video = videoRef.current;
    if (!video || !isVideoFrameReady(video)) return [];

    const frames: HTMLCanvasElement[] = [];
    const intervalMs = Math.max(20, Math.floor((duracionSec * 1000) / totalCuadros));

    return new Promise((resolve) => {
      let count = 0;
      const timer = setInterval(() => {
        if (!video) {
          clearInterval(timer);
          resolve(frames);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 720;
        canvas.height = video.videoHeight || 1280;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (facingMode === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
          }
          if (fondoVirtual && fondoVirtual.tipo !== 'ninguno') {
            procesarFondoCanvas({
              canvasDestino: canvas,
              videoOrigen: video,
              fondoSeleccionado: fondoVirtual,
              imagenFondo: fondoVirtual.tipo === 'imagen' ? imagenFondoRef.current : null,
              toleranciaChroma: 90,
              recorteSinTela: recorteSinTelaActivo,
            });
          } else {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          }
          if (fiesta?.station.enableBeautyFilter) {
            aplicarFiltroBelleza(ctx, canvas.width, canvas.height);
          }
          if (fiesta?.station.enableChromaKey) {
            aplicarChromaKey(ctx, canvas.width, canvas.height);
          }
          if (selectedFiltroCara) {
            carasDetectadasRef.current = detectarCarasEnFuente(video, Date.now());
            dibujarFiltroDeCara(ctx, video, selectedFiltroCara, facingMode === 'user' ? reflejarCarasEnHorizontal(carasDetectadasRef.current, canvas.width) : carasDetectadasRef.current, {
              nombreAgasajado: fiesta?.nombreAgasajado,
              tipoCelebracion: fiesta?.tipoCelebracion,
              primaryColor: fiesta?.primaryColor,
            });
          }
    drawFrameOverlay(ctx, canvas.width, canvas.height, count / totalCuadros);
        }
        frames.push(canvas);
        count++;
        if (count >= totalCuadros) {
          clearInterval(timer);
          resolve(frames);
        }
      }, intervalMs);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode, fiesta?.station.enableBeautyFilter, fiesta?.station.enableChromaKey, fondoVirtual, recorteSinTelaActivo]);

  /**
   * Procesa la ráfaga de cuadros para generar el video del recuerdo:
   * - Con 'boomerang', los cuadros van de ida y vuelta en bucle (rebote, como en Bogue).
   * - Con 'normal', se preserva el flujo habitual.
   */
  const procesarVideoRecuerdo = useCallback(async (frames: HTMLCanvasElement[], duracionTomaSec = 2) => {
    if (frames.length === 0) return null;

    let framesAProcesar = [...frames];
    let targetDurationSec = duracionTomaSec;

    if (velocidadRecuerdo === 'boomerang') {
      // Con boomerang, los cuadros van hacia adelante y después al revés (rebote como en Bogue)
      const loop: HTMLCanvasElement[] = [...frames];
      for (let i = frames.length - 2; i > 0; i--) {
        loop.push(frames[i]);
      }
      framesAProcesar = loop;
      targetDurationSec = Math.round((framesAProcesar.length / frames.length) * duracionTomaSec * 10) / 10;
    }

    setDuracionToma(duracionTomaSec);
    setDuracionVideo(targetDurationSec);

    const drawCanvas = document.createElement('canvas');
    drawCanvas.width = frames[0].width || 720;
    drawCanvas.height = frames[0].height || 1280;
    const ctx = drawCanvas.getContext('2d');
    if (!ctx) return null;

    // Calcular outputFps para que el video resultante dure targetDurationSec (camino de plataforma 360)
    const outputFps = framesAProcesar.length / targetDurationSec;
    const canvasStream = drawCanvas.captureStream ? drawCanvas.captureStream(Math.max(10, Math.floor(outputFps))) : null;

    let mimeType = 'video/webm';
    const supportedTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    if (typeof MediaRecorder !== 'undefined') {
      for (const t of supportedTypes) {
        if (MediaRecorder.isTypeSupported(t)) {
          mimeType = t;
          break;
        }
      }
    }

    try {
      if (typeof MediaRecorder === 'undefined' || !canvasStream) {
        setErrorMsg('Tu navegador no soporta la grabación de video recuerdo en este dispositivo. Se conservará la foto real.');
        return null;
      }

      const mediaRecorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: 2500000 });
      mediaRecorderRef.current = mediaRecorder;
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      return new Promise<{ blob: Blob; url: string; duracionToma: number; duracionVideo: number }>((resolve) => {
        mediaRecorder.onstop = () => {
          const vBlob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(vBlob);
          setVideoRecuerdoUrl(url);
          setVideoBlob(vBlob);
          resolve({ blob: vBlob, url, duracionToma: duracionTomaSec, duracionVideo: targetDurationSec });
        };

        mediaRecorder.start();

        let frameIndex = 0;
        const renderInterval = Math.max(16, (targetDurationSec * 1000) / framesAProcesar.length);

        const drawFrame = () => {
          if (frameIndex >= framesAProcesar.length) {
            mediaRecorder.stop();
            return;
          }
          ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
          ctx.drawImage(framesAProcesar[frameIndex], 0, 0);
          frameIndex++;
          setTimeout(drawFrame, renderInterval);
        };

        drawFrame();
      });
    } catch (e) {
      console.error('Error procesando video recuerdo en fotocabina:', e);
      return null;
    }
  }, [velocidadRecuerdo]);

  // 3. Capture workflow
  // Arranca la tanda desde cero. Cada disparo encadena el siguiente hasta
  // completar las tres fotos, y recien ahi se arma el recuerdo.
  const takePhoto = async () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    fotosDeLaTandaRef.current = [];
    setFotosDeLaTanda([]);
    setFotoEnCurso(1);
    await correrCuentaRegresiva(1);
  };

  const correrCuentaRegresiva = async (numeroDeFoto = 1) => {
    setLocalStatus('countdown');
    if (role === 'display' && (typeof navigator === 'undefined' || navigator.onLine)) {
      // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
      void updateEntertainmentSessionStatus(fiestaId, 'fotocabina', 'countdown', {}, accessToken).catch(() => undefined);
    }

    // La primera cuenta es larga para que se acomoden; despues se acorta para
    // no hacer cola.
    const primerConteo = fiesta?.station.segundosCuentaRegresiva || SEGUNDOS_PRIMERA_FOTO;
    let currentCount = numeroDeFoto === 1
      ? primerConteo
      : (fiesta?.station.countdownSeconds || 4);
    setCountdown(currentCount);
    playBeep();
    speak(GUIA_POR_FOTO[numeroDeFoto - 1] || '¡Preparate!');

    const interval = setInterval(async () => {
      currentCount -= 1;
      if (currentCount > 0) {
        setCountdown(currentCount);
        playBeep();
        // Solo se cantan los ultimos cinco numeros: contar en voz alta desde
        // diez es cansador y tapa la musica del salon.
        if (currentCount <= 5) speak(String(currentCount));
      } else {
        clearInterval(interval);
        setCountdown(null);
        playBeep(1200, 0.3); // High beep for capture
        speak("¡Sonríe!");
        captureToCanvas();
      }
    }, 1000);
  };

  const captureToCanvas = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    // El video está oculto: el navegador puede dejarlo en pausa con la señal viva, y
    // dibujarlo así da un cuadro negro. Se lo vuelve a enganchar si hace falta, se lo
    // pone a andar y se espera un cuadro real. Si no hay, se avisa y NO se guarda nada.
    if (streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
    try {
      await asegurarCuadroDeVideo(videoRef.current);
    } catch {
      setErrorMsg('La cámara no está entregando imagen. Toca "Reintentar cámara" para volver a intentarlo.');
      setLocalStatus('idle');
      return;
    }
    if (!videoRef.current || !canvasRef.current || !isVideoFrameReady(videoRef.current)) {
      setErrorMsg('La cámara todavía se está preparando. Intenta nuevamente en un instante.');
      setLocalStatus('idle');
      return;
    }

    /**
     * PRIMERO SE SACA LA FOTO. El aviso a la base viene despues.
     *
     * Antes esto estaba al reves: se avisaba a la base y se esperaba la
     * respuesta, y recien despues se leia la camara. En ese rato la pantalla ya
     * habia cambiado de estado, el recuadro de la camara se habia ido del DOM, y
     * la linea siguiente reventaba con `Cannot read properties of null (reading
     * 'videoWidth')`. **La fotocabina quedaba en negro**: el invitado apretaba,
     * la pantalla se apagaba y no salia ninguna foto.
     *
     * Se vio abriendo la fotocabina en un navegador y disparando la tanda. En el
     * codigo no se veia: el control de arriba comprueba que la camara este, pero
     * la comprobacion valia para el instante anterior a la espera.
     */
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    setLocalStatus('recording');
    setFlash(true);
    setTimeout(() => setFlash(false), 300);

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    if (fondoVirtual && fondoVirtual.tipo !== 'ninguno') {
      procesarFondoCanvas({
        canvasDestino: canvas,
        videoOrigen: video,
        fondoSeleccionado: fondoVirtual,
        imagenFondo: fondoVirtual.tipo === 'imagen' ? imagenFondoRef.current : null,
        toleranciaChroma: 90,
        recorteSinTela: recorteSinTelaActivo,
      });
    } else {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Aplicar filtros configurados de la estación (Estilo AK / Filtro de belleza)
    const estiloActivo = fiesta?.station.enableEstiloAK !== false && estiloAK !== null;
    if (estiloActivo && estiloAK) {
      const caras = carasDetectadasRef.current || (video ? detectarCarasEnFuente(video, Date.now()) : []);
      aplicarEstiloAK(ctx, canvas.width, canvas.height, estiloAK, caras);
    } else if (fiesta?.station.enableBeautyFilter) {
      aplicarFiltroBelleza(ctx, canvas.width, canvas.height);
    }
    if (fiesta?.station.enableChromaKey) {
      aplicarChromaKey(ctx, canvas.width, canvas.height);
    }
    if (selectedFiltroCara) {
      carasDetectadasRef.current = detectarCarasEnFuente(video, Date.now());
      dibujarFiltroDeCara(ctx, video, selectedFiltroCara, facingMode === 'user' ? reflejarCarasEnHorizontal(carasDetectadasRef.current, canvas.width) : carasDetectadasRef.current, {
        nombreAgasajado: fiesta?.nombreAgasajado,
        tipoCelebracion: fiesta?.tipoCelebracion,
        primaryColor: fiesta?.primaryColor,
      });
    }

    // El marco va en cada foto; el nombre del evento no, porque en el recuerdo
    // final va una sola vez abajo y repetirlo tres veces queda cargado.
    drawFrameOverlay(ctx, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

    // Con la foto ya sacada, se le avisa a la base. Si la base tarda o falla, la
    // foto ya esta: el invitado no pierde su recuerdo por un problema de red.
    void updateEntertainmentSessionStatus(fiestaId, 'fotocabina', 'recording', {}, accessToken).then((res) => {
      if (res?.captureId) {
        sesionCaptureIdRef.current = res.captureId;
      }
    }).catch(() => undefined);

    const tanda = [...fotosDeLaTandaRef.current, dataUrl];
    fotosDeLaTandaRef.current = tanda;
    setFotosDeLaTanda(tanda);

    const limiteFotos = fiesta?.station.fotosPorTanda || FOTOS_POR_TANDA;

    if (tanda.length < limiteFotos) {
      // Todavia faltan fotos: se muestra la que salio un instante y sigue la
      // tanda sola, sin que el invitado tenga que tocar nada.
      const siguiente = tanda.length + 1;
      setFotoEnCurso(siguiente);
      // Se queda en 'countdown' sin numero: sigue viendose la camara y la guia
      // mientras el invitado cambia la pose. Si se pasa a otro
      // estado, la pantalla queda en negro entre foto y foto.
      setLocalStatus('countdown');
      setCountdown(null);
      // Si en esos 1,8 segundos el invitado tocó "volver" o empezó otra tanda, este aviso ya no es
      // suyo: sin la comparación arrancaba una cuenta regresiva fantasma sobre la tanda nueva.
      const tandaDeEstaFoto = currentPhotoSessionIdRef.current;
      setTimeout(() => {
        if (currentPhotoSessionIdRef.current === tandaDeEstaFoto) void correrCuentaRegresiva(siguiente);
      }, 1800);
      return;
    }

    stopCamera();
    setLocalStatus('processing');
    if (typeof navigator === 'undefined' || navigator.onLine) {
      // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
      void updateEntertainmentSessionStatus(fiestaId, 'fotocabina', 'processing', {}, accessToken).catch(() => undefined);
    }

    try {
      const recuerdo = await componerTiraDeFotos({
        fotos: tanda,
        nombreDelEvento: fiesta?.eventName || '',
        nombreHomenajeado: fiesta?.nombreAgasajado || '',
        motivoDelEvento: fiesta?.tipoCelebracion || '',
        fechaDelEvento: fiesta?.eventDate || '',
        colorDeAcento: fiesta?.primaryColor || fiesta?.station.accentColor || '#d97706',
        colorFondo: fiesta?.colorFondo,
        imagenFondoUrl: fiesta?.imagenFondoUrl,
        textoDeMarca: watermarkEnabled ? (fiesta?.station.brandText || 'AK Producciones') : undefined,
        overlayName: fiesta?.station.overlayName,
        marcoOverlayUrl: fiesta?.papeleriaIA?.marcoFotocabina?.url || undefined,
        printLayout: disenoImpresion === 'una' ? 'single_photo' : undefined,
      });
      setCapturedImage(recuerdo);
    } catch (err) {
      // Si el armado falla, al menos queda la ultima foto: peor es dejar al
      // invitado sin nada despues de haberse sacado las fotos.
      setCapturedImage(dataUrl);
      setErrorMsg('No se pudo armar la tira con las fotos. Queda la última.');
    }

    // Si la estación tiene configurada velocidad de recuerdo (boomerang),
    // procesamos los cuadros para generar el video resultante.
    if (velocidadRecuerdo === 'boomerang') {
      const duracionTomaSec = 2;
      const canvasFotos: HTMLCanvasElement[] = [];
      for (const fUrl of tanda) {
        const c = document.createElement('canvas');
        c.width = canvas.width || 720;
        c.height = canvas.height || 1280;
        const cCtx = c.getContext('2d');
        const img = new Image();
        img.src = fUrl;
        try {
          await img.decode();
        } catch {}
        cCtx?.drawImage(img, 0, 0);
        canvasFotos.push(c);
      }
      void procesarVideoRecuerdo(canvasFotos.length > 0 ? canvasFotos : [canvas], duracionTomaSec);
    }

    setLocalStatus('done');
    if (typeof navigator === 'undefined' || navigator.onLine) {
      // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
      void updateEntertainmentSessionStatus(
        fiestaId,
        'fotocabina',
        'done',
        { reviewPending: true },
        accessToken
      ).catch(() => undefined);
    }

    if (fiesta?.station.autoPublish || !hayMuro || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setTimeout(() => {
        acceptAndPublishRef.current();
      }, 100);
    }
  };

  /**
   * Sin muro contratado no hay a donde subir: se imprime en la cabina. Se abre
   * una ventana con la hoja sola para no arrastrar la pantalla del kiosco a la
   * impresora.
   */
  const handleImprimir = (esAutomatica = false) => {
    if (!capturedImage) return;
    setIsPrinting(true);
    setYaSeImprimio(true);
    setAvisoDeImpresion(null);
    try {
      let imagenAImprimir = capturedImage;
      if (lienzoDibujoRef.current?.hasDrawing() && canvasRef.current) {
        lienzoDibujoRef.current.mergeToCanvas(canvasRef.current);
        imagenAImprimir = canvasRef.current.toDataURL('image/jpeg', 0.9);
        setCapturedImage(imagenAImprimir);
      }
      const resultado = imprimirRecuerdo(imagenAImprimir, copiasImpresion, tamanoPapel, disenoImpresion);
      if (!resultado.ok) {
        setAvisoDeImpresion(resultado.aviso || 'No se pudo imprimir. Probá de nuevo o pedile ayuda al equipo');
        return;
      }
      speak('Tu recuerdo se esta imprimiendo');
      // Solo la copia automatica reinicia la cabina. Si el invitado pide otra
      // copia, la pantalla se queda donde esta para que pueda pedir mas.
      if (esAutomatica) {
        setShowSuccess(true);
        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
        const sessionWhenPrinted = currentPhotoSessionIdRef.current;
        resetTimerRef.current = setTimeout(() => {
          if (currentPhotoSessionIdRef.current === sessionWhenPrinted) {
            setShowSuccess(false);
            retake();
          }
        }, (fiesta?.station.reviewSeconds || 20) * 1000);
      }
    } catch {
      setAvisoDeImpresion('No se pudo imprimir. Probá de nuevo o pedile ayuda al equipo');
    } finally {
      setIsPrinting(false);
    }
  };

  const drawFrameOverlay = (ctx: CanvasRenderingContext2D, w: number, h: number, progresoAnimacion: number = 0) => {
    if (selectedFrame === 'none') return;

    if (selectedFrame === 'animado') {
      dibujarMarcoDinamico(ctx, w, h, {
        estilo: 'elegante',
        nombreAgasajado: fiesta?.nombreAgasajado,
        nombreEvento: fiesta?.eventName,
        fechaEvento: fiesta?.eventDate,
        colorPrimario: fiesta?.primaryColor || fiesta?.station.accentColor || '#d97706',
        progresoAnimacion,
      });
      return;
    }

    ctx.lineWidth = 0;

    if (selectedFrame === 'golden') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.lineWidth = 40;
      ctx.strokeRect(20, 20, w - 40, h - 40);
    } else if (selectedFrame === 'neon') {
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.9)';
      ctx.lineWidth = 30;
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 40;
      ctx.strokeRect(15, 15, w - 30, h - 30);
      ctx.shadowBlur = 0;
    } else if (selectedFrame === 'flowers') {
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.8)';
      ctx.lineWidth = 40;
      ctx.strokeRect(20, 20, w - 40, h - 40);
      ctx.fillStyle = 'rgba(244, 114, 182, 1)';
      ctx.font = '80px sans-serif';
      ctx.fillText('🌸', 40, 100);
      ctx.fillText('🌸', w - 120, 100);
    } else if (selectedFrame === 'ak_brand') {
      ctx.fillStyle = 'rgba(24, 24, 27, 0.9)';
      ctx.fillRect(0, h - 120, w, 120);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 50px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AK PRODUCCIONES', w / 2, h - 45);
    }
  };

  const drawWatermark = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (!watermarkEnabled) return;

    const eventName = fiesta?.eventName || 'Nuestra Fiesta';
    const rawDate = fiesta?.eventDate;
    let eventDateStr = '';
    if (rawDate) {
      try {
        const date = parseEventDate(rawDate);
        eventDateStr = date ? date.toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric' }) : rawDate;
      } catch (e) {
        eventDateStr = rawDate;
      }
    }

    const bannerHeight = h * 0.08;
    const grad = ctx.createLinearGradient(0, h - bannerHeight, 0, h);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.3, 'rgba(0, 0, 0, 0.6)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.85)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, h - bannerHeight, w, bannerHeight);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (eventDateStr) {
      ctx.font = `bold ${Math.max(16, h * 0.022)}px sans-serif`;
      ctx.fillText(eventName, w / 2, h - bannerHeight * 0.58);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = `${Math.max(12, h * 0.016)}px sans-serif`;
      ctx.fillText(eventDateStr, w / 2, h - bannerHeight * 0.28);
    } else {
      ctx.font = `bold ${Math.max(18, h * 0.026)}px sans-serif`;
      ctx.fillText(eventName, w / 2, h - bannerHeight * 0.5);
    }
  };

  const handleAcceptAndPublish = async () => {
    if (isUploading) return;
    if (!canvasRef.current) return;
    if (lienzoDibujoRef.current?.hasDrawing()) {
      lienzoDibujoRef.current.mergeToCanvas(canvasRef.current);
    }
    setAvisoDelMuro(null);
    setErrorMsg(null);
    setAvisoDeImpresion(null);
    setLocalStatus('processing');
    // no-mira-el-resultado: aviso secundario a la pantalla del operador; no debe frenar ni abortar el guardado local
    void updateEntertainmentSessionStatus(
      fiestaId,
      'fotocabina',
      'processing',
      {},
      accessToken
    ).catch(() => undefined);
    setIsUploading(true);
    speak("Subiendo tu foto al muro");

    const sessionWhenStarted = currentPhotoSessionIdRef.current;
    const isLiveSession = () => currentPhotoSessionIdRef.current === sessionWhenStarted;
    const capturedGuestId = guestId;
    const capturedGuestAccessToken = guestAccessToken;
    const capturedAccessToken = accessToken;
    // Una identidad por captura, la misma en la primera subida y en cualquier reintento sin
    // conexión: si la primera termina después del tope de espera, el reintento no la duplica.
    const idDeLaCaptura = nuevoIdDeCaptura();
    const capturaDeLaSesion = sesionCaptureIdRef.current || session?.captureId;

    try {
      let blob: Blob | null = null;
      if (capturedImage) {
        blob = await fetch(capturedImage).then((r) => r.blob()).catch(() => null);
        if (!blob && capturedImage.startsWith('data:')) {
          try {
            const arr = capturedImage.split(',');
            const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
            const bstr = atob(arr[1]);
            let n = bstr.length;
            const u8arr = new Uint8Array(n);
            while (n--) {
              u8arr[n] = bstr.charCodeAt(n);
            }
            blob = new Blob([u8arr], { type: mime });
          } catch {}
        }
      }
      if (!blob && canvasRef.current) {
        blob = await new Promise<Blob | null>((resolve) => canvasRef.current!.toBlob(resolve, 'image/jpeg', 0.9));
      }
      if (!blob) throw new Error('Error al generar la imagen');

      const fileName = `fotocabina-${Date.now()}.jpg`;

      // Si estamos sin conexión, guardar directamente en IndexedDB
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        try {
          await saveOfflineMedia({
            id: idDeLaCaptura,
            fiestaId,
            moduleId: 'fotocabina',
            fileBlob: blob,
            fileName,
            mimeType: 'image/jpeg',
            authorName: 'Fotocabina AK',
            guestId: capturedGuestId,
            guestAccessToken: capturedGuestAccessToken,
            accessToken: capturedAccessToken,
          });
        } catch (errorAlGuardar: any) {
          // Si el aparato se queda sin lugar, la foto NO se guardo. Antes el
          // error caia en el aviso general de "no se pudo subir", y el invitado
          // se iba creyendo que su foto estaba esperando internet: se perdia sin
          // que nadie se enterara. Hay que decirlo con todas las letras.
          const sinEspacio =
            errorAlGuardar?.name === 'QuotaExceededError' ||
            /quota|space|storage/i.test(String(errorAlGuardar?.message || ''));
          setErrorMsg(
            sinEspacio
              ? 'Esta computadora se quedó sin lugar para guardar fotos. Avisale al encargado: hay que subir las que están esperando antes de sacar más.'
              : 'No se pudo guardar la foto en esta computadora. Avisale al encargado antes de seguir.'
          );
          setLocalStatus('idle');
          return;
        }

        if (!isLiveSession()) return;
        setQrCodeUrl('');
        setAvisoDelMuro(null);
        setGuardadaEnEsteEquipo(true);
        setLocalStatus('done');
        speak("¡Excelente! Tu foto quedó guardada y se subirá apenas vuelva la señal.");
        setShowSuccess(true);

        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => {
          if (isLiveSession()) {
            setShowSuccess(false);
            retake();
          }
        }, (fiesta?.station.reviewSeconds || 20) * 1000);
        return;
      }

      const file = new File([blob], fileName, { type: 'image/jpeg' });
      const formData = new FormData();
      formData.append('fiestaId', fiestaId);
      formData.append('file', file);
      formData.append('authorName', 'Fotocabina AK');
      formData.append('moduleId', 'fotocabina');
      formData.append('clientMediaId', idDeLaCaptura);
      if (capturedAccessToken) formData.append('accessToken', capturedAccessToken);
      if (capturedGuestId) formData.append('guestId', capturedGuestId);
      if (capturedGuestAccessToken) formData.append('guestAccessToken', capturedGuestAccessToken);

      const res = await conTopeDeEspera(uploadEntretenimientoMedia(formData));
      if (res.success) {
        if (!isLiveSession()) return;
        const mediaUrl = res.media?.url || '';
        setQrCodeUrl(mediaUrl);
        // Guardada no es publicada: si quedó esperando al equipo, se dice tal cual.
        const esperaAlEquipo = res.muro?.estado === 'pendiente_aprobacion' && res.muro.sinRevisar;
        setAvisoDelMuro(esperaAlEquipo ? 'Tu foto quedó guardada y está esperando la aprobación del equipo para salir en el muro.' : null);
        setLocalStatus('done');
        // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
        await updateEntertainmentSessionStatus(
          fiestaId,
          'fotocabina',
          'done',
          { mediaUrl, reviewPending: false, lastError: null, ...(capturaDeLaSesion ? { captureId: capturaDeLaSesion } : {}) },
          capturedAccessToken
        );
        speak(esperaAlEquipo ? 'Tu foto quedó guardada y espera la aprobación del equipo.' : "¡Excelente! Tu foto ya está lista.");
        setShowSuccess(true);

        // Auto reset tras revisión
        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => {
          if (isLiveSession()) {
            setShowSuccess(false);
            retake();
          }
        }, (fiesta?.station.reviewSeconds || 20) * 1000);
      } else {
        throw new Error(res.error || 'Error al subir');
      }
    } catch (err: any) {
      console.warn('[Fotocabina] Falla en subida directa, comprobando política offline...', err);
      const errMessage = err?.message || 'Error al subir';
      const decision = classifyOfflineUploadError(errMessage);

      if (decision === 'permanent') {
        if (!isLiveSession()) return;
        setQrCodeUrl('');
        setErrorMsg(errMessage);
        setLocalStatus('done');
        await updateEntertainmentSessionStatus(
          fiestaId,
          'fotocabina',
          'done',
          { lastError: errMessage, ...(capturaDeLaSesion ? { captureId: capturaDeLaSesion } : {}) },
          capturedAccessToken
        ).catch(() => undefined);
        speak("Tu foto no se pudo publicar. Avisale al equipo.");
        return;
      }

      // Respaldo en IndexedDB ante cualquier error de red durante la subida
      try {
        const blob = capturedImage
          ? await fetch(capturedImage).then((r) => r.blob()).catch(() => null)
          : await new Promise<Blob | null>((resolve) => canvasRef.current?.toBlob(resolve, 'image/jpeg', 0.9));
        if (blob) {
          try {
            await saveOfflineMedia({
              id: idDeLaCaptura,
              fiestaId,
              moduleId: 'fotocabina',
              fileBlob: blob,
              fileName: `fotocabina-${Date.now()}.jpg`,
              mimeType: 'image/jpeg',
              authorName: 'Fotocabina AK',
              guestId: capturedGuestId,
              guestAccessToken: capturedGuestAccessToken,
              accessToken: capturedAccessToken,
            });
          } catch (errorAlGuardar: any) {
            const sinEspacio =
              errorAlGuardar?.name === 'QuotaExceededError' ||
              /quota|space|storage/i.test(String(errorAlGuardar?.message || ''));
            if (!isLiveSession()) return;
            setErrorMsg(
              sinEspacio
                ? 'Esta computadora se quedó sin lugar para guardar fotos. Avisale al encargado: hay que subir las que están esperando antes de sacar más.'
                : 'No se pudo guardar la foto en esta computadora. Avisale al encargado antes de seguir.'
            );
            setLocalStatus('idle');
            return;
          }

          if (!isLiveSession()) return;
          speak("Tu foto quedó guardada y se subirá cuando vuelva la señal.");
          setAvisoDelMuro(null);
          setGuardadaEnEsteEquipo(true);
          setLocalStatus('done');
          setShowSuccess(true);
          if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
          resetTimerRef.current = setTimeout(() => {
            if (isLiveSession()) {
              setShowSuccess(false);
              retake();
            }
          }, (fiesta?.station.reviewSeconds || 20) * 1000);
          return;
        }
      } catch (fallbackErr) {
        console.error('[Fotocabina] Error al encolar en IndexedDB:', fallbackErr);
      }

      if (!isLiveSession()) return;
      setQrCodeUrl('');
      setAvisoDelMuro(null);
      setErrorMsg(errMessage || 'No se pudo subir la foto. Puedes descargarla en este dispositivo.');
      setLocalStatus('done');
      // no-mira-el-resultado: aviso secundario a la pantalla del operador; la foto ya se guardo local y en la cola
      await updateEntertainmentSessionStatus(
        fiestaId,
        'fotocabina',
        'done',
        { lastError: 'No se pudo subir la foto del invitado al muro.', ...(capturaDeLaSesion ? { captureId: capturaDeLaSesion } : {}) },
        capturedAccessToken
      ).catch(() => undefined);
      speak("No se pudo subir al muro, pero puedes guardarla");
    } finally {
      if (isLiveSession()) {
        setIsUploading(false);
      }
    }
  };

  const handleDownload = () => {
    if (!capturedImage && !canvasRef.current) return;
    if (canvasRef.current && lienzoDibujoRef.current?.hasDrawing()) {
      lienzoDibujoRef.current.mergeToCanvas(canvasRef.current);
    }
    const finalUrl = canvasRef.current
      ? canvasRef.current.toDataURL('image/jpeg', 0.95)
      : capturedImage;
    if (!finalUrl) return;

    const a = document.createElement('a');
    a.href = finalUrl;
    a.download = `AK-Fotocabina-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const retake = () => {
    setIsUploading(false);
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setCapturedImage(null);
    setVideoRecuerdoUrl(null);
    setDuracionToma(0);
    setDuracionVideo(0);
    setVideoBlob(null);
    setQrCodeUrl('');
    setLocalStatus('idle');
    setShowSuccess(false);
    setAvisoDelMuro(null);
    setErrorMsg(null);
    setAvisoDeImpresion(null);
    setGuardadaEnEsteEquipo(false);
    // La tanda se rehace entera: si se dejan las fotos viejas, la proxima
    // vuelve con cuatro o cinco pegadas.
    fotosDeLaTandaRef.current = [];
    setFotosDeLaTanda([]);
    setFotoEnCurso(0);
    setYaSeImprimio(false);
    sesionCaptureIdRef.current = undefined;
    const nextSessionId = `cab_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    currentPhotoSessionIdRef.current = nextSessionId;
    setPhotoSessionId(nextSessionId);
    void completeEntertainmentSessionCycle(fiestaId, 'fotocabina', accessToken);
    if (role === 'display') {
      startCamera();
    }
  };

  useEffect(() => {
    takePhotoRef.current = () => { void takePhoto(); };
    retakeRef.current = retake;
    acceptAndPublishRef.current = () => { void handleAcceptAndPublish(); };
  });

  // Impresion automatica: apenas el recuerdo esta armado sale la copia, sin
  // que el invitado tenga que apretar nada. Asi funcionan las cabinas del
  // rubro. Solo corre en la pantalla del invitado, nunca en la del operador,
  // que si no imprimiria dos veces la misma tanda.
  useEffect(() => {
    if (role !== 'display') return;
    if (localStatus !== 'done') return;
    if (!capturedImage || yaSeImprimio) return;
    const limiteFotos = fiesta?.station.fotosPorTanda || FOTOS_POR_TANDA;
    if (fotosDeLaTanda.length < limiteFotos) return;
    handleImprimir(true);
    // handleImprimir se recrea en cada dibujo; alcanza con mirar el recuerdo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capturedImage, localStatus, role, yaSeImprimio, fotosDeLaTanda.length, fiesta?.station.fotosPorTanda]);

  const handleOperatorStart = async () => {
    setErrorMsg(null);
    const result = await startEntertainmentSession(
      fiestaId,
      'fotocabina',
      {
        frameId: selectedFrame,
        countdownSeconds: fiesta?.station.countdownSeconds || 4,
        operatorName: fiesta?.station.operatorName,
      },
      accessToken
    );
    if (!result.success) setErrorMsg(result.error || 'No se pudo disparar la fotocabina.');
  };

  const handleOperatorReset = async () => {
    setErrorMsg(null);
    const result = await resetEntertainmentSession(fiestaId, 'fotocabina', accessToken);
    if (!result.success) setErrorMsg(result.error || 'No se pudo reiniciar la fotocabina.');
  };

  if (isEventLoading || !fiesta) {
    return <PublicEntertainmentEventStatus isLoading={isEventLoading} error={errorMsg} />;
  }

  // 4. Operator view
  if (role === 'operator') {
    return (
      <div className="min-h-screen bg-zinc-950 p-4 text-white sm:p-6">
        <div className="mx-auto max-w-md space-y-5">
          <AvisoDeFallaEnEstacion mensaje={session?.lastError} cuando={session?.lastErrorAt} />
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <button onClick={() => router.back()} aria-label="Volver" title="Volver" className="rounded-lg p-2 transition hover:bg-white/10">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="flex items-center gap-2 text-base font-black uppercase tracking-wide text-amber-300">
              <Radio className="h-5 w-5 text-amber-300 motion-safe:animate-pulse" /> Operador de fotocabina
            </h1>
            <div className="w-9" />
          </div>

          <div className="space-y-5 rounded-lg border border-white/10 bg-zinc-900 p-5">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Estado de la Fotocabina</p>
              <div className="flex items-center gap-3 rounded-lg border border-white/5 bg-black/30 px-4 py-3">
                <Radio className={`w-5 h-5 ${session?.status === 'idle' ? 'text-slate-500' : 'text-amber-500 animate-pulse'}`} />
                <span className="font-bold capitalize text-sm">{session?.status || 'Desconectado'}</span>
              </div>
            </div>

            {/* Frame Selector */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Marco para la Foto</p>
              <div className="grid grid-cols-2 gap-2">
                {FRAMES.filter((f) => !fiesta?.station.marcosHabilitados || fiesta.station.marcosHabilitados.length === 0 || fiesta.station.marcosHabilitados.includes(f.id)).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFrame(f.id)}
                    className={`flex items-center justify-between rounded-lg border p-3 text-xs font-bold transition ${
                      selectedFrame === f.id
                        ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                        : 'border-white/5 bg-black/20 text-slate-400 hover:border-white/10'
                    }`}
                  >
                    <span>{f.label}</span>
                    {selectedFrame === f.id && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Velocidad / Formato de Recuerdo */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Velocidad del Recuerdo</p>
              <div className="grid grid-cols-2 gap-2">
                {(['normal', 'boomerang'] as const).map((vel) => (
                  <button
                    key={vel}
                    type="button"
                    onClick={() => {
                      if (fiesta) {
                        fiesta.station.velocidadRecuerdo = vel;
                        setFiesta({ ...fiesta });
                      }
                    }}
                    data-velocidad={vel}
                    data-velocidad-activa={velocidadRecuerdo}
                    className={`flex h-11 items-center justify-center rounded-lg border text-xs font-bold transition ${
                      velocidadRecuerdo === vel
                        ? 'border-amber-500 bg-amber-500/20 text-amber-300 shadow-md font-black'
                        : 'border-white/5 bg-black/20 text-slate-400 hover:border-white/10'
                    }`}
                  >
                    {vel === 'normal' ? 'Normal' : 'Boomerang'}
                  </button>
                ))}
              </div>
            </div>

            {/* Diseño de Impresión */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Diseño de Impresión</p>
              <div className="flex items-center justify-between rounded-lg border border-white/5 bg-black/30 px-4 py-3 text-xs font-bold text-amber-300">
                <span>Formato de hoja</span>
                <span className="capitalize">{disenoImpresion}</span>
              </div>
            </div>

            {/* Shutter / reset */}
            <div className="space-y-3 pt-2">
              <button
                onClick={handleOperatorStart}
                disabled={session?.status && session.status !== 'idle' && session.status !== 'done'}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-amber-400 text-base font-black text-zinc-950 transition hover:bg-amber-300 disabled:pointer-events-none disabled:opacity-50"
              >
                <Zap className="w-6 h-6 fill-zinc-950" />
                Iniciar cuenta regresiva
              </button>

              <button
                onClick={handleOperatorReset}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 text-sm font-bold text-slate-300 transition hover:bg-white/10"
              >
                <RefreshCw className="w-4 h-4" />
                Reiniciar sesion
              </button>
              {errorMsg && <p className="text-center text-xs font-bold text-rose-400">{errorMsg}</p>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Display View UI
  return (
    <div className="fixed inset-0 bg-zinc-950 text-white flex flex-col overflow-hidden select-none">
      <canvas ref={canvasRef} className="hidden" />
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="hidden"
      />

      {/* FLASH SCREEN */}
      {flash && <div className="absolute inset-0 bg-white z-50 animate-pulse" />}

      {/* HEADER */}
      <div className="absolute top-0 left-0 right-0 z-20 p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => router.back()} aria-label="Volver" title="Volver" className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 backdrop-blur-md transition hover:bg-white/20">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="text-left drop-shadow-md">
            <h1 className="text-sm font-black uppercase tracking-widest text-amber-400">Fotocabina AK</h1>
            {fiesta && <p className="text-xs font-semibold text-zinc-300">{fiesta.eventName}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {localStatus === 'idle' && !capturedImage && !errorMsg && fiesta && (
            <>
              <button
                type="button"
                onClick={() => setVoiceEnabled(v => !v)}
                aria-label={voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
                title={voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
                className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition ${voiceEnabled ? 'bg-amber-400/20 text-amber-400 border border-amber-400/30' : 'bg-white/10 text-white'}`}
              >
                {voiceEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setWatermarkEnabled(w => !w)}
                aria-label={watermarkEnabled ? 'Quitar marca del evento' : 'Agregar marca del evento'}
                title={watermarkEnabled ? 'Quitar marca del evento' : 'Agregar marca del evento'}
                className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition ${watermarkEnabled ? 'bg-amber-400/20 text-amber-400 border border-amber-400/30' : 'bg-white/10 text-white'}`}
              >
                <FileImage className="w-5 h-5" />
              </button>
              <button type="button" onClick={toggleCamera} aria-label="Cambiar cámara" title="Cambiar cámara" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 backdrop-blur-md transition hover:bg-white/20">
                <SwitchCamera className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* VIEWPORT AREA */}
      <div className="flex-1 relative w-full h-full flex items-center justify-center overflow-hidden bg-black">

        {errorMsg && (
          <div className="p-6 text-center text-red-400 font-medium z-10">
            <p className="text-5xl mb-4">📷🚫</p>
            {errorMsg}
            <button
              type="button"
              data-testid="boton-reintentar-camara"
              onClick={() => {
                setErrorMsg(null);
                setLocalStatus('idle');
                stopCamera();
                void startCamera();
              }}
              className="mt-6 mx-auto flex h-12 items-center justify-center rounded-xl bg-white/10 px-6 text-sm font-black uppercase tracking-wider text-white transition hover:bg-white/20"
            >
              Reintentar camara
            </button>
          </div>
        )}

        {/* State: Idle / Welcome */}
        {localStatus === 'idle' && !capturedImage && !errorMsg && (
          <div className="relative w-full h-full">
            <canvas
              ref={previewCanvasRef}
              data-testid="preview-canvas"
              className="absolute inset-0 w-full h-full object-cover"
            />

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-zinc-950/80">
              <div className="relative z-10 space-y-6 max-w-sm">
                <div
                  className="w-20 h-20 mx-auto rounded-full flex items-center justify-center shadow-lg"
                  style={{ backgroundColor: fiesta?.station.accentColor || '#d97706' }}
                >
                  <Camera className="w-10 h-10 text-white" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-3xl md:text-4xl font-black tracking-tight text-white">
                    {fiesta?.station.brandText || 'Fotocabina'}
                  </h2>
                  <p className="text-sm text-zinc-300">
                    Prepara tu pose. La foto se captura con la camara web de esta pantalla.
                  </p>
                  <div className="pt-1 flex justify-center">
                    <BotonComoFunciona clave="fotocabina" variant="dark" />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={takePhoto}
                    data-testid="boton-sacar-foto"
                    className="w-full h-16 rounded-xl text-white font-black text-base uppercase tracking-wider transition shadow-xl flex items-center justify-center gap-2"
                    style={{ backgroundColor: fiesta?.station.accentColor || '#d97706' }}
                  >
                    <Camera className="w-5 h-5" />
                    Preparar foto
                  </button>
                </div>

                {/* Las opciones van plegadas (27/09/2026): el invitado saca la foto en un toque con lo que
                    dejó elegido el operador, y la fila avanza. Quien quiere cambiar algo, lo abre. */}
                <button
                  type="button"
                  onClick={() => setMostrarOpciones((v) => !v)}
                  aria-expanded={mostrarOpciones}
                  data-testid="boton-personalizar-foto"
                  className="w-full text-sm font-bold text-zinc-200 underline underline-offset-4 hover:text-amber-400 transition"
                >
                  {mostrarOpciones ? 'Listo, ocultar opciones' : 'Personalizar mi foto (fondo, marco y stickers)'}
                </button>

                {mostrarOpciones && (
                  <>
                {/* Selector táctil de fondo virtual */}
                <div className="flex flex-col gap-2 w-full pt-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-left">
                    Elegí el fondo
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setFondoVirtual({ id: 'ninguno', nombre: 'Sin fondo', tipo: 'ninguno' })}
                      className={`h-12 rounded-xl text-xs font-black transition border ${
                        fondoVirtual.tipo === 'ninguno'
                          ? 'bg-white text-zinc-950 border-white shadow-lg'
                          : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                      }`}
                    >
                      Sin fondo
                    </button>
                    <button
                      type="button"
                      onClick={() => setFondoVirtual({ id: 'desenfoque', nombre: 'Fondo borroso', tipo: 'desenfoque' })}
                      className={`h-12 rounded-xl text-xs font-black transition border ${
                        fondoVirtual.tipo === 'desenfoque'
                          ? 'bg-amber-400 text-zinc-950 border-amber-400 shadow-lg'
                          : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                      }`}
                    >
                      Fondo borroso
                    </button>
                    {fiesta?.imagenFondoUrl ? (
                      <button
                        type="button"
                        onClick={() => setFondoVirtual({
                          id: 'imagen',
                          nombre: 'Fondo de la fiesta',
                          tipo: 'imagen',
                          url: fiesta.imagenFondoUrl,
                        })}
                        className={`h-12 rounded-xl text-xs font-black transition border ${
                          fondoVirtual.tipo === 'imagen'
                            ? 'bg-purple-400 text-zinc-950 border-purple-400 shadow-lg'
                            : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                        }`}
                      >
                        De la fiesta
                      </button>
                    ) : (
                      <div className="h-12 rounded-xl border border-white/5 bg-white/5 flex items-center justify-center text-[10px] text-zinc-500 font-bold">
                        Sin fondo extra
                      </div>
                    )}
                  </div>

                  {/* Opción de recorte sin tela verde */}
                  <div className="mt-2 flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="flex flex-col text-left">
                      <span className="text-xs font-bold text-white">Recorte SIN tela verde</span>
                      <span className="text-[10px] text-zinc-400">Segmentación con IA sin requerir croma físico</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nuevo = !recorteSinTelaActivo;
                        setRecorteSinTelaActivo(nuevo);
                        if (nuevo) cargarSegmentadorSinTela();
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        recorteSinTelaActivo
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                      }`}
                    >
                      {recorteSinTelaActivo ? 'ACTIVADO' : 'APAGADO'}
                    </button>
                  </div>
                </div>

                {/* Selector de marcos */}
                <div className="flex flex-col gap-2 w-full pt-1" data-testid="selector-marcos">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-left">
                    Marco decorativo
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {FRAMES.slice(0, 3).map((frame) => (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => setSelectedFrame(frame.id)}
                        className={`h-10 rounded-xl text-xs font-bold transition border ${
                          selectedFrame === frame.id
                            ? 'bg-amber-400 text-zinc-950 border-amber-400 shadow-md font-black'
                            : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                        }`}
                      >
                        {frame.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filtros de cara */}
                <div className="flex flex-col gap-2 w-full pt-1" data-testid="selector-filtros">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-left">
                    Filtros
                  </p>
                  <div className="flex flex-wrap gap-1.5 justify-center py-1">
                    {FILTROS_DISPONIBLES.filter(f => !fiesta?.station?.filtrosActivos?.length || fiesta.station.filtrosActivos.includes(f.id)).map((filtro) => (
                      <button
                        key={filtro.id}
                        type="button"
                        onClick={() => setSelectedFiltroCara(prev => prev === filtro.id ? null : filtro.id)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-black transition border ${
                          selectedFiltroCara === filtro.id
                            ? 'bg-pink-500 text-white border-pink-400 shadow'
                            : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                        }`}
                      >
                        {filtro.nombre}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accesorios y stickers */}
                <div className="flex flex-col gap-2 w-full pt-1" data-testid="selector-stickers">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-left">
                    Accesorios y Stickers
                  </p>
                  <div className="flex flex-wrap gap-1.5 justify-center py-1">
                    {STICKERS.map((sticker) => (
                      <button
                        key={sticker}
                        type="button"
                        onClick={() => toggleSticker(sticker)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-black transition border ${
                          activeStickers.includes(sticker)
                            ? 'bg-amber-400 text-zinc-950 border-amber-400 shadow'
                            : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                        }`}
                      >
                        {sticker}
                      </button>
                    ))}
                  </div>
                </div>

                  </>
                )}

                {/* Galería de la noche dentro de la estación */}
                <div className="flex justify-center pt-1">
                  <a
                    href={`/evento/galeria/${fiestaId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-zinc-400 hover:text-amber-400 transition underline underline-offset-4"
                  >
                    Ver galería de la noche
                  </a>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* State: Countdown */}
        {localStatus === 'countdown' && !capturedImage && (
          <div className="relative w-full h-full flex items-center justify-center">
            <canvas
              ref={previewCanvasRef}
              data-testid="preview-canvas-countdown"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/25 z-20 pointer-events-none" />

            {/* Guia al invitado: cual va y que hacer. Sin esto se queda mirando
                el numero sin saber que despues vienen dos mas. */}
            {fotoEnCurso > 0 && (
              <div className="absolute inset-x-0 top-24 z-10 flex flex-col items-center gap-3 px-6 text-center">
                <div className="flex items-center gap-2">
                  {Array.from({ length: fiesta?.station.fotosPorTanda || FOTOS_POR_TANDA }).map((_, indice) => (
                    <span
                      key={indice}
                      className={`h-2.5 rounded-full transition-all ${
                        indice < fotoEnCurso - 1
                          ? 'w-8 bg-emerald-400'
                          : indice === fotoEnCurso - 1
                            ? 'w-8 bg-amber-400'
                            : 'w-2.5 bg-white/30'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-sm font-black uppercase tracking-widest text-amber-300">
                  Foto {fotoEnCurso} de {fiesta?.station.fotosPorTanda || FOTOS_POR_TANDA}
                </p>
                <p className="max-w-md text-lg font-bold text-white drop-shadow-lg sm:text-xl">
                  {GUIA_POR_FOTO[fotoEnCurso - 1] || '¡Otra pose increíble!'}
                </p>
              </div>
            )}

            <AnimatePresence>
              {countdown !== null && (
                <motion.div
                  key={countdown}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1.3, opacity: 1 }}
                  exit={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="relative z-10"
                >
                  <span className="text-8xl font-black text-white sm:text-9xl">{countdown}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* State: Processing */}
        {localStatus === 'processing' && (
          <div className="absolute inset-0 z-40 bg-zinc-950 flex flex-col items-center justify-center text-center p-6">
            <Loader2 className="w-16 h-16 text-amber-400 animate-spin mb-4" />
            <h3 className="text-2xl font-black text-white mb-2">Procesando Foto...</h3>
            <p className="text-sm text-zinc-400">Preparando la previsualizacion de tu captura web.</p>
          </div>
        )}

        {/* State: Done (Photo Preview + QR Download) */}
        {localStatus === 'done' && capturedImage && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-start gap-6 overflow-y-auto overscroll-contain bg-zinc-950 px-4 pb-8 pt-20 md:flex-row md:justify-center md:gap-8 md:p-6">

            {/* Captured Image Preview */}
            <div className="relative h-[52dvh] max-h-[32rem] w-auto max-w-full shrink-0 aspect-[9/16] overflow-hidden rounded-lg border border-white/10 bg-black shadow-2xl md:h-[80dvh] md:max-h-[48rem]">
              {/* eslint-disable-next-line @next/next/no-img-element -- Canvas output is generated only in this browser. */}
              <img src={capturedImage} className="w-full h-full object-contain" alt="Captura Final" />
              <div className="absolute left-4 top-4 rounded-lg bg-amber-400 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-zinc-950">
                Asi se imprime
              </div>
              {mostrarLienzoDibujo && (
                <LienzoDibujoCompartido
                  ref={lienzoDibujoRef}
                  className="absolute inset-0 z-30"
                  defaultColor="#ffffff"
                />
              )}
            </div>

            {/* Las tres fotos por separado. El recuerdo armado se ve chico en
                la pantalla de la cabina, y el invitado quiere revisar una por
                una antes de mandar a imprimir. */}
            {fotosDeLaTanda.length > 1 && (
              <div className="flex shrink-0 flex-row gap-2 md:flex-col">
                {fotosDeLaTanda.map((foto, indice) => (
                  <div key={indice} className="relative h-24 w-16 overflow-hidden rounded-md border border-white/10 bg-black md:h-32 md:w-24">
                    {/* eslint-disable-next-line @next/next/no-img-element -- Sale del canvas de este mismo navegador. */}
                    <img src={foto} className="h-full w-full object-cover" alt={`Foto ${indice + 1} de la tanda`} />
                    <span className="absolute bottom-0 right-0 bg-black/70 px-1.5 text-[9px] font-black text-white">
                      {indice + 1}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Video Recuerdo animado (Boomerang) */}
            {(videoRecuerdoUrl || velocidadRecuerdo === 'boomerang') && (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-amber-500/30 bg-black/60 p-3 shadow-xl max-w-xs">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                  <Film className="w-4 h-4 text-amber-400" />
                  <span>
                    Recuerdo en boomerang
                  </span>
                </div>
                {videoRecuerdoUrl ? (
                  <video
                    data-testid="video-recuerdo"
                    data-efecto={velocidadRecuerdo}
                    data-duracion-toma={duracionToma}
                    data-duracion-video={duracionVideo}
                    src={videoRecuerdoUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="h-44 w-32 rounded-lg border border-white/10 object-cover shadow-md"
                  />
                ) : (
                  <div
                    data-testid="video-recuerdo-placeholder"
                    data-efecto={velocidadRecuerdo}
                    data-duracion-toma={duracionToma || 2}
                    className="h-44 w-32 rounded-lg border border-white/10 bg-zinc-900 flex flex-col items-center justify-center text-center p-2 text-[10px] text-zinc-400"
                  >
                    Generando clip boomerang...
                  </div>
                )}
                {velocidadRecuerdo === 'boomerang' && (
                  <p data-testid="efecto-recuerdo-boomerang" className="text-center text-[10px] font-bold text-amber-300">
                    Efecto ida y vuelta en bucle
                  </p>
                )}
              </div>
            )}

            {/* QR sharing code */}
            <div className="flex flex-col items-center text-center space-y-6 max-w-xs">
              {/* Sin enlace y con error, la subida fallo: hay que decirlo aca.
                  El aviso de errorMsg vive en otra capa, tapada por esta
                  pantalla final, asi que el invitado se iba creyendo que su
                  foto habia quedado publicada. */}
              <div className="space-y-2">
                <h3 className="text-2xl font-black text-white">
                  {qrCodeUrl
                    ? 'Tu recuerdo está listo'
                    : guardadaEnEsteEquipo
                      ? 'Foto guardada en este equipo'
                      : errorMsg
                        ? 'No se pudo publicar'
                        : fotosDeLaTanda.length === 1
                          ? 'Tu foto'
                          : `Tus ${fotosDeLaTanda.length} fotos`}
                </h3>
                <p className="text-sm text-zinc-400">
                  {qrCodeUrl
                    ? fiesta?.station.qrCallout
                    : guardadaEnEsteEquipo
                      ? 'Tu foto quedó guardada en este equipo y se subirá automáticamente apenas vuelva internet.'
                      : errorMsg
                        ? 'Tu foto no llegó al muro. Podés imprimirla o volver a intentar.'
                        : 'Imprimila para llevartela, o repetí la tanda si alguna no te gustó.'}
                </p>
                {guardadaEnEsteEquipo && (
                  <div
                    data-testid="aviso-guardada-offline"
                    className="mx-auto flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 p-3 text-xs font-black uppercase tracking-wider text-amber-300 shadow-lg"
                  >
                    <Check className="h-4 w-4 text-amber-400" />
                    <span>Guardada en este equipo, se sube cuando vuelva la señal</span>
                  </div>
                )}
                {!qrCodeUrl && errorMsg && (
                  <p className="text-xs font-bold text-rose-400" role="alert">{errorMsg}</p>
                )}
                {avisoDeImpresion && (
                  <p data-testid="aviso-impresion" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-300" role="alert">{avisoDeImpresion}</p>
                )}
                {avisoDelMuro && (
                  <p data-testid="aviso-foto-pendiente" className="rounded-xl bg-amber-500/15 px-3 py-2 text-sm font-bold text-amber-300">{avisoDelMuro}</p>
                )}
              </div>

              {qrCodeUrl && (fiesta?.station.deliveryChannels?.includes('qr') ?? true) && (
                <div className="bg-white p-4 rounded-xl shadow-2xl relative">
                  <QrRecuerdo qrCodeUrl={qrCodeUrl} avisoModeracion={avisoDelMuro} size={180} />
                </div>
              )}

              <div className="flex flex-col gap-2 w-full">
                {/* Botón de dibujo / dedicatoria manuscrita sobre la foto */}
                <button
                  type="button"
                  onClick={() => setMostrarLienzoDibujo((prev) => !prev)}
                  className={`w-full h-11 rounded-xl font-bold text-xs border transition flex items-center justify-center gap-2 ${
                    mostrarLienzoDibujo
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                  }`}
                >
                  <Edit3 className="w-4 h-4" />
                  {mostrarLienzoDibujo ? 'Ocultar lienzo de firma' : 'Firmar o dibujar sobre la foto'}
                </button>

                {/* Imprimir va primero y siempre: es lo que el invitado se
                    lleva en la mano. El muro es el extra, y sin muro
                    contratado este es el unico camino. */}
                <button
                  onClick={() => handleImprimir(false)}
                  disabled={isPrinting}
                  className="w-full h-14 rounded-xl text-white font-black text-base uppercase tracking-wider transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  style={{ backgroundColor: fiesta?.station.accentColor || '#d97706' }}
                >
                  {isPrinting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Printer className="w-5 h-5" />}
                  {yaSeImprimio ? 'Quiero otra copia' : 'Imprimir mi recuerdo'}
                </button>

                {qrCodeUrl ? (
                  <>
                    <button
                      onClick={handleDownload}
                      className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm border border-white/10 transition flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" /> Guardar en el celular
                    </button>
                    {(fiesta?.station.deliveryChannels?.includes('whatsapp') ?? true) && (
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `¡Hola! Guardá este enlace para ver tus fotos y el video recuerdo de la fiesta mañana: ${qrCodeUrl}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition flex items-center justify-center gap-2"
                      >
                        <Share2 className="w-4 h-4" /> Mandarme el enlace por WhatsApp
                      </a>
                    )}
                    {fiesta?.station.deliveryChannels?.includes('email') && (
                      <a
                        href={`mailto:?subject=${encodeURIComponent(
                          `Recuerdo de la fiesta - ${fiesta?.eventName || 'AK Producciones'}`
                        )}&body=${encodeURIComponent(
                          `¡Hola! Acá tenés el enlace a tus fotos de la fiesta: ${qrCodeUrl}`
                        )}`}
                        className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition flex items-center justify-center gap-2"
                      >
                        <Send className="w-4 h-4" /> Enviar por Mail
                      </a>
                    )}
                  </>
                ) : hayMuro ? (
                  <button
                    onClick={handleAcceptAndPublish}
                    disabled={isUploading}
                    className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm border border-white/10 transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Publicar en el muro
                  </button>
                ) : null}
                {fiesta?.station.allowGuestRetake && fiesta.station.maxRetakes > 0 && (
                  <button
                    onClick={retake}
                    className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm border border-white/10 transition flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" /> Repetir foto
                  </button>
                )}

                {role !== 'operator' && (
                  <div className="pt-3 text-center space-y-3 w-full">
                    <QuinceaneraLeadPrompt
                      fiestaId={fiestaId}
                      nombreFiesta={fiesta?.eventName}
                      origen="fotocabina"
                      className="text-left"
                    />
                    <div className="pt-2 flex flex-col items-center gap-1.5 border-t border-white/10">
                      <div className="text-[11px] font-bold text-zinc-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Esto lo hizo AK Producciones</span>
                      </div>
                      <a
                        href={`https://wa.me/${AK_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                          `¡Hola AK Producciones! Me saqué una foto en la fotocabina de la fiesta de ${fiesta?.eventName || 'un evento'} y me encantó. Quería consultarles para mi fiesta.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Escribinos por WhatsApp</span>
                      </a>
                    </div>
                    <a
                      href={appendCommercialAttribution('/simulador-de-presupuesto', {
                        source: 'guest_portal',
                        campaign: 'fotocabina',
                        refFiestaId: fiestaId,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-amber-300 transition-colors py-1"
                    >
                      <span>¿Te toca festejar el año que viene? Mirá cuánto sale tu fiesta</span>
                      <span aria-hidden="true">&rarr;</span>
                    </a>
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

      </div>

      <KioskUnlockButton />
      <SyncStatusIndicator
        fiestaId={fiestaId}
        moduleId="fotocabina"
        accessToken={accessToken}
        guestId={guestId}
        guestAccessToken={guestAccessToken}
      />
    </div>
  );
}
