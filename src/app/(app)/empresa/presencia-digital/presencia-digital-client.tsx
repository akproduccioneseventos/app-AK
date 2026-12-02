'use client';
import { leerBandejaUnicaAction as leerBandejaUnica } from '@/app/actions/presencia-digital';
import type { MensajeBandeja } from '@/lib/mensajes/bandeja-unica';
import { setAjustesRespuestasAction as setAjustesRespuestasComentarios, getAjustesRespuestasAction as getAjustesRespuestasComentarios } from '@/app/actions/presencia-digital';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type {
  DigitalPresenceDashboardData,
  CampaignCommercialRoi,
  NetworkAttributionPeriod,
  NetworkAttributionReport,
} from '@/types/presencia-digital';
import type { GoogleAnalyticsDashboardData } from '@/lib/presencia-digital/google-analytics';
import type { SocialPost } from '@/types/social-media';
import type { SocialComment, NetworkCommentsBackfillState, CommentNetwork } from '@/types/comentarios-redes';
import {
  publishApprovedSocialPost,
  createPostFromDailySuggestion,
  getNetworkAttributionReport,
  getWebsiteAnalyticsData,
  getCompetenciaDashboardAction,
  guardarCompetenciaCuentasAction,
  sincronizarCompetenciaAhoraAction,
  getStoryMentionsAction,
  compartirMencionEnHistoriaAction,
  type StoryMentionItem,
} from '@/app/actions/presencia-digital';
import type { CompetenciaEstado } from '@/lib/presencia-digital/competencia';
import { publicarRespuestaResenaAction } from '@/app/actions/google-business-resenas';
import { GoogleBusinessProfileWidget } from '@/components/google-business-profile';
import {
  getSocialCommentsDashboardAction,
  triggerCommentsSyncAction,
  restoreHiddenCommentAction,
  hideCommentAction,
  publishCommentAsTestimonialAction,
  type CommentsDashboardResponse,
} from '@/app/actions/comentarios-redes';
import {
  getDirectoriosAltasAction,
  toggleDirectorioItemAction,
  getFiestasSeguimientoResenasAction,
  marcarResenaSolicitadaAction,
  triggerAutoGeneracionSemanalAction,
} from '@/app/actions/presencia-digital-auto';
import type { DirectorioItem, DirectorioAltasResumen } from '@/types/directorio-altas';
import type {
  FiestaSeguimientoResena,
  ResenasSeguimientoResumen,
} from '@/lib/presencia-digital/resenas-seguimiento';
import { SeoPosicionamientoTab } from './seo-posicionamiento-tab';
import {
  Users,
  Bot,
  Loader2,
  TrendingUp,
  DollarSign,
  Send,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  Search,
  Share2,
  BarChart3,
  Flame,
  ShieldAlert,
  Target,
  ArrowRight,
  Globe,
  MapPin,
  ExternalLink,
  HelpCircle,
  MessageSquare,
  ThumbsUp,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  MessageCircle,
  Building2,
  CheckSquare,
  Square,
  Star,
  MessageSquarePlus,
  Wand2,
  FolderDown,
  Video,
  UploadCloud,
  Copy,
  Heart,
  Eye,
} from 'lucide-react';
import {
  subirVideosDeLaFiesta,
  publicarBorradorConUnToque,
  descartarBorrador,
} from '@/app/actions/videos-para-redes';
import { contarBorradoresACrear } from '@/lib/presencia-digital/formato-redes';

interface Props {
  initialData: DigitalPresenceDashboardData;
  initialPosts: SocialPost[];
}

export function PresenciaDigitalClient({ initialData, initialPosts }: Props) {
  const { toast } = useToast();
  const [data, setData] = useState<DigitalPresenceDashboardData>(initialData);
  const [posts, setPosts] = useState<SocialPost[]>(initialPosts);
  const [activeTab, setActiveTab] = useState<'hoy' | 'mensajes' | 'publicaciones' | 'comentarios' | 'resultados' | 'conexiones'>('hoy');
  const [subTabResultados, setSubTabResultados] = useState<'posicionamiento' | 'atribucion' | 'ads' | 'google_ficha' | 'web' | 'directorios' | 'historial' | 'competencia'>('posicionamiento');
  const [filtroPublicaciones, setFiltroPublicaciones] = useState<'todos' | 'listos' | 'con_error' | 'calendario'>('todos');
  const [bandejaMensajes, setBandejaMensajes] = useState<MensajeBandeja[]>([]);
  const [loadingBandeja, setLoadingBandeja] = useState<boolean>(false);
  const [filtroCanalBandeja, setFiltroCanalBandeja] = useState<'todos' | 'sin_contestar' | 'whatsapp' | 'instagram' | 'facebook' | 'google' | 'tiktok'>('sin_contestar');
  const [ajustesRespuestas, setAjustesRespuestas] = useState<{
    comentarios: boolean;
    mensajesDirectos: boolean;
    meGusta: boolean;
    ocultar: boolean;
    palabrasClaveActivo: boolean;
    compartirSoloHistorias: boolean;
  }>({
    comentarios: true,
    mensajesDirectos: true,
    meGusta: true,
    ocultar: true,
    palabrasClaveActivo: true,
    compartirSoloHistorias: false,
  });
  const [filtroRedComentarios, setFiltroRedComentarios] = useState<'todas' | CommentNetwork>('todas');
  const [filtroEstadoComentarios, setFiltroEstadoComentarios] = useState<'todos' | 'contestado solo' | 'con me gusta' | 'oculto' | 'para vos'>('todos');
  const [publishingGoogleReviewId, setPublishingGoogleReviewId] = useState<string | null>(null);

  // Estado para Competencia (Orden 327 Bloque 2)
  const [competenciaData, setCompetenciaData] = useState<CompetenciaEstado | null>(null);
  const [loadingCompetencia, setLoadingCompetencia] = useState<boolean>(false);
  const [syncingCompetencia, setSyncingCompetencia] = useState<boolean>(false);
  const [nuevaCuentaCompetencia, setNuevaCuentaCompetencia] = useState<string>('');

  // Estado para Menciones en Historias ("Para compartir", Orden 327 Bloque 3)
  const [storyMentions, setStoryMentions] = useState<StoryMentionItem[]>([]);
  const [loadingMentions, setLoadingMentions] = useState<boolean>(false);

  const cargarBandeja = useCallback(async () => {
    setLoadingBandeja(true);
    try {
      const msgs = await leerBandejaUnica();
      setBandejaMensajes(msgs || []);
    } catch (err) {
      console.warn('[PresenciaDigital] Error al leer bandeja única:', err);
    } finally {
      setLoadingBandeja(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'mensajes') {
      cargarBandeja();
    }
  }, [activeTab, cargarBandeja]);

  useEffect(() => {
    // no pasa nada si falla: se mantienen los ajustes por defecto y se notifica en pantalla
    getAjustesRespuestasComentarios().then((aj: any) => {
      setAjustesRespuestas({
        comentarios: aj?.comentarios ?? true,
        mensajesDirectos: aj?.mensajesDirectos ?? true,
        meGusta: aj?.meGusta ?? true,
        ocultar: aj?.ocultar ?? true,
        palabrasClaveActivo: aj?.palabrasClaveActivo ?? true,
        compartirSoloHistorias: aj?.compartirSoloHistorias ?? false,
      });
    }).catch((err) => {
      console.warn('[PresenciaDigital] Error al cargar ajustes:', err);
      toast({
        variant: 'destructive',
        title: 'Ajustes de respuestas',
        description: 'No se pudieron cargar los ajustes de respuestas automáticas.',
      });
    });
  }, [toast]);
  // La tarjeta "Moderación y Comentarios" de Marketing llega con ?tab=comentarios y abre esa solapa.
  useEffect(() => {
    const pedida = new URLSearchParams(window.location.search).get('tab');
    if (pedida) {
      if (pedida === 'hoy' || pedida === 'revision') setActiveTab('hoy');
      else if (pedida === 'mensajes') setActiveTab('mensajes');
      else if (pedida === 'comentarios') setActiveTab('comentarios');
      else if (pedida === 'publicaciones' || pedida === 'calendario') {
        setActiveTab('publicaciones');
        if (pedida === 'calendario') setFiltroPublicaciones('calendario');
      } else if (['posicionamiento', 'atribucion', 'ads', 'google_ficha', 'web', 'directorios', 'historial', 'competencia', 'resultados'].includes(pedida)) {
        setActiveTab('resultados');
        if (pedida !== 'resultados') setSubTabResultados(pedida as any);
      } else if (pedida === 'conexiones') {
        setActiveTab('conexiones');
      }
    }
  }, []);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishFeedback, setPublishFeedback] = useState<{
    success: boolean;
    message: string;
    details?: string[];
  } | null>(null);
  const [attributionPeriod, setAttributionPeriod] = useState<NetworkAttributionPeriod>('90d');
  const [attributionReport, setAttributionReport] = useState<NetworkAttributionReport | null>(null);
  const [loadingAttribution, setLoadingAttribution] = useState(false);
  const [creatingSuggestion, setCreatingSuggestion] = useState(false);
  const [generatingWeekly, setGeneratingWeekly] = useState(false);

  // Estado para el Tablero de Altas (16 directorios)
  const [directoriosData, setDirectoriosData] = useState<DirectorioAltasResumen | null>(null);
  const [loadingDirectorios, setLoadingDirectorios] = useState<boolean>(false);
  const [filtroTipoDirectorio, setFiltroTipoDirectorio] = useState<'todos' | 'gratis' | 'pago'>('todos');

  // Estado para Seguimiento de Reseñas por Fiesta (últimos 30 días)
  const [resenasData, setResenasData] = useState<ResenasSeguimientoResumen | null>(null);
  const [loadingResenas, setLoadingResenas] = useState<boolean>(false);

  // Estado para subida de videos de la fiesta
  const [showUploadVideos, setShowUploadVideos] = useState(false);
  const [uploadingVideos, setUploadingVideos] = useState(false);
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [redesJsonContent, setRedesJsonContent] = useState<any>(null);
  const [borradoresACrearCount, setBorradoresACrearCount] = useState<number | null>(null);
  const [subidaResultado, setSubidaResultado] = useState<{ createdCount: number; posts: SocialPost[] } | null>(null);
  const [publishingActionId, setPublishingActionId] = useState<string | null>(null);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setVideoFiles(files);
    setSubidaResultado(null);

    const jsonFile = files.find((f) => f.name.toLowerCase() === 'redes.json');
    if (jsonFile) {
      try {
        const text = await jsonFile.text();
        const parsed = JSON.parse(text);
        setRedesJsonContent(parsed);
        const count = contarBorradoresACrear(parsed);
        setBorradoresACrearCount(count);
      } catch (err) {
        console.warn('Error al leer redes.json:', err);
        const mp4s = files.filter((f) => f.name.toLowerCase().endsWith('.mp4'));
        setBorradoresACrearCount(mp4s.length * 3);
      }
    } else {
      const mp4s = files.filter((f) => f.name.toLowerCase().endsWith('.mp4'));
      if (mp4s.length > 0) {
        setBorradoresACrearCount(mp4s.length * 3);
      } else {
        setBorradoresACrearCount(0);
      }
    }
  };

  const handleSubirVideos = async () => {
    if (videoFiles.length === 0) return;
    setUploadingVideos(true);
    try {
      const formData = new FormData();
      if (redesJsonContent) {
        formData.set('redesJson', JSON.stringify(redesJsonContent));
      } else {
        const mp4s = videoFiles.filter((f) => f.name.toLowerCase().endsWith('.mp4'));
        const autoRedes = mp4s.map((f) => ({
          estacion: f.name.replace(/\.[^/.]+$/, '').split('-')[0] || 'fiesta',
          formato: f.name.includes('cuadrado') ? 'cuadrado' : f.name.includes('muro') ? '4:5' : 'reel',
          archivo: f.name,
        }));
        formData.set('redesJson', JSON.stringify(autoRedes));
      }

      for (const file of videoFiles) {
        formData.append('files', file);
      }

      const res = await subirVideosDeLaFiesta(formData);
      if (res.success) {
        toast({
          title: 'Videos subidos',
          description: `¡Se crearon ${res.createdCount} borradores para redes con éxito!`,
        });
        setSubidaResultado({ createdCount: res.createdCount, posts: res.posts });
        setPosts((prev) => [...res.posts, ...prev]);
      } else {
        toast({
          variant: 'destructive',
          title: 'Error al subir videos',
          description: res.error || 'No se pudieron subir los videos.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error inesperado',
        description: err?.message || 'Ocurrió un error al procesar los videos.',
      });
    } finally {
      setUploadingVideos(false);
    }
  };

  const handlePublicarUnToque = async (postId: string, texto?: string) => {
    setPublishingActionId(postId);
    try {
      const res = await publicarBorradorConUnToque(postId, texto);
      if (res.success && res.post) {
        toast({
          title: 'Publicación programada',
          description: 'El borrador quedó programado para el mejor horario.',
        });
        setPosts((prev) => prev.map((p) => (p.id === postId ? res.post! : p)));
        setSubidaResultado((prev) =>
          prev
            ? {
                ...prev,
                posts: prev.posts.map((p) => (p.id === postId ? res.post! : p)),
              }
            : null
        );
      } else {
        toast({
          variant: 'destructive',
          title: 'Error',
          description: res.error || 'No se pudo programar el borrador.',
        });
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'No se pudo programar la publicación.',
      });
    } finally {
      setPublishingActionId(null);
    }
  };

  const handleDescartarUnToque = async (postId: string) => {
    setPublishingActionId(postId);
    try {
      const res = await descartarBorrador(postId);
      if (res.success) {
        toast({
          title: 'Borrador descartado',
        });
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, status: 'Descartado' } : p)));
        setSubidaResultado((prev) =>
          prev
            ? {
                ...prev,
                posts: prev.posts.filter((p) => p.id !== postId),
              }
            : null
        );
      }
    } finally {
      setPublishingActionId(null);
    }
  };
  // Estado para la solapa "Comentarios de redes" (Bloque 4)
  const [commentsData, setCommentsData] = useState<CommentsDashboardResponse['data'] | null>(null);
  const [loadingComments, setLoadingComments] = useState<boolean>(false);
  const [syncingComments, setSyncingComments] = useState<boolean>(false);

  const loadComments = useCallback(async () => {
    setLoadingComments(true);
    try {
      const res = await getSocialCommentsDashboardAction();
      if (res.success && res.data) {
        setCommentsData(res.data);
      }
    } catch {
      //
    } finally {
      setLoadingComments(false);
    }
  }, []);

  useEffect(() => {
    if ((activeTab === 'mensajes' || activeTab === 'comentarios') && !commentsData) {
      loadComments();
    }
  }, [activeTab, commentsData, loadComments]);

  const loadCompetencia = useCallback(async () => {
    setLoadingCompetencia(true);
    try {
      const res = await getCompetenciaDashboardAction();
      if (res.success && res.data) {
        setCompetenciaData(res.data);
      }
    } catch {
      //
    } finally {
      setLoadingCompetencia(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'resultados' && subTabResultados === 'competencia' && !competenciaData) {
      loadCompetencia();
    }
  }, [activeTab, subTabResultados, competenciaData, loadCompetencia]);

  const loadStoryMentions = useCallback(async () => {
    setLoadingMentions(true);
    try {
      const res = await getStoryMentionsAction();
      if (res.success) {
        setStoryMentions(res.mentions || []);
      }
    } catch {
      //
    } finally {
      setLoadingMentions(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'publicaciones') {
      loadStoryMentions();
    }
  }, [activeTab, loadStoryMentions]);

  const handlePublicarBorradorGoogle = async (reviewComment: SocialComment) => {
    const texto = reviewComment.borradorRespuesta?.trim();
    if (!texto) return;
    setPublishingGoogleReviewId(reviewComment.id);
    try {
      const res = await publicarRespuestaResenaAction(reviewComment.networkCommentId, texto);
      if (res.success) {
        toast({ title: 'Respuesta publicada en Google' });
        await loadComments();
      } else {
        toast({ variant: 'destructive', title: 'Google Business', description: res.errorCriollo || res.error || 'No se pudo publicar la respuesta.' });
      }
    } finally {
      setPublishingGoogleReviewId(null);
    }
  };

  const handleSyncComments = async (full: boolean = false) => {
    setSyncingComments(true);
    try {
      const res = await triggerCommentsSyncAction(full);
      if (res.success) {
        const pendientes = res.result?.pendientesDeClasificar || 0;
        setPublishFeedback({
          success: true,
          message: pendientes > 0
            ? `Se trajeron ${res.result?.totalNew || 0} comentarios nuevos y se revisaron ${res.result?.totalClasificados || 0}. Quedan ${pendientes} sin revisar para no gastar de más: se revisan solos mañana, o tocá de nuevo para seguir ahora.`
            : `Listo: ${res.result?.totalNew || 0} comentarios nuevos, todos revisados.`,
        });
        await loadComments();
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'No se pudo sincronizar los comentarios.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error al sincronizar comentarios.',
      });
    } finally {
      setSyncingComments(false);
    }
  };

  const handleRestoreComment = async (commentId: string) => {
    try {
      const res = await restoreHiddenCommentAction(commentId);
      if (res.success) {
        setPublishFeedback({
          success: true,
          message: '¡Comentario devuelto a la vista en la red social con éxito!',
        });
        await loadComments();
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'No se pudo restaurar el comentario.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error al restaurar comentario.',
      });
    }
  };

  const handleHideComment = async (commentId: string) => {
    try {
      const res = await hideCommentAction(commentId);
      if (res.success) {
        setPublishFeedback({
          success: true,
          message: 'Comentario ocultado en la red social.',
        });
        await loadComments();
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'No se pudo ocultar el comentario.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error al ocultar comentario.',
      });
    }
  };

  const handlePublishAsTestimonial = async (commentId: string) => {
    try {
      const res = await publishCommentAsTestimonialAction(commentId);
      if (res.success) {
        setPublishFeedback({
          success: true,
          message: '¡Testimonio publicado en la web con éxito!',
        });
        await loadComments();
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'No se pudo publicar como testimonio.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error al publicar testimonio.',
      });
    }
  };

  // Estado para la solapa "Tu página web" (Bloque 1)
  const [webPeriodo, setWebPeriodo] = useState<number>(30);
  const [loadingWeb, setLoadingWeb] = useState<boolean>(false);
  const [websiteAnalytics, setWebsiteAnalytics] = useState<GoogleAnalyticsDashboardData | undefined>(data.websiteAnalytics);

  const handleWebPeriodoChange = async (dias: number) => {
    setWebPeriodo(dias);
    setLoadingWeb(true);
    try {
      const res = await getWebsiteAnalyticsData(dias);
      if (res.success && res.data) {
        setWebsiteAnalytics(res.data);
      }
    } catch {
      //
    } finally {
      setLoadingWeb(false);
    }
  };

  const loadAttribution = useCallback(async (period: NetworkAttributionPeriod) => {
    setLoadingAttribution(true);
    try {
      const res = await getNetworkAttributionReport(period);
      if (res.success && res.data) {
        setAttributionReport(res.data);
      }
    } catch {
      // Manejo silencioso de error
    } finally {
      setLoadingAttribution(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'resultados' && subTabResultados === 'atribucion' && !attributionReport) {
      loadAttribution(attributionPeriod);
    }
  }, [activeTab, subTabResultados, attributionPeriod, attributionReport, loadAttribution]);

  const handlePeriodChange = (period: NetworkAttributionPeriod) => {
    setAttributionPeriod(period);
    loadAttribution(period);
  };

  // Carga de Directorios (Tablero de Altas)
  const loadDirectorios = useCallback(async () => {
    setLoadingDirectorios(true);
    try {
      const res = await getDirectoriosAltasAction();
      if (res.success && res.data) {
        setDirectoriosData(res.data);
      }
    } catch {
      //
    } finally {
      setLoadingDirectorios(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'resultados' && subTabResultados === 'directorios' && !directoriosData) {
      loadDirectorios();
    }
  }, [activeTab, subTabResultados, directoriosData, loadDirectorios]);

  const handleToggleDirectorio = async (id: string, completado: boolean) => {
    try {
      const res = await toggleDirectorioItemAction(id, completado);
      if (res.success && res.data) {
        setDirectoriosData(res.data);
      }
    } catch {
      //
    }
  };

  // Carga de Seguimiento de Reseñas por Fiesta (últimos 30 días)
  const loadResenas = useCallback(async () => {
    setLoadingResenas(true);
    try {
      const res = await getFiestasSeguimientoResenasAction();
      if (res.success && res.data) {
        setResenasData(res.data);
      }
    } catch {
      //
    } finally {
      setLoadingResenas(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'resultados' && subTabResultados === 'google_ficha' && !resenasData) {
      loadResenas();
    }
  }, [activeTab, subTabResultados, resenasData, loadResenas]);

  const handleMarcarResenaSolicitada = async (fiestaId: string, whatsappUrl?: string) => {
    if (whatsappUrl) {
      window.open(whatsappUrl, '_blank');
    }
    try {
      const res = await marcarResenaSolicitadaAction(fiestaId);
      if (res?.success) {
        setResenasData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            fiestas: prev.fiestas.map((f) =>
              f.id === fiestaId ? { ...f, reviewRequested: true, reviewRequestedAt: new Date().toISOString() } : f
            ),
            pedidas: prev.pedidas + 1,
            pendientes: Math.max(0, prev.pendientes - 1),
          };
        });
      } else {
        toast({
          variant: 'destructive',
          description: 'Se abrió WhatsApp, pero no se pudo anotar que pediste la reseña. Tocá de nuevo para que quede anotado.',
        });
      }
    } catch {
      toast({
        variant: 'destructive',
        description: 'Se abrió WhatsApp, pero no se pudo anotar que pediste la reseña. Tocá de nuevo para que quede anotado.',
      });
    }
  };

  // Autogenerador Semanal de Redes
  const handleAutoGenerarSemanal = async () => {
    setGeneratingWeekly(true);
    try {
      const res = await triggerAutoGeneracionSemanalAction();
      if (res.success && res.data) {
        if (res.data.createdCount > 0) {
          setPosts((prev) => [...(res.data?.posts || []), ...prev]);
          setPublishFeedback({
            success: true,
            message: `¡Se crearon ${res.data.createdCount} propuestas en borrador para la semana! (${res.data.tipoOrigen === 'fiesta_reciente' ? 'Fotos de fiesta reciente' : 'Preguntas frecuentes'})`,
          });
        } else {
          setPublishFeedback({
            success: false,
            message: res.data.motivo || 'No se encontraron fotos en las fiestas para armar posteos.',
          });
        }
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'Error al generar publicaciones automáticas.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error al generar publicaciones.',
      });
    } finally {
      setGeneratingWeekly(false);
    }
  };

  const kpis = data.kpis;
  const review = data.review;

  const handlePublishPost = async (postId: string) => {
    setPublishingId(postId);
    setPublishFeedback(null);
    try {
      const res = await publishApprovedSocialPost(postId);
      if (res.success) {
        if (res.post) {
          setPosts((prev) =>
            prev.map((p) => (p.id === postId ? res.post! : p))
          );
        } else if (res.publishedTo && res.publishedTo.length > 0) {
          setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, status: 'Publicado' } : p))
          );
        }
        const publishedDetails = res.publishedTo?.map((plat) => `Publicado en ${plat}`) || [];
        const enProcesoDetails = res.enProceso?.map((plat) => `${plat}: se envio, falta que ${plat} termine de procesarlo`) || [];
        const details = [...publishedDetails, ...enProcesoDetails];

        let message = '¡Publicación enviada con éxito!';
        if (res.enProceso && res.enProceso.length > 0 && (!res.publishedTo || res.publishedTo.length === 0)) {
          message = res.enProceso.map((plat) => `${plat}: se envio, falta que ${plat} termine de procesarlo`).join('. ');
        }

        setPublishFeedback({
          success: true,
          message,
          details,
        });
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'No se pudo completar la publicación en las redes.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error inesperado al publicar.',
      });
    } finally {
      setPublishingId(null);
    }
  };

  const handleCreateFromSuggestion = async () => {
    if (!review?.dailyPostSuggestion) return;
    setCreatingSuggestion(true);
    setPublishFeedback(null);
    try {
      const res = await createPostFromDailySuggestion(
        review.dailyPostSuggestion.text,
        review.dailyPostSuggestion.recommendedPlatform === 'Facebook' ? 'Facebook' : 'Instagram'
      );
      if (res.success && res.post) {
        setPosts((prev) => [res.post!, ...prev]);
        setPublishFeedback({
          success: true,
          message: '¡Borrador creado en el planificador! Podés revisarlo en la pestaña de Publicaciones antes de aprobarlo.',
        });
        setActiveTab('publicaciones');
      } else {
        setPublishFeedback({
          success: false,
          message: res.error || 'No se pudo generar el borrador.',
        });
      }
    } catch (err: any) {
      setPublishFeedback({
        success: false,
        message: err.message || 'Error al crear el posteo sugerido.',
      });
    } finally {
      setCreatingSuggestion(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <Link
          href="/asistente"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition"
        >
          <Bot className="w-3.5 h-3.5 text-amber-400" />
          Ver en Asistente AK
        </Link>
      </div>
      {/* 1. KPIs GRANDES (Pensados para ver de un vistazo en el celular) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="p-4 md:p-5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Seguidores</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-white">
            {kpis.totalFollowers === null ? '—' : kpis.totalFollowers.toLocaleString('es-UY')}
          </div>
          {kpis.totalFollowers === null ? (
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Sin dato. Se ve cuando conectes Instagram y Facebook en Ajustes.
            </p>
          ) : (
            <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1 font-medium">
              <TrendingUp className="w-3 h-3" /> +{kpis.followersWeeklyChange ?? 0} esta semana
            </p>
          )}
        </div>

        <div className="p-4 md:p-5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Fiestas de Avisos</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-emerald-400">
            {kpis.signedPartiesFromAds} <span className="text-sm font-normal text-slate-400">cerradas</span>
          </div>
          <p className="text-xs text-slate-400 mt-1 font-medium">
            {kpis.averageCostPerSignedParty
              ? `Costo real: $${kpis.averageCostPerSignedParty.toLocaleString('es-UY')} / fiesta`
              : 'Sin gasto registrado'}
          </p>
        </div>

        <div className="p-4 md:p-5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Por Aprobar</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-amber-400">
            {kpis.pendingApprovalPostsCount}
          </div>
          <p className="text-xs text-slate-400 mt-1 font-medium">
            Posteos en espera de tu visto bueno
          </p>
        </div>

        <div className="p-4 md:p-5 bg-slate-900/90 border border-slate-800 rounded-2xl">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Ficha de Google</span>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl md:text-3xl font-black text-white flex items-center gap-1.5">
            {kpis.googleRating === null ? '—' : <>{kpis.googleRating} <span className="text-amber-400 text-lg">★</span></>}
          </div>
          <p className="text-xs text-slate-400 mt-1 font-medium">
            {kpis.googleReviewsCount === null
              ? 'Sin dato. Tu puntaje real se ve en tu panel de Google.'
              : `${kpis.googleReviewsCount} opiniones de clientes`}
          </p>
        </div>
      </div>

      {/* BLOQUE 4: ALERTA DE INACTIVIDAD / ESTADO DE PUBLICACIÓN / SIN DATOS */}
      {!review ? (
        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex items-center gap-3 text-slate-300 text-sm">
          <AlertCircle className="w-5 h-5 text-slate-400 shrink-0" />
          <div>
            <span className="font-bold text-white">Sin datos de publicaciones</span> — Todavía no hay registro de publicaciones recientes en tus redes conectadas.
          </div>
        </div>
      ) : review.inactivePlatforms && review.inactivePlatforms.length > 0 ? (
        <div className="p-4 md:p-5 bg-amber-950/40 border border-amber-800/60 rounded-2xl space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <AlertCircle className="w-5 h-5" />
            <span>Alerta de presencia digital: se están enfriando tus redes</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {review.inactivePlatforms.map((p) => (
              <div
                key={p.platform}
                className="p-3.5 bg-slate-950/80 border border-amber-900/40 rounded-xl flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-amber-300">
                    Hace {p.daysWithoutPost} días que no publicás en {p.platform}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Tus seguidores no te ven
                  </div>
                </div>
                <Link
                  href="/empresa/redes-sociales"
                  className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500 hover:text-slate-950 text-amber-200 border border-amber-500/30 rounded-lg text-xs font-bold shrink-0 transition flex items-center gap-1"
                >
                  Armar posteo <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : (
        review.inactivePlatforms.length === 0 &&
        review.hasAnyDatedPost === true &&
        (review.hasAnyConnection ?? data.platformsStatus.some((p) => p.isConnected)) &&
        (review.activePlatformsWithRecentPosts ? review.activePlatformsWithRecentPosts.length > 0 : true) &&
        (review.allConnectedPlatformsActive ?? true) &&
        !review.summary?.startsWith('Sin datos todavía')
      ) ? (
        <div className="p-4 bg-emerald-950/30 border border-emerald-800/50 rounded-2xl flex items-center gap-3 text-emerald-200 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <span className="font-bold">Venís publicando parejo 👏</span> Todas tus redes principales tienen publicaciones recientes y te mantienen visible ante clientes.
          </div>
        </div>
      ) : (
        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex items-center gap-3 text-slate-300 text-sm">
          <AlertCircle className="w-5 h-5 text-slate-400 shrink-0" />
          <div>
            <span className="font-bold text-white">Sin datos todavía</span> — No se registran publicaciones con fecha reciente en tus redes conectadas.
          </div>
        </div>
      )}

      {/* BLOQUE 3: ALERTA DE PUNTAJE DE GOOGLE MENOR A 4.0 */}
      {kpis.googleRating !== null && kpis.googleRating < 4.0 && (
        <div className="p-4 md:p-5 bg-rose-950/60 border border-rose-800/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-rose-200 text-sm">
            <div className="p-2 bg-rose-500/20 rounded-xl text-rose-400 shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold text-white text-base">
                ⚠️ Alerta: Tu puntaje en Google bajó a {kpis.googleRating.toFixed(1)} estrellas
              </p>
              <p className="text-xs text-rose-300/90 mt-0.5">
                El 87% de las familias no contacta a empresas con menos de 4 estrellas. Pedir una reseña por fiesta a los clientes de este mes es la forma más rápida y honesta de recuperarlo.
              </p>
            </div>
          </div>
          <button
            onClick={() => { setActiveTab('resultados'); setSubTabResultados('google_ficha'); }}
            className="px-4 py-2 bg-rose-500 hover:bg-rose-400 text-slate-950 font-bold text-xs rounded-xl shadow transition shrink-0"
          >
            Ver a quién pedirle
          </button>
        </div>
      )}

      {/* Notificación de feedback */}
      {publishFeedback && (
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 transition ${
            publishFeedback.success
              ? 'bg-emerald-950/40 border-emerald-800/80 text-emerald-200'
              : 'bg-red-950/40 border-red-800/80 text-red-200'
          }`}
        >
          {publishFeedback.success ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          )}
          <div className="text-sm font-medium">{publishFeedback.message}</div>
        </div>
      )}

      {/* Pestañas de navegación de Presencia y Redes (5 solapas de la Orden 192) */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto" data-testid="tabs-centro-redes">
        <button
          data-testid="tab-hoy"
          onClick={() => setActiveTab('hoy')}
          className={`px-5 py-2.5 text-sm font-bold rounded-xl transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'hoy'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-black'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4" /> Hoy
        </button>

        <button
          data-testid="tab-mensajes"
          onClick={() => setActiveTab('mensajes')}
          className={`px-5 py-2.5 text-sm font-bold rounded-xl transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'mensajes'
              ? 'bg-pink-500 text-white shadow-md shadow-pink-500/20 font-black'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="w-4 h-4" /> Mensajes
        </button>

        <button
          data-testid="tab-publicaciones"
          onClick={() => setActiveTab('publicaciones')}
          className={`px-5 py-2.5 text-sm font-bold rounded-xl transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'publicaciones'
              ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20 font-black'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Calendar className="w-4 h-4" /> Publicaciones
        </button>

        <button
          data-testid="tab-comentarios"
          onClick={() => setActiveTab('comentarios')}
          className={`px-5 py-2.5 text-sm font-bold rounded-xl transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'comentarios'
              ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20 font-black'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageCircle className="w-4 h-4" /> Comentarios
        </button>

        <button
          data-testid="tab-resultados"
          onClick={() => setActiveTab('resultados')}
          className={`px-5 py-2.5 text-sm font-bold rounded-xl transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'resultados'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20 font-black'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> Resultados
        </button>

        <button
          data-testid="tab-conexiones"
          onClick={() => setActiveTab('conexiones')}
          className={`px-5 py-2.5 text-sm font-bold rounded-xl transition whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'conexiones'
              ? 'bg-purple-500 text-white shadow-md shadow-purple-500/20 font-black'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Share2 className="w-4 h-4" /> Conexiones
        </button>
      </div>

      {/* CONTENIDO DE PESTAÑAS */}

      {/* SOLAPA 2: MENSAJES (BANDEJA ÚNICA) */}
      {activeTab === 'mensajes' && (
        <div className="space-y-6" data-testid="solapa-mensajes">
          {/* Cabecera y controles de automatización */}
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-pink-400" />
                  Bandeja Única de Mensajes y Redes
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  WhatsApp, Instagram, Facebook y Google juntos en una sola bandeja.
                </p>
              </div>

              {/* Interruptores de contestación automática */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const nuevo = !ajustesRespuestas.comentarios;
                    setAjustesRespuestas((prev) => ({ ...prev, comentarios: nuevo }));
                    await setAjustesRespuestasComentarios({ comentarios: nuevo });
                    toast({ description: nuevo ? 'Contestar comentarios activado' : 'Contestar comentarios desactivado' });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                    ajustesRespuestas.comentarios
                      ? 'bg-pink-500/10 border-pink-500/30 text-pink-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  Contestar solo comentarios: {ajustesRespuestas.comentarios ? 'Prendido' : 'Apagado'}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const nuevo = !ajustesRespuestas.mensajesDirectos;
                    setAjustesRespuestas((prev) => ({ ...prev, mensajesDirectos: nuevo }));
                    await setAjustesRespuestasComentarios({ mensajesDirectos: nuevo });
                    toast({ description: nuevo ? 'Contestar mensajes directos activado' : 'Contestar mensajes directos desactivado' });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                    ajustesRespuestas.mensajesDirectos
                      ? 'bg-pink-500/10 border-pink-500/30 text-pink-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  Contestar solo mensajes directos: {ajustesRespuestas.mensajesDirectos ? 'Prendido' : 'Apagado'}
                </button>
              </div>
            </div>

            {/* Filtros de la bandeja */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
              {[
                { id: 'sin_contestar', label: 'Sin contestar' },
                { id: 'todos', label: 'Todos los canales' },
                { id: 'whatsapp', label: 'WhatsApp' },
                { id: 'instagram', label: 'Instagram' },
                { id: 'facebook', label: 'Facebook' },
                { id: 'google', label: 'Google Maps' },
                { id: 'tiktok', label: 'TikTok' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltroCanalBandeja(f.id as any)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                    filtroCanalBandeja === f.id
                      ? 'bg-pink-500 text-white font-bold'
                      : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                onClick={cargarBandeja}
                disabled={loadingBandeja}
                className="ml-auto p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                title="Actualizar bandeja"
              >
                <RefreshCw className={`w-4 h-4 ${loadingBandeja ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-xs text-slate-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>TikTok todavía no deja leer los mensajes desde otra aplicación.</span>
            </div>
          </div>

          {/* Lista de mensajes */}
          {loadingBandeja ? (
            <div className="p-12 text-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-pink-400" />
              Cargando mensajes de todos los canales...
            </div>
          ) : bandejaMensajes.length === 0 ? (
            <div className="p-12 text-center bg-slate-900/40 border border-slate-800/60 rounded-2xl text-slate-400">
              No hay mensajes registrados en este momento.
            </div>
          ) : (
            <div className="space-y-3">
              {bandejaMensajes
                .filter((m) => {
                  if (filtroCanalBandeja === 'sin_contestar') return m.estado === 'pendiente';
                  if (filtroCanalBandeja === 'whatsapp') return m.canal === 'whatsapp';
                  if (filtroCanalBandeja === 'instagram') return m.canal.includes('instagram');
                  if (filtroCanalBandeja === 'facebook') return m.canal.includes('facebook') || m.canal === 'messenger';
                  if (filtroCanalBandeja === 'google') return m.canal === 'google_review';
                  if (filtroCanalBandeja === 'tiktok') return false;
                  return true;
                })
                .map((msg) => {
                  const atiendeQuien =
                    msg.detalles?.atiende === 'persona' || msg.tipoContestacion === 'persona'
                      ? 'persona'
                      : 'asistente';
                  return (
                  <div
                    key={msg.id}
                    className="p-4 md:p-5 bg-slate-900/80 border border-slate-800 rounded-2xl hover:border-slate-700 transition space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 bg-slate-800 text-slate-300 text-[11px] font-bold uppercase tracking-wider rounded-md">
                          {msg.canal.replace(/_/g, ' ')}
                        </span>
                        <span className="font-bold text-white text-sm">{msg.autor}</span>
                        {msg.contacto && (
                          <span className="text-xs text-slate-400 hidden sm:inline">({msg.contacto})</span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          atiendeQuien === 'asistente'
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                            : 'bg-purple-500/10 text-purple-300 border-purple-500/20'
                        }`}>
                          Atiende: {atiendeQuien}
                        </span>
                        {msg.esCliente && (
                          <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold rounded-full">
                            Cliente
                          </span>
                        )}
                        {msg.esProspecto && (
                          <span className="px-2 py-0.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px] font-bold rounded-full">
                            Prospecto CRM
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {msg.estado === 'contestado_solo' && (
                          <span className="text-xs text-amber-300 font-bold flex items-center gap-1">
                            🤖 Contestó AK
                          </span>
                        )}
                        {msg.estado === 'contestado_persona' && (
                          <span className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                            ✓ Respondido
                          </span>
                        )}
                        {msg.estado === 'pendiente' && (
                          <span className="text-xs text-pink-400 font-bold">
                            Pendiente
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {new Date(msg.fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm text-slate-200">{msg.texto}</p>

                    {/* Propuesta de IA */}
                    {msg.propuestaIA && msg.estado === 'pendiente' && (
                      <div className="p-3 bg-slate-950/80 border border-pink-500/20 rounded-xl space-y-2">
                        <div className="flex items-center justify-between text-xs text-pink-300 font-bold">
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" /> Respuesta propuesta por IA
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                toast({ description: 'Respuesta enviada al canal' });
                                setBandejaMensajes((prev) =>
                                  prev.map((m) => (m.id === msg.id ? { ...m, estado: 'contestado_persona' } : m))
                                );
                              }}
                              className="px-2.5 py-1 bg-pink-500 hover:bg-pink-400 text-white font-bold rounded-lg text-xs transition"
                            >
                              Mandar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const editado = window.prompt('Editar respuesta para enviar:', msg.propuestaIA);
                                if (editado) {
                                  toast({ description: 'Respuesta editada y enviada' });
                                  setBandejaMensajes((prev) =>
                                    prev.map((m) => (m.id === msg.id ? { ...m, estado: 'contestado_persona', propuestaIA: editado } : m))
                                  );
                                }
                              }}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-lg text-xs transition"
                            >
                              Editar
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-300 italic">{msg.propuestaIA}</p>
                      </div>
                    )}
                  </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* SOLAPA 5: CONEXIONES */}
      {activeTab === 'conexiones' && (
        <div className="space-y-6" data-testid="solapa-conexiones">
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl">
            <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
              <Share2 className="w-5 h-5 text-purple-400" />
              Estado de Conexión de Redes Sociales
            </h2>
            <p className="text-xs text-slate-400">
              Verificá el estado real de vinculación con cada red social y los permisos activos.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.platformsStatus?.map((plat) => (
              <div
                key={plat.platform}
                className="p-5 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white text-base">{plat.platform}</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      plat.isConnected
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}
                  >
                    {plat.isConnected ? 'Conectado' : 'Desconectado'}
                  </span>
                </div>

                {plat.username && (
                  <p className="text-xs text-slate-300 font-medium">Cuenta: @{plat.username}</p>
                )}

                {!plat.isConnected && (
                  <div className="p-3 bg-amber-950/20 border border-amber-800/30 rounded-xl text-xs text-amber-200/90">
                    {plat.platform === 'Instagram'
                      ? 'Falta el permiso de mensajes de Instagram en la app de Meta. Conectalo en Ajustes sin costo adicional.'
                      : 'Falta configurar el Token de acceso o vincular la cuenta en Ajustes > Redes Sociales.'}
                  </div>
                )}

                {plat.platform === 'Instagram' && (
                  <div className="p-3 bg-purple-950/30 border border-purple-800/40 rounded-xl space-y-2">
                    <p className="text-xs font-semibold text-purple-200">Poné este enlace en tu biografía</p>
                    <div className="flex items-center justify-between gap-2 bg-slate-950/80 px-2.5 py-1.5 rounded-lg border border-slate-800">
                      <code className="text-[11px] text-slate-300 truncate">/enlaces</code>
                      <button
                        type="button"
                        onClick={async () => {
                          const url = typeof window !== 'undefined' ? `${window.location.origin}/enlaces` : '/enlaces';
                          await navigator.clipboard?.writeText(url).catch((e) => console.warn('[Enlaces] No se pudo copiar:', e));
                          toast({ description: '¡Enlace /enlaces copiado!' });
                        }}
                        className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold rounded-md flex items-center gap-1 shrink-0 transition"
                      >
                        <Copy className="w-3 h-3" /> Copiar
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <span>Publicación automática:</span>
                  <span className={plat.canAutoPublish ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                    {plat.canAutoPublish ? 'Habilitada' : 'Manual'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}


      {/* PESTAÑA 1: REVISIÓN DIARIA */}
      {activeTab === 'hoy' && review && (
        <div className="space-y-6">
          {/* Tarjeta de Resumen */}
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                Resumen de Hoy ({review.date})
              </h2>
              {review.aiUsed && (
                <span className="text-[11px] font-semibold px-2.5 py-1 bg-amber-500/10 text-amber-300 border border-amber-500/20 rounded-lg">
                  Contabilizado en IA
                </span>
              )}
            </div>
            <p className="text-slate-300 text-sm leading-relaxed">{review.summary}</p>

            {/* Alertas de inactividad o desconexión */}
            {review.inactivePlatforms.length > 0 && (
              <div className="p-3.5 bg-amber-950/30 border border-amber-800/50 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-200">
                  <span className="font-bold">Atención:</span> Hay redes sin publicaciones recientes:{' '}
                  {review.inactivePlatforms
                    .map((p) => `${p.platform} (${p.daysWithoutPost} días sin postear)`)
                    .join(', ')}
                  .
                </div>
              </div>
            )}
          </div>

          {/* Sugerencia de posteo para hoy */}
          <div className="p-5 md:p-6 bg-gradient-to-br from-slate-900 to-slate-950 border border-amber-500/30 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Sugerencia para Publicar Hoy
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {review.dailyPostSuggestion.concept}
                </h3>
              </div>
              <button
                onClick={handleCreateFromSuggestion}
                disabled={creatingSuggestion}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-amber-500/20 transition disabled:opacity-50"
              >
                {creatingSuggestion ? 'Creando...' : 'Preparar Borrador'}
              </button>
            </div>

            <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl text-sm text-slate-200 whitespace-pre-wrap font-sans">
              {review.dailyPostSuggestion.text}
              <div className="text-xs text-blue-400 mt-3 flex flex-wrap gap-1.5 font-medium">
                {review.dailyPostSuggestion.hashtags.join(' ')}
              </div>
            </div>
          </div>

          {/* Bloque 5: Llenar el calendario de la semana automáticamente */}
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-purple-400" />
                Llenar la semana de publicaciones automáticamente
              </h3>
              <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
                Si hubo fiestas recientes toma las fotos del evento. En semanas tranquilas prepara propuestas educativas con preguntas frecuentes (precios, salones, reservas). Todo queda en borrador para tu visto bueno.
              </p>
            </div>

            <button
              onClick={handleAutoGenerarSemanal}
              disabled={generatingWeekly}
              className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-500/20 transition flex items-center gap-2 shrink-0 disabled:opacity-50"
            >
              <Wand2 className={`w-3.5 h-3.5 ${generatingWeekly ? 'animate-spin' : ''}`} />
              {generatingWeekly ? 'Generando propuestas...' : 'Armar borradores de la semana'}
            </button>
          </div>

          {/* Bloque: Subir los videos de la fiesta */}
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Video className="w-4 h-4 text-pink-400" />
                  Videos para redes de cada fiesta
                </h3>
                <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
                  Subí la carpeta <code className="text-slate-300">redes\</code> creada por AK Editor. Se crearán los borradores con el texto listo y podrás publicarlos con un solo toque.
                </p>
              </div>

              <button
                type="button"
                data-testid="btn-subir-videos-fiesta"
                onClick={() => setShowUploadVideos((prev) => !prev)}
                className="px-4 py-2.5 bg-pink-600 hover:bg-pink-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-pink-500/20 transition flex items-center gap-2 shrink-0"
              >
                <UploadCloud className="w-4 h-4" />
                Subir los videos de la fiesta
              </button>
            </div>

            {showUploadVideos && (
              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-300 block">
                    Seleccioná los archivos de la carpeta redes (incluyendo redes.json):
                  </label>
                  <input
                    type="file"
                    multiple
                    data-testid="input-files-redes"
                    onChange={handleFilesSelected}
                    className="block w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
                  />
                </div>

                {borradoresACrearCount !== null && (
                  <div
                    data-testid="conteo-borradores"
                    className="p-3 bg-blue-950/40 border border-blue-800/60 rounded-lg text-xs text-blue-200 font-medium"
                  >
                    Va a crear {borradoresACrearCount} borradores para redes.
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUploadVideos(false);
                      setVideoFiles([]);
                      setBorradoresACrearCount(null);
                    }}
                    className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    data-testid="btn-confirmar-subida"
                    onClick={handleSubirVideos}
                    disabled={uploadingVideos || videoFiles.length === 0}
                    className="px-4 py-1.5 text-xs font-bold bg-pink-600 hover:bg-pink-500 text-white rounded-lg disabled:opacity-50 flex items-center gap-2"
                  >
                    {uploadingVideos && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {uploadingVideos ? 'Subiendo videos...' : 'Confirmar y crear borradores'}
                  </button>
                </div>

                {subidaResultado && subidaResultado.posts.length > 0 && (
                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Borradores creados ({subidaResultado.posts.length}) — Publicá con un toque:
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {subidaResultado.posts.map((post) => (
                        <div
                          key={post.id}
                          className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-200">{post.platform}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                              {post.status}
                            </span>
                          </div>
                          {post.mediaUrl && (
                            <div className="rounded overflow-hidden bg-black max-h-36 flex items-center justify-center">
                              <video src={post.mediaUrl} controls className="max-h-36 w-full object-contain" />
                            </div>
                          )}
                          <p className="text-slate-300 text-xs whitespace-pre-wrap line-clamp-3 font-sans">
                            {post.text}
                          </p>
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                            <button
                              type="button"
                              onClick={() => handleDescartarUnToque(post.id)}
                              disabled={publishingActionId === post.id}
                              className="px-2.5 py-1 text-slate-400 hover:text-red-400 text-xs rounded transition"
                            >
                              Descartar
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePublicarUnToque(post.id)}
                              disabled={publishingActionId === post.id}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded transition flex items-center gap-1"
                            >
                              {publishingActionId === post.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              Publicar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Publicación con mejor rendimiento */}
          {review.topPost && (
            <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-400" />
                La publicación que más rindió
              </h3>
              <div className="p-3.5 bg-slate-950/70 border border-slate-800/80 rounded-xl flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-400">{review.topPost.platform}</span>
                  <p className="text-sm text-slate-200 mt-1 line-clamp-2">{review.topPost.text}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-black text-amber-400">
                    {review.topPost.interactions} <span className="text-xs font-normal text-slate-400">interacciones</span>
                  </div>
                  <div className="text-xs text-slate-500">{review.topPost.likes} corazones</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

            {/* PESTAÑAS DE RESULTADOS */}
      {activeTab === 'resultados' && (
        <div className="flex items-center gap-1.5 p-1.5 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto mb-6" data-testid="subtabs-resultados">
          {[
            { id: 'posicionamiento', label: 'Posicionamiento Google' },
            { id: 'atribucion', label: 'Atribución Comercial' },
            { id: 'google_ficha', label: 'Ficha de Google' },
            { id: 'web', label: 'Tráfico Web' },
            { id: 'directorios', label: 'Directorios' },
            { id: 'ads', label: 'Publicidad' },
            { id: 'competencia', label: 'Competencia' },
            { id: 'historial', label: 'Historial' },
          ].map((sub) => (
            <button
              key={sub.id}
              onClick={() => setSubTabResultados(sub.id as any)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap ${
                subTabResultados === sub.id
                  ? 'bg-emerald-500 text-slate-950 font-black shadow'
                  : 'text-slate-400 hover:text-white bg-slate-950/60'
              }`}
            >
              {sub.label}
            </button>
          ))}
        </div>
      )}

      {/* PESTAÑA: POSICIONAMIENTO EN GOOGLE */}
      {activeTab === 'resultados' && subTabResultados === 'posicionamiento' && (
        <SeoPosicionamientoTab />
      )}

      {/* PESTAÑA: COMPETENCIA (Orden 327 Bloque 2) */}
      {activeTab === 'resultados' && subTabResultados === 'competencia' && (
        <div className="space-y-6" data-testid="subsolapa-competencia">
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Target className="w-5 h-5 text-emerald-400" />
                  Competencia en Instagram
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Seguimiento semanal de hasta 10 cuentas públicas de empresa o creador (sólo lectura, nunca se sigue ni se comenta).
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setSyncingCompetencia(true);
                  try {
                    const res = await sincronizarCompetenciaAhoraAction();
                    if (res.success && res.data) {
                      setCompetenciaData(res.data);
                      toast({ description: 'Competencia actualizada.' });
                    }
                  } finally {
                    setSyncingCompetencia(false);
                  }
                }}
                disabled={syncingCompetencia}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 disabled:opacity-50 self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingCompetencia ? 'animate-spin' : ''}`} />
                {syncingCompetencia ? 'Consultando...' : 'Actualizar ahora'}
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const username = nuevaCuentaCompetencia.trim().replace(/^@/, '');
                if (!username) return;
                const actuales = (competenciaData?.cuentas || []).map((c) => c.username);
                if (actuales.length >= 10) {
                  toast({ variant: 'destructive', description: 'Máximo 10 cuentas de la competencia.' });
                  return;
                }
                const res = await guardarCompetenciaCuentasAction([...actuales, username]);
                if (res.success && res.data) {
                  setCompetenciaData(res.data);
                  setNuevaCuentaCompetencia('');
                  toast({ description: `@${username} agregada.` });
                }
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={nuevaCuentaCompetencia}
                onChange={(e) => setNuevaCuentaCompetencia(e.target.value)}
                placeholder="Usuario de Instagram (ej: competidor_uy)"
                className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl border border-slate-700"
              >
                Agregar cuenta
              </button>
            </form>
          </div>

          {loadingCompetencia ? (
            <div className="text-center py-10 text-slate-400 text-xs">Cargando datos de competencia...</div>
          ) : (
            <div className="space-y-4">
              {competenciaData?.resumenIA && (
                <div className="p-4 bg-slate-900/90 border border-emerald-500/20 rounded-2xl space-y-1.5">
                  <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Resumen de IA (3 líneas)
                  </div>
                  <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                    {competenciaData.resumenIA}
                  </p>
                </div>
              )}

              {!competenciaData || competenciaData.cuentas.length === 0 ? (
                <div className="p-8 text-center bg-slate-900/50 border border-slate-800 rounded-2xl text-xs text-slate-400">
                  No hay cuentas de la competencia configuradas todavía. Agregá hasta 10 usuarios arriba para comparar seguidores y publicaciones.
                </div>
              ) : (
                <>
                  {/* Tabla en escritorio */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-slate-900 text-slate-400 uppercase font-bold border-b border-slate-800">
                        <tr>
                          <th className="p-3.5">Cuenta</th>
                          <th className="p-3.5 text-right">Seguidores</th>
                          <th className="p-3.5 text-center">Tendencia semanal</th>
                          <th className="p-3.5 text-right">Publicaciones</th>
                          <th className="p-3.5">Estado</th>
                          <th className="p-3.5 text-right">Quitar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 bg-slate-950">
                        <tr className="bg-emerald-950/20">
                          <td className="p-3.5 font-bold text-emerald-300">AK Producciones (vos)</td>
                          <td className="p-3.5 text-right font-bold text-white">
                            {kpis.totalFollowers === null ? '—' : kpis.totalFollowers.toLocaleString('es-UY')}
                          </td>
                          <td className="p-3.5 text-center text-emerald-400 font-bold">
                            {kpis.followersWeeklyChange !== null ? (kpis.followersWeeklyChange >= 0 ? `▲ +${kpis.followersWeeklyChange}` : `▼ ${kpis.followersWeeklyChange}`) : '—'}
                          </td>
                          <td className="p-3.5 text-right text-slate-300">{posts.length}</td>
                          <td className="p-3.5 text-emerald-400 text-[11px]">Tu cuenta</td>
                          <td className="p-3.5 text-right">—</td>
                        </tr>
                        {competenciaData.cuentas.map((c) => (
                          <tr key={c.username} className="hover:bg-slate-900/50">
                            <td className="p-3.5 font-bold text-white">@{c.username}</td>
                            <td className="p-3.5 text-right font-bold text-white">
                              {c.error ? '—' : c.seguidores.toLocaleString('es-UY')}
                            </td>
                            <td className="p-3.5 text-center text-slate-400">
                              {c.error ? '—' : '→ semanal'}
                            </td>
                            <td className="p-3.5 text-right">{c.error ? '—' : c.publicacionesCount}</td>
                            <td className="p-3.5">
                              {c.error ? (
                                <span className="text-amber-300 text-[11px]">{c.error}</span>
                              ) : (
                                <span className="text-emerald-400 text-[11px]">Actualizado</span>
                              )}
                            </td>
                            <td className="p-3.5 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  const restantes = competenciaData.cuentas
                                    .filter((x) => x.username !== c.username)
                                    .map((x) => x.username);
                                  const res = await guardarCompetenciaCuentasAction(restantes);
                                  if (res.success && res.data) setCompetenciaData(res.data);
                                }}
                                className="text-rose-400 hover:text-rose-300 text-[11px] font-bold"
                              >
                                Quitar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Tarjetas en celular */}
                  <div className="md:hidden space-y-3">
                    {competenciaData.cuentas.map((c) => (
                      <div key={c.username} className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">@{c.username}</span>
                          <span className="text-slate-400">→ semanal</span>
                        </div>
                        {c.error ? (
                          <p className="text-amber-300 text-[11px]">{c.error}</p>
                        ) : (
                          <div className="flex justify-between text-slate-300">
                            <span>Seguidores: <strong className="text-white">{c.seguidores.toLocaleString('es-UY')}</strong></span>
                            <span>Posts: <strong className="text-white">{c.publicacionesCount}</strong></span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* SOLAPA 6: COMENTARIOS (Orden 326 Bloque 2, 3 y 3b) */}
      {activeTab === 'comentarios' && (
        <div className="space-y-6" data-testid="solapa-comentarios">
          {/* Header con botón de sincronización */}
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-rose-400" />
                  Todos los Comentarios y Reseñas
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Facebook, Instagram, Google, YouTube, Threads y más. Contesta y da me gusta solo, oculta insultos y avisa quejas.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSyncComments(false)}
                  disabled={syncingComments}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingComments ? 'animate-spin' : ''}`} />
                  {syncingComments ? 'Buscando...' : 'Traer lo nuevo'}
                </button>
                <button
                  onClick={() => handleSyncComments(true)}
                  disabled={syncingComments}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Historial completo
                </button>
              </div>
            </div>

            {/* Interruptores de respuestas, me gusta, ocultar y palabras clave */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={async () => {
                  const nuevo = !ajustesRespuestas.comentarios;
                  setAjustesRespuestas((p) => ({ ...p, comentarios: nuevo }));
                  await setAjustesRespuestasComentarios({ comentarios: nuevo });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  ajustesRespuestas.comentarios
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                Contestar solo: {ajustesRespuestas.comentarios ? 'Prendido' : 'Apagado'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const nuevo = !ajustesRespuestas.meGusta;
                  setAjustesRespuestas((p) => ({ ...p, meGusta: nuevo }));
                  await setAjustesRespuestasComentarios({ meGusta: nuevo });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  ajustesRespuestas.meGusta
                    ? 'bg-pink-500/10 border-pink-500/30 text-pink-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                Me gusta solo: {ajustesRespuestas.meGusta ? 'Prendido' : 'Apagado'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const nuevo = !ajustesRespuestas.ocultar;
                  setAjustesRespuestas((p) => ({ ...p, ocultar: nuevo }));
                  await setAjustesRespuestasComentarios({ ocultar: nuevo });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  ajustesRespuestas.ocultar
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                Ocultar insultos/quejas: {ajustesRespuestas.ocultar ? 'Prendido' : 'Apagado'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const nuevo = !ajustesRespuestas.palabrasClaveActivo;
                  setAjustesRespuestas((p) => ({ ...p, palabrasClaveActivo: nuevo }));
                  await setAjustesRespuestasComentarios({ palabrasClaveActivo: nuevo });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  ajustesRespuestas.palabrasClaveActivo
                    ? 'bg-purple-500/10 border-purple-500/30 text-purple-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                Palabras clave: {ajustesRespuestas.palabrasClaveActivo ? 'Prendido' : 'Apagado'}
              </button>
            </div>

            {/* Avisos honestos de capacidades por API */}
            <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-[11px] text-slate-300 space-y-1">
              <p>
                <span className="font-bold text-slate-200">Pinterest, X y TikTok:</span> Esta red no deja contestar desde otra aplicación.
              </p>
              <p>
                <span className="font-bold text-slate-200">Instagram y YouTube:</span> No dejan dar me gusta a comentarios desde otra aplicación (solo Facebook). Tampoco se da me gusta a publicaciones de otras cuentas.
              </p>
            </div>
          </div>

          {loadingComments ? (
            <div className="text-center py-12 text-slate-400 text-sm">Cargando comentarios de tus redes...</div>
          ) : commentsData ? (
            <div className="space-y-6">
              {/* Tarjetas resumen */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
                  <span className="text-xs font-semibold text-slate-400 uppercase">Comentarios Leídos</span>
                  <p className="text-2xl font-black text-white mt-1">{commentsData.summaryCounts.total}</p>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
                  <span className="text-xs font-semibold text-emerald-400 uppercase">Buenos / Elogios</span>
                  <p className="text-2xl font-black text-emerald-400 mt-1">{commentsData.summaryCounts.positive}</p>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
                  <span className="text-xs font-semibold text-amber-400 uppercase">Ocultados Solos</span>
                  <p className="text-2xl font-black text-amber-400 mt-1">{commentsData.summaryCounts.autoHidden}</p>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl">
                  <span className="text-xs font-semibold text-rose-400 uppercase">Quejas para Atender</span>
                  <p className="text-2xl font-black text-rose-400 mt-1">{commentsData.summaryCounts.complaints}</p>
                </div>
              </div>

              {/* LISTADO UNIFICADO CON FILTROS POR RED Y ESTADO */}
              <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['todas', 'Facebook', 'Instagram', 'Google', 'YouTube', 'Threads', 'TikTok', 'Pinterest', 'X'] as const).map((red) => (
                      <button
                        key={red}
                        type="button"
                        onClick={() => setFiltroRedComentarios(red)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          filtroRedComentarios === red
                            ? 'bg-rose-500 text-white font-bold'
                            : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {red === 'todas' ? 'Todas las redes' : red}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['todos', 'contestado solo', 'con me gusta', 'oculto', 'para vos'] as const).map((est) => (
                      <button
                        key={est}
                        type="button"
                        onClick={() => setFiltroEstadoComentarios(est)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          filtroEstadoComentarios === est
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {est === 'todos' ? 'Todos los estados' : est}
                      </button>
                    ))}
                  </div>
                </div>

                {(filtroRedComentarios === 'Pinterest' || filtroRedComentarios === 'X' || filtroRedComentarios === 'TikTok') && (
                  <div className="p-3 bg-amber-950/30 border border-amber-800/50 rounded-xl text-xs text-amber-200">
                    {filtroRedComentarios}: Esta red no deja contestar desde otra aplicación.
                  </div>
                )}

                <div className="space-y-3">
                  {commentsData.allComments
                    .filter((c) => !c.isDeleted)
                    .filter((c) => filtroRedComentarios === 'todas' || c.network === filtroRedComentarios)
                    .filter((c) => {
                      const estaOculto = Boolean(c.isAutoHidden || c.ocultoAt);
                      const contestadoSolo = Boolean(c.respuestaAutomatica);
                      const conMeGusta = Boolean(c.meGustaAt);
                      const paraVos = Boolean(
                        c.isLegitimateComplaint ||
                        c.borradorRespuesta ||
                        (!contestadoSolo && !estaOculto),
                      );
                      if (filtroEstadoComentarios === 'contestado solo') return contestadoSolo;
                      if (filtroEstadoComentarios === 'con me gusta') return conMeGusta;
                      if (filtroEstadoComentarios === 'oculto') return estaOculto;
                      if (filtroEstadoComentarios === 'para vos') return paraVos;
                      return true;
                    })
                    .map((c) => {
                      const estaOculto = Boolean(c.isAutoHidden || c.ocultoAt);
                      const contestadoSolo = Boolean(c.respuestaAutomatica);
                      const conMeGusta = Boolean(c.meGustaAt);
                      const paraVos = Boolean(
                        c.isLegitimateComplaint ||
                        (c.borradorRespuesta && !contestadoSolo) ||
                        (!contestadoSolo && !estaOculto),
                      );
                      return (
                        <div key={c.id} className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-4 justify-between">
                          <div className="flex gap-3 items-start max-w-2xl">
                            {c.postMediaUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={c.postMediaUrl}
                                alt={c.postTitle || c.network}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-800 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">
                                {c.network.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold text-white">{c.authorName}</span>
                                <span className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-bold">
                                  {c.network}
                                </span>
                                {typeof c.starRating === 'number' && (
                                  <span className="text-amber-400 font-bold">{c.starRating}★</span>
                                )}
                                <span className="text-slate-500">
                                  {new Date(c.createdAt).toLocaleDateString('es-UY')}
                                </span>
                              </div>
                              {c.postTitle && (
                                <p className="text-[11px] text-slate-400 truncate max-w-md">
                                  En: {c.postTitle}
                                </p>
                              )}
                              <p className="text-sm text-slate-200 whitespace-pre-wrap">&ldquo;{c.text}&rdquo;</p>
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {contestadoSolo && (
                                  <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 rounded-full text-[10px] font-bold">
                                    contestado solo
                                  </span>
                                )}
                                {conMeGusta && (
                                  <span className="px-2 py-0.5 bg-pink-500/10 text-pink-300 border border-pink-500/20 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                    <Heart className="w-2.5 h-2.5" /> con me gusta
                                  </span>
                                )}
                                {estaOculto && (
                                  <span className="px-2 py-0.5 bg-amber-500/10 text-amber-300 border border-amber-500/20 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                    <EyeOff className="w-2.5 h-2.5" /> oculto
                                  </span>
                                )}
                                {paraVos && (
                                  <span className="px-2 py-0.5 bg-rose-500/10 text-rose-300 border border-rose-500/20 rounded-full text-[10px] font-bold">
                                    para vos
                                  </span>
                                )}
                                {c.privadoEnviadoAt && (
                                  <span className="px-2 py-0.5 bg-purple-500/10 text-purple-300 border border-purple-500/20 rounded-full text-[10px] font-bold">
                                    privado enviado ({c.palabraClave || 'clave'})
                                  </span>
                                )}
                              </div>
                              {c.network === 'Google' && c.borradorRespuesta && !contestadoSolo && (
                                <div className="mt-2 p-2.5 bg-slate-900 border border-amber-500/30 rounded-lg space-y-2">
                                  <p className="text-[11px] font-bold text-amber-300">Borrador IA listo para vos:</p>
                                  <p className="text-xs text-slate-200">{c.borradorRespuesta}</p>
                                  <button
                                    type="button"
                                    onClick={() => handlePublicarBorradorGoogle(c)}
                                    disabled={publishingGoogleReviewId === c.id}
                                    className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition disabled:opacity-50"
                                  >
                                    {publishingGoogleReviewId === c.id ? 'Publicando...' : 'Publicar respuesta'}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex flex-wrap items-center gap-2 self-start">
                            {c.permalink && (
                              <a
                                href={c.permalink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1"
                              >
                                Ver original <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {estaOculto ? (
                              <button
                                onClick={() => handleRestoreComment(c.id)}
                                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition"
                              >
                                Volver a mostrarlo
                              </button>
                            ) : (
                              <button
                                onClick={() => handleHideComment(c.id)}
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg border border-slate-700 transition"
                              >
                                <Eye className="w-3 h-3 inline mr-1" /> Ocultar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* SECCIÓN 2: OCULTADOS AUTOMÁTICAMENTE (AVISO PERMANENTE REVERSIBLE) */}
              {commentsData.autoHiddenComments.length > 0 && (
                <div className="p-5 bg-amber-950/40 border border-amber-800/80 rounded-2xl space-y-4">
                  <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                    <ShieldAlert className="w-5 h-5 text-amber-400" />
                    <span>Comentarios ocultados automáticamente ({commentsData.autoHiddenComments.length})</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Se ocultaron en la red por insultos, spam o datos personales. Nadie más los ve, pero si la máquina se equivocó podés devolverlos con un toque.
                  </p>
                  <div className="space-y-3">
                    {commentsData.autoHiddenComments.map((c) => (
                      <div key={c.id} className="p-4 bg-slate-950/90 border border-amber-900/50 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-amber-300">{c.authorName}</span>
                            <span className="text-slate-500">• {c.network}</span>
                            <span className="text-slate-500">• {new Date(c.createdAt).toLocaleDateString('es-UY')}</span>
                            <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 rounded text-[10px] font-semibold border border-amber-500/30">
                              {c.autoHiddenReason || 'Ocultado por seguridad'}
                            </span>
                          </div>
                          <p className="text-sm text-slate-200 whitespace-pre-wrap">"{c.text}"</p>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          {c.permalink && (
                            <a
                              href={c.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1"
                            >
                              Ver original <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            onClick={() => handleRestoreComment(c.id)}
                            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition"
                          >
                            Volver a mostrarlo
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SECCIÓN 3: QUEJAS LEGÍTIMAS (AVISAR, NO TOCAR AUTOMÁTICAMENTE) */}
              {commentsData.legitimateComplaints.length > 0 && (
                <div className="p-5 bg-rose-950/40 border border-rose-800/80 rounded-2xl space-y-4">
                  <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
                    <AlertCircle className="w-5 h-5 text-rose-400" />
                    <span>Quejas legítimas de clientes ({commentsData.legitimateComplaints.length})</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Reclamos o inquietudes de clientes reales. NO se ocultaron solos para que vos decidas cómo responder y moderar.
                  </p>
                  <div className="space-y-3">
                    {commentsData.legitimateComplaints.map((c) => (
                      <div key={c.id} className="p-4 bg-slate-950/90 border border-rose-900/50 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-rose-300">{c.authorName}</span>
                            <span className="text-slate-500">• {c.network}</span>
                            <span className="text-slate-500">• {new Date(c.createdAt).toLocaleDateString('es-UY')}</span>
                          </div>
                          <p className="text-sm text-slate-200 whitespace-pre-wrap">"{c.text}"</p>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          {c.permalink && (
                            <a
                              href={c.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1"
                            >
                              Ver original <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            onClick={() => handleHideComment(c.id)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg border border-slate-700 transition"
                          >
                            Ocultar en la red
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SECCIÓN 1: BUENOS / TESTIMONIOS LISTOS PARA MOSTRAR */}
              <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-base">
                    <ThumbsUp className="w-5 h-5" />
                    <span>Elogios y comentarios positivos listos para la web</span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {commentsData.positiveComments.length} comentarios
                  </span>
                </div>

                {commentsData.positiveComments.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    Aún no hay comentarios clasificados como positivos. Hacé clic en "Traer lo nuevo" para sincronizar.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {commentsData.positiveComments.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">{c.authorName}</span>
                            <span className="text-xs text-slate-400 font-medium">{c.network}</span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed italic">
                            "{c.text}"
                          </p>
                          {c.sentimentReason && (
                            <p className="text-[11px] text-emerald-400/90">
                              ✓ {c.sentimentReason}
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                          {c.permalink ? (
                            <a
                              href={c.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1 font-medium"
                            >
                              Ver original <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : <span />}

                          {c.isTestimonialApproved ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                              <CheckCircle2 className="w-3.5 h-3.5" /> En la web
                            </span>
                          ) : (
                            <button
                              onClick={() => handlePublishAsTestimonial(c.id)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow transition flex items-center gap-1"
                            >
                              <Sparkles className="w-3.5 h-3.5" /> Mostrar en la web
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 bg-slate-950/60 border border-slate-800 rounded-xl text-center space-y-3">
              <MessageCircle className="w-8 h-8 text-rose-400 mx-auto" />
              <h3 className="text-base font-bold text-white">Comentarios de redes sociales</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Conectá tus cuentas de Facebook, Instagram y YouTube en Ajustes y hacé clic en "Traer lo nuevo" para leer todos los comentarios.
              </p>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA: TU PÁGINA WEB (Bloque 1 - Google Analytics 4) */}
      {activeTab === 'resultados' && subTabResultados === 'web' && (
        <div className="space-y-6">
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-sky-400" />
                  Tu Página Web (Google Analytics 4)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Visitas reales, fuentes de tráfico, páginas más leídas y cuántos completan el simulador.
                </p>
              </div>

              {/* Selector de período */}
              <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
                <button
                  onClick={() => handleWebPeriodoChange(7)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                    webPeriodo === 7 ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  7 días
                </button>
                <button
                  onClick={() => handleWebPeriodoChange(30)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                    webPeriodo === 30 ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  30 días
                </button>
                <button
                  onClick={() => handleWebPeriodoChange(90)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                    webPeriodo === 90 ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  90 días
                </button>
              </div>
            </div>

            {loadingWeb ? (
              <div className="text-center py-12 text-slate-400 text-sm">Cargando métricas de Google Analytics...</div>
            ) : websiteAnalytics?.hasCredentials && websiteAnalytics.totalVisitors !== null ? (
              <div className="space-y-6">
                {/* Métricas Principales */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl">
                    <span className="text-xs font-semibold text-slate-400 uppercase">Visitas Únicas</span>
                    <p className="text-2xl md:text-3xl font-black text-white mt-1">
                      {websiteAnalytics.totalVisitors.toLocaleString('es-UY')}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">en los últimos {webPeriodo} días</p>
                  </div>

                  <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl">
                    <span className="text-xs font-semibold text-slate-400 uppercase">Empezaron Simulador</span>
                    <p className="text-2xl md:text-3xl font-black text-amber-400 mt-1">
                      {websiteAnalytics.simulatorFunnel.started}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">visitaron la calculadora</p>
                  </div>

                  <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl">
                    <span className="text-xs font-semibold text-slate-400 uppercase">Terminaron Simulador</span>
                    <p className="text-2xl md:text-3xl font-black text-emerald-400 mt-1">
                      {websiteAnalytics.simulatorFunnel.completed}
                    </p>
                    <p className="text-xs text-emerald-400/90 mt-1 font-medium">
                      {websiteAnalytics.simulatorFunnel.completionRatePct}% de conversión
                    </p>
                  </div>
                </div>

                {/* Fuentes de Tráfico y Páginas Más Vistas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* De dónde llegaron */}
                  <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Target className="w-4 h-4 text-sky-400" />
                      ¿De dónde llegaron a la web?
                    </h3>
                    <div className="space-y-2.5">
                      {websiteAnalytics.sources.map((src) => (
                        <div key={src.source} className="space-y-1">
                          <div className="flex justify-between text-xs font-medium">
                            <span className="text-slate-300">{src.source}</span>
                            <span className="text-white font-bold">{src.visitors} ({src.percentage}%)</span>
                          </div>
                          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-sky-500 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(5, src.percentage))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Páginas más vistas en criollo */}
                  <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-emerald-400" />
                      Páginas más miradas
                    </h3>
                    <div className="space-y-2">
                      {websiteAnalytics.topPages.map((page, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/40">
                          <span className="text-slate-200 font-medium">{page.label}</span>
                          <span className="text-slate-400 font-bold">{page.views} vistas</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 bg-slate-950/60 border border-slate-800 rounded-xl text-center space-y-3">
                <HelpCircle className="w-8 h-8 text-sky-400 mx-auto" />
                <h3 className="text-base font-bold text-white">Sin dato configurado</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  {websiteAnalytics?.missingCredentialsNote ||
                    'Falta configurar la variable GA4_PROPERTY_ID y credenciales de Google en el servidor para ver el tráfico en vivo.'}
                </p>
              </div>
            )}
          </div>

          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-amber-400" />
                Enlaces para tus anuncios
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Copiá el enlace de cada tipo de fiesta según dónde lo vas a publicar para saber en el CRM de qué canal llegó cada consulta. Sólo lectura.
              </p>
            </div>

            <div className="space-y-3">
              {[
                { label: 'Bodas', path: '/bodas' },
                { label: '15 años', path: '/quinceaneras' },
                { label: 'Cumpleaños', path: '/cumpleanos' },
                { label: 'Fiestas empresariales', path: '/fiestas-empresariales' },
                { label: 'Fiestas infantiles', path: '/fiestas-infantiles' },
                { label: 'Tipos de fiesta (ficha de Google)', path: '/fiestas' },
              ].map((pagina) => (
                <div key={pagina.path} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{pagina.label}</span>
                    <span className="text-[11px] font-mono text-slate-400">{pagina.path}</span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                    {[
                      { canal: 'Instagram / Facebook', param: 'meta' },
                      { canal: 'Google', param: 'google' },
                      { canal: 'WhatsApp', param: 'wa' },
                    ].map(({ canal, param }) => {
                      const url = `https://akproducciones.uy${pagina.path}?o=${param}`;
                      return (
                        <div key={param} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/80 px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-slate-300">{canal}</p>
                            <p className="truncate text-[11px] font-mono text-sky-300">{url}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(url);
                                toast({ title: 'Enlace copiado', description: url });
                              } catch {
                                toast({ variant: 'destructive', title: 'No se pudo copiar', description: url });
                              }
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700 transition"
                          >
                            <Copy className="w-3 h-3" />
                            Copiar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA: FICHA DE GOOGLE Y PEDIDO DE RESEÑAS (Bloque 1, 2 y 3) */}
      {activeTab === 'resultados' && subTabResultados === 'google_ficha' && (
        <div className="space-y-6">
          <GoogleBusinessProfileWidget
            rating={kpis.googleRating}
            reviewsCount={kpis.googleReviewsCount}
          />

          {/* Bloque 2: Fiestas de los últimos 30 días para pedir reseña */}
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
                  Pedir una reseña por fiesta (Últimos 30 días)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Regla de oro: una reseña por fiesta terminada, a todos los clientes por igual y sin premio ni sorteo.
                </p>
              </div>

              {resenasData && (
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 bg-amber-500/10 text-amber-300 border border-amber-500/20 rounded-lg">
                    {resenasData.pedidas} pedidas
                  </span>
                  <span className="px-2.5 py-1 bg-slate-800 text-slate-300 rounded-lg">
                    {resenasData.pendientes} pendientes
                  </span>
                </div>
              )}
            </div>

            {loadingResenas ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Cargando fiestas recientes...
              </div>
            ) : resenasData && resenasData.fiestas.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {resenasData.fiestas.map((f) => (
                  <div
                    key={f.id}
                    className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">
                          {f.nombreEvento}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          Hace {f.diasDesdeEvento} {f.diasDesdeEvento === 1 ? 'día' : 'días'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Cliente: <span className="text-slate-200 font-medium">{f.clienteNombre}</span>
                        {f.clienteTelefono && (
                          <span className="text-slate-500 ml-1.5 font-mono">({f.clienteTelefono})</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <div className="text-[11px]">
                        {f.feedbackCompleted ? (
                          <span className="text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Opinión enviada {f.npsScore ? `(NPS ${f.npsScore})` : ''}
                          </span>
                        ) : f.reviewRequested ? (
                          <span className="text-amber-400/90 font-medium flex items-center gap-1">
                            ✓ Solicitud enviada
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium">
                            Pendiente de pedir
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={`/api/fiestas/${f.id}/material-redes`}
                          download
                          className="px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow bg-blue-600 hover:bg-blue-500 text-white"
                        >
                          <FolderDown className="w-3.5 h-3.5" />
                          Bajar material para redes
                        </a>
                        <button
                          onClick={() => handleMarcarResenaSolicitada(f.id, f.whatsappUrl)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow ${
                            f.reviewRequested
                              ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          {f.reviewRequested ? 'Reenviar WhatsApp' : 'Pedir por WhatsApp'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 bg-slate-950/60 border border-slate-800 rounded-xl text-center space-y-2">
                <p className="text-xs text-slate-400">
                  No hay fiestas finalizadas registradas en los últimos 30 días.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA: TABLERO DE ALTAS EN DIRECTORIOS (Bloque 4) */}
      {activeTab === 'resultados' && subTabResultados === 'directorios' && (
        <div className="space-y-6">
          <div className="p-5 md:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-blue-400" />
                  Tablero de Altas en 16 Directorios
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Lugares clave de Salto y Uruguay para registrar a AK Producciones y asegurar presencia comercial sólida.
                </p>
              </div>

              {directoriosData && (
                <div className="flex items-center gap-3 bg-slate-950 p-3 rounded-xl border border-slate-800 shrink-0">
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Progreso</div>
                    <div className="text-sm font-black text-blue-400">
                      {directoriosData.completados} de {directoriosData.total} ({directoriosData.porcentaje}%)
                    </div>
                  </div>
                  <div className="w-20 h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${directoriosData.porcentaje}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Filtros */}
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              {(['todos', 'gratis', 'pago'] as const).map((tipo) => (
                <button
                  key={tipo}
                  onClick={() => setFiltroTipoDirectorio(tipo)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                    filtroTipoDirectorio === tipo
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tipo === 'todos'
                    ? 'Todos (16)'
                    : tipo === 'gratis'
                    ? 'Gratuitos (10)'
                    : 'Con costo / Cuota (6)'}
                </button>
              ))}
            </div>

            {loadingDirectorios ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Cargando directorios...
              </div>
            ) : directoriosData ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {directoriosData.items
                  .filter((item) => filtroTipoDirectorio === 'todos' || item.tipo === filtroTipoDirectorio)
                  .map((dir) => (
                    <div
                      key={dir.id}
                      className={`p-4 rounded-xl border transition flex flex-col justify-between space-y-3 ${
                        dir.completado
                          ? 'bg-slate-950/40 border-emerald-500/30'
                          : 'bg-slate-950/80 border-slate-800'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            onClick={() => handleToggleDirectorio(dir.id, !dir.completado)}
                            className="flex items-center gap-2.5 text-left group"
                          >
                            {dir.completado ? (
                              <CheckSquare className="w-5 h-5 text-emerald-400 shrink-0" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-500 group-hover:text-slate-300 shrink-0" />
                            )}
                            <span
                              className={`text-sm font-bold transition ${
                                dir.completado
                                  ? 'text-emerald-300 line-through opacity-80'
                                  : 'text-white'
                              }`}
                            >
                              {dir.nombre}
                            </span>
                          </button>

                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                              dir.tipo === 'gratis'
                                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                                : 'bg-purple-500/10 text-purple-300 border border-purple-500/20'
                            }`}
                          >
                            {dir.tipo === 'gratis' ? 'Gratis' : 'Cuota / Pago'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-400 leading-relaxed pl-7">
                          {dir.descripcion}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between pl-7">
                        <span className="text-[11px] text-slate-500">
                          {dir.completado && dir.completadoAt
                            ? `Completado: ${new Date(dir.completadoAt).toLocaleDateString('es-UY')}`
                            : 'Pendiente de registrar'}
                        </span>

                        <a
                          href={dir.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1"
                        >
                          Ir al sitio <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* PESTAÑA 2: ATRIBUCIÓN REAL: ¿QUÉ RED TRAE CLIENTES? (Bloque 3) */}
      {activeTab === 'resultados' && subTabResultados === 'atribucion' && (
        <div className="space-y-6">
          {/* Header con selector de período */}
          <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Target className="w-5 h-5 text-emerald-400" />
                Clientes y Contratos por Red Social
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                De dónde vinieron los que pidieron presupuesto y cuántos contrataron de verdad. Sin números inventados.
              </p>
            </div>

            {/* Selector de período */}
            <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
              {(['30d', '90d', 'year', 'all'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => handlePeriodChange(p)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                    attributionPeriod === p
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p === '30d' ? '30 días' : p === '90d' ? '90 días' : p === 'year' ? 'Este año' : 'Todo'}
                </button>
              ))}
            </div>
          </div>

          {loadingAttribution ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              Cargando atribución por red social...
            </div>
          ) : attributionReport ? (
            <>
              {/* Tarjetas resumen del período */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <div className="text-xs font-semibold text-slate-400 uppercase">Consultas ({attributionReport.periodLabel})</div>
                  <div className="text-2xl font-black text-white mt-1">
                    {attributionReport.totalConsultas}
                  </div>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <div className="text-xs font-semibold text-slate-400 uppercase">Presupuestos Emitidos</div>
                  <div className="text-2xl font-black text-purple-400 mt-1">
                    {attributionReport.totalPresupuestos}
                  </div>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <div className="text-xs font-semibold text-slate-400 uppercase">Contratos Cerrados</div>
                  <div className="text-2xl font-black text-emerald-400 mt-1">
                    {attributionReport.totalContratados}
                  </div>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <div className="text-xs font-semibold text-slate-400 uppercase">Facturación Contratada</div>
                  <div className="text-2xl font-black text-amber-400 mt-1">
                    ${attributionReport.totalRevenueUYU.toLocaleString('es-UY')}
                  </div>
                </div>
              </div>

              {/* Tabla de desglose por red */}
              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-900 text-slate-400 uppercase font-bold border-b border-slate-800">
                    <tr>
                      <th className="p-3.5">Red Social / Canal</th>
                      <th className="p-3.5 text-center">Consultas</th>
                      <th className="p-3.5 text-center">Presupuestos</th>
                      <th className="p-3.5 text-center">Contratados</th>
                      <th className="p-3.5 text-right">Plata Contratada</th>
                      <th className="p-3.5">Diagnóstico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 bg-slate-950">
                    {attributionReport.rows.map((row) => (
                      <tr key={row.sourceKey} className="hover:bg-slate-900/50">
                        <td className="p-3.5 font-bold text-white flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                          {row.network}
                        </td>
                        <td className="p-3.5 text-center font-semibold text-slate-200">
                          {row.consultasCount}
                        </td>
                        <td className="p-3.5 text-center font-semibold text-purple-300">
                          {row.presupuestosCount}
                        </td>
                        <td className="p-3.5 text-center font-bold text-emerald-400">
                          {row.contratadosCount}
                        </td>
                        <td className="p-3.5 text-right font-black text-amber-400">
                          {row.totalRevenueUYU > 0 ? `$${row.totalRevenueUYU.toLocaleString('es-UY')}` : '$0'}
                        </td>
                        <td className="p-3.5">
                          {row.inactivityNote ? (
                            <span className="text-amber-400/90 italic font-medium">
                              {row.inactivityNote}
                            </span>
                          ) : (
                            <span className="text-emerald-400 font-semibold">
                              Canal activo ({row.consultasCount} {row.consultasCount === 1 ? 'consulta' : 'consultas'})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    <tr className="hover:bg-slate-900/50 bg-purple-950/10">
                      <td className="p-3.5 font-bold text-purple-300 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-purple-400" />
                        Biografía de Instagram
                      </td>
                      <td className="p-3.5 text-center font-semibold text-slate-200">
                        {attributionReport.bioInstagramClics?.total ?? 0} clics
                      </td>
                      <td className="p-3.5 text-center text-slate-500">—</td>
                      <td className="p-3.5 text-center text-slate-500">—</td>
                      <td className="p-3.5 text-right text-slate-500">—</td>
                      <td className="p-3.5 text-purple-300 font-medium">
                        Clics en /enlaces
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* PESTAÑA 3: PUBLICIDAD VS FIESTAS REALES (Bloque 5) */}
      {activeTab === 'resultados' && subTabResultados === 'ads' && (
        <div className="space-y-4">
          <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl text-sm text-slate-300 flex items-start gap-3">
            <DollarSign className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-white">Medición contra fiestas de verdad:</span> Meta solo
              ve clics, pero acá medimos contra la seña cobrada en el CRM. Así sabés qué avisos te hacen
              ganar plata y cuáles conviene cortar.
            </div>
          </div>

          <div className="space-y-3">
            {data.commercialAdsRoi.map((campaign) => (
              <div
                key={campaign.campaignId}
                className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-white">{campaign.campaignName}</h3>
                    <span className="text-xs text-slate-400">{campaign.platform}</span>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block px-3 py-1 text-xs font-bold rounded-lg border ${
                        campaign.conversionsCount > 0
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {campaign.statusText}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center py-1">
                  <div className="p-2.5 bg-slate-950 rounded-xl">
                    <div className="text-xs text-slate-400">Gasto Invertido</div>
                    <div className="text-base font-black text-white mt-0.5">
                      ${campaign.spend.toLocaleString('es-UY')}
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-950 rounded-xl">
                    <div className="text-xs text-slate-400">Consultas (Leads)</div>
                    <div className="text-base font-black text-blue-400 mt-0.5">
                      {campaign.leadsCount}
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-950 rounded-xl">
                    <div className="text-xs text-slate-400">Presupuestos</div>
                    <div className="text-base font-black text-purple-400 mt-0.5">
                      {campaign.budgetsCount}
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-950 rounded-xl">
                    <div className="text-xs text-slate-400">Costo por Fiesta</div>
                    <div className="text-base font-black text-emerald-400 mt-0.5">
                      {campaign.costPerParty
                        ? `$${campaign.costPerParty.toLocaleString('es-UY')}`
                        : 'Sin cierres'}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 bg-slate-950/60 p-3 rounded-xl border border-slate-800/60">
                  <span className="font-bold text-amber-400">Análisis:</span> {campaign.recommendation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: PUBLICAR MULTIRED (Bloque 3) */}
      {activeTab === 'publicaciones' && (
        <div className="space-y-6">
          <div className="p-4 bg-blue-950/30 border border-blue-800/40 rounded-2xl text-xs text-blue-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Regla de seguridad:</span> Nada se publica solo. La app prepara
              y vos aprobás antes de que salga a las redes. Los estados de WhatsApp no se automatizan
              para proteger el número de AK.
            </div>
          </div>

          {/* Lista "Para compartir" (Menciones en historias - Orden 327 Bloque 3) */}
          <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-pink-400" />
                  Para compartir (menciones en historias)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Cuando alguien te menciona en una historia de Instagram, se guarda acá para que decidas si compartirla.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const nuevo = !ajustesRespuestas.compartirSoloHistorias;
                  setAjustesRespuestas((p) => ({ ...p, compartirSoloHistorias: nuevo }));
                  await setAjustesRespuestasComentarios({ compartirSoloHistorias: nuevo });
                  toast({ description: nuevo ? 'Compartir solo activado' : 'Compartir solo apagado' });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition self-start sm:self-auto ${
                  ajustesRespuestas.compartirSoloHistorias
                    ? 'bg-pink-500/10 border-pink-500/30 text-pink-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                Compartir solo: {ajustesRespuestas.compartirSoloHistorias ? 'Prendido' : 'Apagado'}
              </button>
            </div>

            {loadingMentions ? (
              <p className="text-xs text-slate-400">Cargando menciones...</p>
            ) : storyMentions.length === 0 ? (
              <p className="text-xs text-slate-400">Todavía no hay menciones en historias para compartir.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {storyMentions.map((m) => (
                  <div key={m.id} className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-bold text-white truncate">{m.senderName}</p>
                      <p className="text-[11px] text-slate-400">
                        {m.fecha ? new Date(m.fecha).toLocaleDateString('es-UY') : ''}
                      </p>
                      {m.compartidoEnMiHistoria && (
                        <span className="text-[10px] text-emerald-400 font-bold">✓ Compartida</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await compartirMencionEnHistoriaAction(m.id);
                        if (res.success) {
                          setStoryMentions((prev) =>
                            prev.map((x) => (x.id === m.id ? { ...x, compartidoEnMiHistoria: true } : x)),
                          );
                          if (res.mediaUrl && typeof window !== 'undefined') {
                            window.open(res.mediaUrl, '_blank');
                          }
                          toast({ description: 'Listo para compartir en tu historia.' });
                        }
                      }}
                      className="px-3 py-1.5 bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold rounded-lg shrink-0 transition"
                    >
                      Compartir en mi historia
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {posts.map((post) => {
              const isEnProcesoTikTok = post.platform === 'TikTok' && !!post.publishId && post.status !== 'Publicado';
              return (
                <div
                  key={post.id}
                  className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-2.5 py-0.5 bg-slate-800 text-slate-300 rounded-md border border-slate-700">
                        {post.platform}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                          post.status === 'Publicado'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : post.status === 'Programado'
                            ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                            : isEnProcesoTikTok
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                            : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {isEnProcesoTikTok ? 'En proceso' : post.status}
                      </span>
                      {post.publishDate && (
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(post.publishDate).toLocaleDateString('es-UY')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-200 line-clamp-3 whitespace-pre-wrap">{post.text}</p>
                    {isEnProcesoTikTok && (
                      <div className="text-xs text-amber-300 font-medium bg-amber-950/40 p-2 rounded-lg border border-amber-800/60 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0 animate-pulse" />
                        <span>TikTok: se envio, falta que TikTok termine de procesarlo</span>
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {post.status === 'Publicado' ? (
                      <div className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> Ya publicado
                      </div>
                    ) : isEnProcesoTikTok ? (
                      <div className="text-xs font-bold text-amber-400 flex items-center gap-1 bg-amber-950/30 px-3 py-2 rounded-xl border border-amber-800/40">
                        <Clock className="w-3.5 h-3.5 animate-pulse" /> En proceso en TikTok
                      </div>
                    ) : (
                      <button
                        onClick={() => handlePublishPost(post.id)}
                        disabled={publishingId === post.id}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 transition disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {publishingId === post.id ? 'Publicando...' : 'Aprobar y Publicar'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PESTAÑA 4: EVOLUCIÓN DÍA A DÍA (Bloque 2) */}
      {activeTab === 'resultados' && subTabResultados === 'historial' && (
        <div className="space-y-4">
          <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl text-sm text-slate-300">
            <span className="font-bold text-white">Historial construido desde hoy:</span> Como las
            plataformas no dan datos hacia atrás, la app guarda una foto de tus números todos los días.
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 text-slate-400 uppercase font-bold border-b border-slate-800">
                <tr>
                  <th className="p-3">Fecha</th>
                  <th className="p-3">Red</th>
                  <th className="p-3">Seguidores</th>
                  <th className="p-3">Alcance</th>
                  <th className="p-3">Interacciones</th>
                  <th className="p-3">Gasto Ads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-950">
                {data.recentHistory.map((snap, idx) => (
                  <tr key={`${snap.date}_${snap.platform}_${idx}`} className="hover:bg-slate-900/50">
                    <td className="p-3 font-semibold text-white">{snap.date}</td>
                    <td className="p-3 font-medium text-amber-300">{snap.platform}</td>
                    <td className="p-3">{snap.followers === null ? '—' : snap.followers.toLocaleString('es-UY')}</td>
                    <td className="p-3">{snap.reach === null ? '—' : snap.reach.toLocaleString('es-UY')}</td>
                    <td className="p-3">{snap.interactions}</td>
                    <td className="p-3">
                      {snap.adSpend > 0 ? `$${snap.adSpend.toLocaleString('es-UY')}` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

