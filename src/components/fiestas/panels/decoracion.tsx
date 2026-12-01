'use client';
import __akDynamic from 'next/dynamic';
import { Suspense as __AkSuspense } from 'react';
import { TabHostShell as __AkTabHostShell } from '@/components/ui/tab-host-shell';
const __AkPanel1 = __akDynamic(() => import('@/components/panels/pdf--decoracion'));

import { suggestPalette } from '@/app/actions/salon-ia.actions';

import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react';
import Link from 'next/link';
import NextImage from 'next/image';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Palette, Save, Loader2, Image as ImageIconLucide, Trash2, PlusCircle, Wand2, StickyNote, FileText, RefreshCw, Heart, Paintbrush, CheckSquare, DollarSign, MapPin, Star, Package, RefreshCcw, Layers, LayoutDashboard, ChevronsUp, ChevronsDown, Grid, ChevronRight, Download, Maximize2, Minimize2, ChevronUp, ChevronDown, Sparkles } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getFiestaById, updateDecoracionFiestaActual } from '@/app/actions/fiesta-actual';
import type { DecoracionData, ColorPalette, DecoItem, DecoChecklistItem, ZonaDiseno, ElementoDecorativo } from '@/types/fiesta';
import { defaultDecoracion, defaultZonasContratadas } from '@/lib/fiesta-defaults';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useSearchParams } from 'next/navigation';
import { UploadButton } from '@/components/invitacion/edit/UploadButton';
import { obtenerIntento, terminarIntento } from '@/lib/intento-de-guardado';
import { mutarDecoracion, addMoodboardItem, deleteMoodboardItem, syncDecoGastosToModule, generarVisualizacionSalonAi } from '@/app/actions/fiesta/decoracion.actions';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import DecoCanvas from '@/components/decoracion/DecoCanvas';
import type { DecoItem3D } from '@/components/salon-3d/elements/DecoItem3D';
import dynamic from 'next/dynamic';
import type { SalonSceneRef } from '@/components/salon-3d/SalonScene';
import { SalonSceneAislada } from '@/components/salon-3d/SalonSceneAislada';

const SalonScene = dynamic(
  () => import('@/components/salon-3d/SalonScene'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 text-amber-400">
        <span className="font-medium">Cargando salón 3D...</span>
      </div>
    ),
  }
);
import DecoElementLibrary from '@/components/decoracion/DecoElementLibrary';
import DecoMuestrario from '@/components/decoracion/DecoMuestrario';
import DecoZonaPanel from '@/components/decoracion/DecoZonaPanel';
import DecoColorPicker from '@/components/decoracion/DecoColorPicker';
import DecoPropertiesPanel from '@/components/decoracion/DecoPropertiesPanel';
import DecoTemplateGallery from '@/components/decoracion/DecoTemplateGallery';
import VistaDecorativaEditor from '@/components/decoracion/VistaDecorativaEditor';
import type { LibraryElement } from '@/components/decoracion/DecoElementLibrary';
import { getGuestAdultsCount, getGuestKidsCount } from '@/lib/fiesta/guest-counts';
import { ubicarMuebleEnLaEscena } from '@/lib/decoracion/plano-a-escena-3d';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';


const ALL_DECORATION_ITEM_CATEGORIES = [
  'Detalle Entrada', 'Centro de Mesa', 'Detalle Zona Regalos', 'Detalle Cuadro Firmas', 'Mobiliario', 'Flores y Plantas', 'Iluminación', 'Textiles', 'Vajilla y Cristalería', 'Señalética', 'Globos', 'Otro'
];

// --- CREATOR PARTY CONSTANTS ---

const ESTILOS_DECORACION = [
  { id: 'elegante', label: 'Elegante Clásico', emoji: '✨', colors: { primary: '#c9a96e', secondary: '#f5f0e8', accent: '#2c2c2c' }, description: 'Sofisticado y atemporal con dorados y blancos' },
  { id: 'rustico', label: 'Rústico / Boho', emoji: '🌿', colors: { primary: '#8b6a3e', secondary: '#d4c5a9', accent: '#5c7a4e' }, description: 'Natural, madera, flores silvestres y tonos tierra' },
  { id: 'moderno', label: 'Moderno Minimalista', emoji: '🖤', colors: { primary: '#1a1a2e', secondary: '#e8e8e8', accent: '#4a90d9' }, description: 'Líneas limpias, colores neutros, espacios despejados' },
  { id: 'infantil', label: 'Infantil Colorido', emoji: '🎠', colors: { primary: '#ff6b9d', secondary: '#ffd93d', accent: '#6bcb77' }, description: 'Alegre, colorido, con personajes y juegos' },
  { id: 'tropical', label: 'Tropical', emoji: '🌺', colors: { primary: '#ff6b35', secondary: '#ffd700', accent: '#2ecc71' }, description: 'Vibrante, palmas, flores tropicales y colores vivos' },
  { id: 'romantico', label: 'Romántico', emoji: '🌹', colors: { primary: '#e91e8c', secondary: '#fce4ec', accent: '#9c27b0' }, description: 'Rosas, velas, tonos rosados y detalles delicados' },
  { id: 'industrial', label: 'Industrial', emoji: '🏭', colors: { primary: '#607d8b', secondary: '#455a64', accent: '#ff9800' }, description: 'Acero, ladrillo expuesto, madera oscura y luces colgantes' },
];

const CATALOGO_ITEMS: { categoria: string; emoji: string; items: string[] }[] = [
  { categoria: 'Paneles y Fondos', emoji: '⭕', items: ['Panel circular de tela', 'Arco romano escénico', 'Pared de follaje verde', 'Shimmer wall lentejuelas', 'Panel listonado madera', 'Arco floral doble'] },
  { categoria: 'Cilindros y Pedestales', emoji: '🛢️', items: ['Trío de cilindros torta', 'Cilindro acanalado', 'Cilindro espejado dorado', 'Mesa Candy Bar dulce', 'Pedestal porta torta acrílico'] },
  { categoria: 'Cartelería Neón', emoji: '💡', items: ['Cartel neón Mis 15s', 'Cartel neón Boda / Love', 'Guirnalda luces Edison', 'Letras iluminadas LED', 'Hexágono geométrico dorado'] },
  { categoria: 'Mobiliario VIP', emoji: '👑', items: ['Sillón Throne 15s', 'Sillón novios vintage', 'Juego de livings lounge', 'Puf de pana / velvet'] },
  { categoria: 'Centros de Mesa', emoji: '🌸', items: ['Flores naturales', 'Flores artificiales', 'Velas flotantes', 'Jarrones con ramas', 'Terrarios', 'Fanales con flores', 'Candelabros', 'Arreglo tropical'] },
  { categoria: 'Globos', emoji: '🎈', items: ['Arco de globos orgánico', 'Columna de globos', 'Bouquet de globos cromo', 'Globos con confetti', 'Globos metálicos', 'Globos personalizados', 'Guirnalda de globos'] },
  { categoria: 'Guirnaldas', emoji: '✨', items: ['Fairy lights', 'Banderines de tela', 'Banderines de papel', 'Flores colgantes', 'Guirnalda de hojas', 'Luces LED', 'Tul colgante'] },
  { categoria: 'Fundas y Lazos', emoji: '🪑', items: ['Fundas de silla blancas', 'Fundas de silla de color', 'Lazos de organza', 'Lazos de raso', 'Fajas para silla', 'Telas para mesas'] },
  { categoria: 'Iluminación', emoji: '🕯️', items: ['Velas LED de mesa', 'Spots de color', 'Gobos personalizados', 'Luces de uplighting', 'Iluminación de piso', 'Disco ball', 'Lámpara araña'] },
  { categoria: 'Flores y Plantas', emoji: '🌿', items: ['Arreglo de entrada', 'Centro altar', 'Corona floral', 'Guirnalda de flores', 'Planta decorativa', 'Ramo para mesa principal', 'Pétalos en piso'] },
  { categoria: 'Mantelería', emoji: '🎀', items: ['Manteles blancos', 'Manteles de color', 'Caminos de mesa', 'Servilletas de tela', 'Cubrecaminos', 'Telas de organza', 'Hule de mesa'] },
  { categoria: 'Candy Bar', emoji: '🍬', items: ['Mesa de dulces', 'Torta principal', 'Cupcakes', 'Mesa de macarons', 'Souvenirs', 'Piruletas personalizadas', 'Alfajores', 'Chocolates'] },
  { categoria: 'Photobooth', emoji: '📸', items: ['Backdrop impreso', 'Marco de fotos', 'Props temáticos', 'Letras LED', 'Arco floral photobooth', 'Pizarra de nombres', 'Polaroid props'] },
  { categoria: 'Entrada / Recepción', emoji: '🚪', items: ['Cartel de bienvenida', 'Mesa de regalos', 'Libro de firmas', 'Seating chart', 'Señalética de mesas', 'Paragüero de sobres', 'Ambientación de acceso'] },
];

const ZONAS_DEFAULT_IDS = [
  { id: 'zona_entrada', nombre: 'Entrada' },
  { id: 'zona_mesas', nombre: 'Mesas' },
  { id: 'zona_principal', nombre: 'Mesa Principal' },
  { id: 'zona_pista', nombre: 'Pista de Baile' },
  { id: 'zona_candy', nombre: 'Candy Bar' },
  { id: 'zona_photobooth', nombre: 'Photobooth' },
];

const DEFAULT_ZONA_DISENO: ZonaDiseno = {
  id: 'zona_principal',
  nombre: 'Zona Principal',
  vistaDecorativa: { elementos: [] },
};

const MOBILE_LIBRARY_SHEET_HEIGHT = '85vh';

// ─── Helper functions ─────────────────────────────────────────────────────────

/** Returns the internal cost of a DecoItem, preferring costoUnitario over the legacy precioUnitario */
function getItemCosto(item: DecoItem): number {
  return item.costoUnitario ?? item.precioUnitario ?? 0;
}

/** Returns the display name for a zone ID, looking up in both design zones and default IDs */
function getZonaDisplayName(zonaId: string | undefined, zonasDiseno: ZonaDiseno[]): string {
  if (!zonaId) return '—';
  return (
    zonasDiseno.find(z => z.id === zonaId)?.nombre ||
    ZONAS_DEFAULT_IDS.find(z => z.id === zonaId)?.nombre ||
    zonaId
  );
}

const predefinedPalettes: { name: string; colors: ColorPalette }[] = [
  { name: 'Sueño Lavanda', colors: { primary: '#D9B8FF', secondary: '#E6BFB2', accent: '#DCDCDC' } },
  { name: 'Atardecer Cálido', colors: { primary: '#FCD3DE', secondary: '#F0E6CC', accent: '#F1C40F' } },
  { name: 'Oasis Sereno', colors: { primary: '#A2D2B0', secondary: '#DCDCDC', accent: '#F0E6CC' } },
];



function DecoracionYDisenoEventoContent() {
  void VistaDecorativaEditor;
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const fiestaId = searchParams.get('fiestaId');

  const [plantillasAbiertas, setPlantillasAbiertas] = useState(false);
  const [decoracionData, setDecoracionData] = useState<DecoracionData>(defaultDecoracion);
  const [isSugerirPaletaLoading, setIsSugerirPaletaLoading] = useState(false);

  const handleSugerirPaletaIA = async () => {
    setIsSugerirPaletaLoading(true);
    try {
      const res = await suggestPalette({
        eventType: decoracionData.tema || 'Fiesta',
        style: decoracionData.tema || "Elegante",
        baseColor: decoracionData.paletaColores?.primary,
      });
      if (res && res.colors && res.colors.length >= 3) {
        const newColors = {
          primary: res.colors[0].hex,
          secondary: res.colors[1].hex,
          accent: res.colors[2].hex,
        };
        handleSelectPalette(newColors);
        toast({
          title: `Paleta sugerida: ${res.paletteName}`,
          description: res.rationale,
        });
      }
    } catch (e: any) {
      toast({ title: "Error al sugerir paleta", description: e.message, variant: "destructive" });
    } finally {
      setIsSugerirPaletaLoading(false);
    }
  };
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conteoInvitados, setConteoInvitados] = useState<{ adultos: number; ninos: number; total: number }>({ adultos: 0, ninos: 0, total: 0 });
  const [elementosEnUso, setElementosEnUso] = useState<string[]>([]);
  const verificarElementoEnUso = useCallback((nombreElemento: string) => {
    return elementosEnUso.some(e => e.toLowerCase() === nombreElemento.toLowerCase());
  }, [elementosEnUso]);

  // Zone management
  const [zonasDiseno, setZonasDiseno] = useState<ZonaDiseno[]>([DEFAULT_ZONA_DISENO]);
  const [selectedZonaId, setSelectedZonaId] = useState<string>('zona_principal');
  const [isNuevaZonaOpen, setIsNuevaZonaOpen] = useState(false);
  const [nuevaZonaNombre, setNuevaZonaNombre] = useState('');
  // Deco item modal
  const [isDecoItemModalOpen, setIsDecoItemModalOpen] = useState(false);
  const [newDecoItemName, setNewDecoItemName] = useState('');
  const [newDecoItemCat, setNewDecoItemCat] = useState('');
  const [newDecoItemQty, setNewDecoItemQty] = useState(1);
  const [newDecoItemCosto, setNewDecoItemCosto] = useState<number | undefined>(undefined);
  const [newDecoItemZona, setNewDecoItemZona] = useState('');
  const [newDecoItemImageUrl, setNewDecoItemImageUrl] = useState<string | undefined>(undefined);

  // ── New canvas state ──────────────────────────────────────────────────────
  const [canvasElementos, setCanvasElementos] = useState<ElementoDecorativo[]>([]);
  const [selectedCanvasId, setSelectedCanvasId] = useState<string | null>(null);
  const [canvasHiddenZones, setCanvasHiddenZones] = useState<string[]>([]);
  const [showGrid, setShowGrid] = useState(false);
  const [canvasFondoColor, setCanvasFondoColor] = useState('#F8F9FA');
  const [canvasFondoImagenUrl, setCanvasFondoImagenUrl] = useState('');
  const [canvasHasChanges, setCanvasHasChanges] = useState(false);
  const canvasChangeVersionRef = useRef(0);
  useEffect(() => {
    canvasChangeVersionRef.current += 1;
  }, [canvasElementos, canvasFondoColor, canvasFondoImagenUrl]);
  const [isSavingCanvas, setIsSavingCanvas] = useState(false);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [autoSaveError, setAutoSaveError] = useState<string | null>(null);
  const [plantillaNombre, setPlantillaNombre] = useState('');
  const [isPlantillaModalOpen, setIsPlantillaModalOpen] = useState(false);
  const [isLoadPlantillaModalOpen, setIsLoadPlantillaModalOpen] = useState(false);
  const [isMuestrarioOpen, setIsMuestrarioOpen] = useState(false);
  const [isMobileLibraryOpen, setIsMobileLibraryOpen] = useState(false);
  const [isMobilePropertiesOpen, setIsMobilePropertiesOpen] = useState(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSaveRetriesRef = useRef(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [is3DMode, setIs3DMode] = useState(false);
  const salonSceneRef = useRef<SalonSceneRef | null>(null);

  // IA Salón Visualización
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [selectedAiImage, setSelectedAiImage] = useState<string | null>(null);

  const handleGenerarAi = useCallback(async () => {
    if (!fiestaId) {
      toast({ title: 'Atención', description: 'Guardá la fiesta antes de generar imágenes.', variant: 'destructive' });
      return;
    }

    const fotosExistentes = decoracionData.fotosGeneradasAi || [];
    if (fotosExistentes.length >= 3) {
      toast({
        title: 'Tope alcanzado',
        description: 'Se alcanzó el tope de 3 imágenes generadas con IA para esta fiesta.',
        variant: 'destructive',
      });
      return;
    }

    setIsGeneratingAi(true);
    try {
      const captura = salonSceneRef.current?.captureScreenshot() || undefined;
      const res = await generarVisualizacionSalonAi(fiestaId, decoracionData.salonPlanBackgroundImageUrl || undefined, captura);
      if (res.success && res.imageUrl) {
        setDecoracionData(prev => ({
          ...prev,
          fotosGeneradasAi: [...(prev.fotosGeneradasAi || []), res.imageUrl!],
        }));
        toast({
          title: '¡Salón decorado!',
          description: 'La imagen con IA se generó y guardó correctamente.',
        });
      } else {
        toast({
          title: 'No se pudo generar',
          description: res.error || 'Error al generar la imagen con IA.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err?.message || 'Error al comunicarse con el generador de imágenes.',
        variant: 'destructive',
      });
    } finally {
      setIsGeneratingAi(false);
    }
  }, [fiestaId, decoracionData.fotosGeneradasAi, decoracionData.salonPlanBackgroundImageUrl, toast]);

  // Escape key exits fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsFullscreen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);


  const loadDecoracionData = useCallback(async (showLoading = true) => {
    if (!fiestaId) {
      setError("No se especificó ID de fiesta");
      setIsLoading(false);
      return;
    }
    if (showLoading) setIsLoading(true);
    setError(null);
    try {
      const fiestaData = await getFiestaById(fiestaId);
      if (!fiestaData) throw new Error("Fiesta no encontrada");

      const loadedDecoracion = fiestaData.decoracion || defaultDecoracion;
      const normalizedItemsDecoracion = (loadedDecoracion.itemsDecoracion || []).map(item => (
        item.costoUnitario === undefined && item.precioUnitario !== undefined
          ? { ...item, costoUnitario: item.precioUnitario }
          : item
      ));

      const mergedZonas = (defaultZonasContratadas || []).map(defaultZona => {
        const savedZona = loadedDecoracion.zonasContratadas?.find(sz => sz.id === defaultZona.id);
        return savedZona ? { ...defaultZona, ...savedZona } : { ...defaultZona };
      });

      setDecoracionData({
        ...defaultDecoracion,
        ...loadedDecoracion,
        items: loadedDecoracion.items || [],
        itemsDecoracion: normalizedItemsDecoracion,
        moodboardItems: loadedDecoracion.moodboardItems || [],
        zonasContratadas: mergedZonas,
        salonElements: loadedDecoracion.salonElements || [],
        fotosGeneradasAi: loadedDecoracion.fotosGeneradasAi || [],
        generalNotesDecoracion: loadedDecoracion.generalNotesDecoracion || '',
        notaDecoracionParaElCliente: loadedDecoracion.notaDecoracionParaElCliente || '',
        paletaColores: {
          ...defaultDecoracion.paletaColores,
          ...(loadedDecoracion.paletaColores || {})
        } as ColorPalette,
      });

      // Conteo automático de invitados para dimensionar elementos decorativos
      const listaInvitados = (fiestaData.invitados || []) as any[];
      const adultos = listaInvitados.reduce((acc: number, g) => acc + getGuestAdultsCount(g), 0);
      const ninos = listaInvitados.reduce((acc: number, g) => acc + getGuestKidsCount(g), 0);
      setConteoInvitados({ adultos, ninos, total: adultos + ninos });

      // Load design zones (preserve local unsaved edits if canvasHasChanges)
      if (loadedDecoracion.zonasDiseno && loadedDecoracion.zonasDiseno.length > 0) {
        setZonasDiseno(prev => {
          if (canvasHasChanges) return prev;
          return loadedDecoracion.zonasDiseno as ZonaDiseno[];
        });
        if (!canvasHasChanges) {
          setSelectedZonaId(loadedDecoracion.zonasDiseno[0].id?.trim() || 'zona_principal');
        }
      } else if (!canvasHasChanges) {
        const defaultZonas: ZonaDiseno[] = [{
          id: 'zona_principal',
          nombre: 'Zona Principal',
          vistaDecorativa: loadedDecoracion.vistaDecorativa ?? { elementos: [] },
        }];
        setZonasDiseno(defaultZonas);
        setSelectedZonaId('zona_principal');
      }

      // Load global canvas elements (preserve local unsaved edits if canvasHasChanges)
      const vistaDecorativa = fiestaData.decoracion?.vistaDecorativa ?? loadedDecoracion.vistaDecorativa;
      if (vistaDecorativa?.elementos && !canvasHasChanges) {
        setCanvasElementos(vistaDecorativa.elementos);
      } else if (!canvasHasChanges && !vistaDecorativa?.elementos) {
        setCanvasElementos([]);
      }
      if (vistaDecorativa?.fondoColor) {
        setCanvasFondoColor(vistaDecorativa.fondoColor);
      } else {
        setCanvasFondoColor('#F8F9FA');
      }
      setCanvasFondoImagenUrl(vistaDecorativa?.fondoImagenUrl ?? '');
      setSelectedCanvasId(null);

    } catch (err: any) {
      console.error("Error loading decoration data:", err);
      setError("No se pudo cargar la configuración de decoración.");
      toast({ title: "Error al Cargar", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [toast, fiestaId]);

  useEffect(() => {
    loadDecoracionData();
  }, [loadDecoracionData]);

  const handleInputChange = <K extends keyof DecoracionData>(field: K, value: DecoracionData[K]) => {
    setDecoracionData(prev => ({ ...prev, [field]: value } as DecoracionData));
  };

  const handleColorChange = (colorType: keyof ColorPalette, value: string) => {
    setDecoracionData(prev => ({
      ...prev,
      paletaColores: {
        ...(prev.paletaColores || defaultDecoracion.paletaColores),
        [colorType]: value,
      } as ColorPalette,
    } as DecoracionData));
  };

  const handleSelectPalette = (palette: ColorPalette) => {
    setDecoracionData(prev => ({ ...prev, paletaColores: palette }));
  };

  const handleSelectEstilo = (estiloId: string) => {
    const estilo = ESTILOS_DECORACION.find(e => e.id === estiloId);
    if (!estilo) return;
    setDecoracionData(prev => ({
      ...prev,
      estiloDecoracion: estiloId as DecoracionData['estiloDecoracion'],
      paletaColores: estilo.colors,
      colorPalette: estilo.colors,
      tema: prev.tema || estilo.label,
    }));
  };

  const handleUpdateDecoItemEstado = (itemId: string, estado: DecoItem['estado']) => {
    setDecoracionData(prev => ({
      ...prev,
      itemsDecoracion: (prev.itemsDecoracion || []).map(it => it.id === itemId ? { ...it, estado } : it),
    }));
  };

  const handleUpdateDecoItem = (itemId: string, patch: Partial<DecoItem>) => {
    setDecoracionData(prev => ({
      ...prev,
      itemsDecoracion: (prev.itemsDecoracion || []).map(it => it.id === itemId ? { ...it, ...patch } : it),
    }));
  };

  const handleDeleteDecoItem = (itemId: string) => {
    setDecoracionData(prev => ({
      ...prev,
      itemsDecoracion: (prev.itemsDecoracion || []).filter(it => it.id !== itemId),
    }));
  };

  const handleToggleChecklist = (itemId: string) => {
    setDecoracionData(prev => ({
      ...prev,
      checklistDecoracion: (prev.checklistDecoracion || []).map(ci =>
        ci.id === itemId ? { ...ci, completado: !ci.completado } : ci
      ),
    }));
  };

  const handleAddChecklistItem = (item: string, zona: string) => {
    const newCi: DecoChecklistItem = { id: `ci_${Date.now()}`, item, zona, completado: false };
    setDecoracionData(prev => ({
      ...prev,
      checklistDecoracion: [...(prev.checklistDecoracion || []), newCi],
    }));
  };

  const handleDeleteChecklistItem = (itemId: string) => {
    setDecoracionData(prev => ({
      ...prev,
      checklistDecoracion: (prev.checklistDecoracion || []).filter(ci => ci.id !== itemId),
    }));
  };

  const handleAddMoodboardPhoto = async (url: string) => {
    if (!fiestaId) return;
    // Pregunta 58: reintento de una respuesta perdida = la misma foto, no dos.
    const alcance = `moodboard:${fiestaId}`;
    const idIntento = await obtenerIntento(alcance, { url });
    const res = await addMoodboardItem(fiestaId, url, undefined, { idIntento });
    if (res.success) { terminarIntento(alcance); loadDecoracionData(false); }
    else toast({ title: "Error al añadir foto", description: res.error || "No se pudo agregar la foto de inspiración. Reintentá nuevamente.", variant: "destructive" });
  };

  const handleDeleteMoodboardPhoto = async (itemId: string) => {
    if (!fiestaId) return;
    const res = await deleteMoodboardItem(fiestaId, itemId);
    if (res.success) {
      loadDecoracionData(false);
    } else {
      toast({
        title: "Error al eliminar foto",
        description: res.error || "No se pudo eliminar la foto de inspiración. Reintentá nuevamente.",
        variant: "destructive"
      });
    }
  };

  const saveDecoracion = useCallback(async (data: DecoracionData) => {
    if (!fiestaId) return;
    setIsSaving(true);
    try {
      const result = await mutarDecoracion(fiestaId, data);
      if (result.success && result.updatedData) {
        loadDecoracionData(false);
      } else {
        throw new Error(result.error || "Error desconocido al guardar.");
      }
    } catch (err: any) {
      toast({ title: "Error al Guardar", description: err.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }, [fiestaId, toast, loadDecoracionData]);

  const handleSaveClick = useCallback(async () => {
    await saveDecoracion({ ...decoracionData, zonasDiseno });
  }, [decoracionData, zonasDiseno, saveDecoracion]);

  const handleCreateZona = () => {
    if (!nuevaZonaNombre.trim()) return;
    const newZona: ZonaDiseno = {
      id: `zona_${Date.now()}`,
      nombre: nuevaZonaNombre.trim(),
      vistaDecorativa: { elementos: [] },
    };
    const updatedZonas = [...zonasDiseno, newZona];
    setZonasDiseno(updatedZonas);
    setSelectedZonaId(newZona.id);
    setNuevaZonaNombre('');
    setIsNuevaZonaOpen(false);
  };

  const handleDeleteZona = (zonaId: string) => {
    if (zonasDiseno.length <= 1) {
      toast({ title: "No se puede eliminar", description: "Debe haber al menos una zona.", variant: "destructive" });
      return;
    }
    const updatedZonas = zonasDiseno.filter(z => z.id !== zonaId);
    setZonasDiseno(updatedZonas);
    if (selectedZonaId === zonaId) setSelectedZonaId(updatedZonas[0].id?.trim() || 'zona_principal');
  };

  const openDecoItemModal = (categoria: string, nombre: string, zona?: string) => {
    setNewDecoItemName(nombre);
    setNewDecoItemCat(categoria);
    setNewDecoItemQty(1);
    setNewDecoItemCosto(undefined);
    setNewDecoItemImageUrl(undefined);
    const preferredZona = zona?.trim() || selectedZonaId?.trim() || validZonasForSelect[0]?.id || '';
    setNewDecoItemZona(preferredZona);
    setIsDecoItemModalOpen(true);
  };

  const handleSaveDecoItemFromModal = () => {
    if (!newDecoItemName.trim()) return;
    const newItem: DecoItem = {
      id: `di_${Date.now()}`,
      nombre: newDecoItemName,
      categoria: newDecoItemCat,
      cantidad: newDecoItemQty,
      costoUnitario: newDecoItemCosto,
      zona: newDecoItemZona,
      estado: 'pendiente',
      imageUrl: newDecoItemImageUrl,
    };
    setDecoracionData(prev => ({
      ...prev,
      itemsDecoracion: [...(prev.itemsDecoracion || []), newItem],
    }));
    setIsDecoItemModalOpen(false);
  };

  const handleSyncGastos = async () => {
    if (!fiestaId) return;
    setIsSaving(true);
    try {
      const result = await syncDecoGastosToModule(fiestaId, decoracionData.itemsDecoracion || []);
      if (result.success) {
        toast({ title: "Gastos sincronizados ✓", description: "Los gastos de decoración se actualizaron en el módulo de costos del evento." });
      } else throw new Error(result.error);
    } catch (err: any) {
      toast({ title: "Error al sincronizar", description: err.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const calcGastosTotal = () =>
    (decoracionData.itemsDecoracion || []).reduce((sum, it) => {
      return sum + (getItemCosto(it) * it.cantidad);
    }, 0);

  const currentZona = zonasDiseno.find(z => z.id === selectedZonaId) ?? zonasDiseno[0];
  const allZonasForSelect = [
    ...zonasDiseno,
    ...ZONAS_DEFAULT_IDS.filter(z => !zonasDiseno.find(zd => zd.id === z.id)),
  ];
  const validZonasForSelect = allZonasForSelect.filter(z => z.id && z.id.trim() !== '');

  const selectedCanvasEl = canvasElementos.find(el => el.id === selectedCanvasId) ?? null;
  const selectedCanvasColores = selectedCanvasEl?.colores || [];
  const SVG_COLOR_COUNTS: Record<string, number> = {
    globo: 1,
    lazo: 1,
    candelabro: 1,
    mesaTorta: 1,
    tela: 1,
    corazon: 1,
    estrella: 1,
    corona: 1,
    flor: 2,
    centroMesa: 2,
    mariposa: 2,
    arco: 3,
    globosMacizos: 3,
  };
  const isSelectedCanvasImage = Boolean(selectedCanvasEl && (selectedCanvasEl.isCustom || selectedCanvasEl.imageDataUri));
  const selectedCanvasColoresLength = selectedCanvasEl && !isSelectedCanvasImage
    ? (SVG_COLOR_COUNTS[selectedCanvasEl.tipo] ?? Math.max(1, selectedCanvasColores.length))
    : Math.max(1, selectedCanvasColores.length);
  const getSelectedCanvasColor = (idx: number) => (selectedCanvasEl?.colores || [])[idx] ?? '#888888';
  const paletaColoresArray = useMemo(
    () => (
      decoracionData.paletaColores
        ? [decoracionData.paletaColores.primary, decoracionData.paletaColores.secondary, decoracionData.paletaColores.accent]
        : []
    ),
    [decoracionData.paletaColores]
  );

  const handleCanvasElementsChange = useCallback((els: ElementoDecorativo[]) => {
    setCanvasElementos(els);
    setCanvasHasChanges(true);
  }, []);

  const handleCanvasUpdateElemento = useCallback((id: string, patch: Partial<ElementoDecorativo>) => {
    setCanvasElementos(prev => prev.map(el => el.id === id ? { ...el, ...patch } : el));
    setCanvasHasChanges(true);
  }, []);

  const handleCanvasDeleteElemento = useCallback((id: string) => {
    setCanvasElementos(prev => prev.filter(el => el.id !== id));
    setSelectedCanvasId(prev => (prev === id ? null : prev));
    setCanvasHasChanges(true);
  }, []);

  const handleAddLibraryElement = useCallback((libEl: LibraryElement) => {
    const FALLBACK_COLORS = ['#FF6B6B', '#4D96FF', '#FFDD57', '#6BCB77'];
    const maxColores = libEl.maxColores || 1;
    const coloresBase = paletaColoresArray.length > 0 ? paletaColoresArray : FALLBACK_COLORS;
    const colores = Array.from({ length: maxColores }, (_, i) =>
      coloresBase[i] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length]
    );
    const newEl: ElementoDecorativo = {
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tipo: libEl.tipo,
      x: 450,
      y: 275,
      escala: 1,
      colores,
      rotacion: 0,
      zIndex: canvasElementos.length + 1,
      ...(libEl.imageDataUri ? { imageDataUri: libEl.imageDataUri, isCustom: true } : {}),
      ...(libEl.width ? { width: libEl.width, height: libEl.height } : {}),
    };
    handleCanvasElementsChange([...canvasElementos, newEl]);
    setSelectedCanvasId(newEl.id);
  }, [canvasElementos, paletaColoresArray, handleCanvasElementsChange]);

  const handleUploadCustomElement = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUri = e.target?.result as string;
      const nombre = file.name.replace(/\.[^/.]+$/, '');
      const newCustomEl = { id: `custom_${Date.now()}`, nombre, imageDataUri: dataUri };
      const updatedCustomElements = [...(decoracionData.customElements ?? []), newCustomEl];
      setDecoracionData(prev => ({ ...prev, customElements: updatedCustomElements }));
      const newEl: ElementoDecorativo = {
        id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        tipo: newCustomEl.id,
        x: 450, y: 275, escala: 1, colores: [], rotacion: 0,
        imageDataUri: dataUri, isCustom: true,
        zIndex: canvasElementos.length + 1,
      };
      handleCanvasElementsChange([...canvasElementos, newEl]);
      setSelectedCanvasId(newEl.id);
    };
    reader.readAsDataURL(file);
  }, [decoracionData, canvasElementos, handleCanvasElementsChange]);

  const handleUpdateSelectedElColor = useCallback((colorIndex: number, color: string) => {
    if (!selectedCanvasId) return;
    setCanvasElementos(prev => prev.map(el => {
      if (el.id !== selectedCanvasId) return el;
      const newColores = [...(el.colores || [])];
      while (newColores.length <= colorIndex) newColores.push('#888888');
      newColores[colorIndex] = color;
      return { ...el, colores: newColores };
    }));
    setCanvasHasChanges(true);
  }, [selectedCanvasId]);

  const handleUpdateSelectedElZona = useCallback((zona: string) => {
    if (!selectedCanvasId) return;
    setCanvasElementos(prev => prev.map(el => el.id === selectedCanvasId ? { ...el, zona } : el));
    setCanvasHasChanges(true);
  }, [selectedCanvasId]);

  const handleUpdateSelectedElProp = useCallback(<K extends keyof ElementoDecorativo>(key: K, value: ElementoDecorativo[K]) => {
    if (!selectedCanvasId) return;
    setCanvasElementos(prev => prev.map(el => el.id === selectedCanvasId ? { ...el, [key]: value } : el));
    setCanvasHasChanges(true);
  }, [selectedCanvasId]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedCanvasId) return;
    setCanvasElementos(prev => prev.filter(el => el.id !== selectedCanvasId));
    setSelectedCanvasId(null);
    setCanvasHasChanges(true);
  }, [selectedCanvasId]);

  const handleClearCanvasAll = useCallback(() => {
    setCanvasElementos([]);
    setSelectedCanvasId(null);
    setCanvasHasChanges(true);
  }, []);

  const handleZoneToggle = useCallback((zonaId: string) => {
    setCanvasHiddenZones(prev => prev.includes(zonaId) ? prev.filter(z => z !== zonaId) : [...prev, zonaId]);
  }, []);

  const handleBringToFront = useCallback(() => {
    if (!selectedCanvasId) return;
    const maxZ = Math.max(...canvasElementos.map(el => el.zIndex ?? 1), 0);
    setCanvasElementos(prev => prev.map(el => el.id === selectedCanvasId ? { ...el, zIndex: maxZ + 1 } : el));
    setCanvasHasChanges(true);
  }, [selectedCanvasId, canvasElementos]);

  const handleSendToBack = useCallback(() => {
    if (!selectedCanvasId) return;
    const minZ = Math.min(...canvasElementos.map(el => el.zIndex ?? 1), 2);
    setCanvasElementos(prev => prev.map(el => el.id === selectedCanvasId ? { ...el, zIndex: Math.max(0, minZ - 1) } : el));
    setCanvasHasChanges(true);
  }, [selectedCanvasId, canvasElementos]);

  const handleMoveForward = useCallback(() => {
    if (!selectedCanvasId) return;
    const current = canvasElementos.find(el => el.id === selectedCanvasId);
    if (!current) return;
    const currentZ = current.zIndex ?? 1;
    // Find element with the next z-index above current
    const above = canvasElementos
      .filter(el => el.id !== selectedCanvasId && (el.zIndex ?? 1) > currentZ)
      .sort((a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1))[0];
    if (!above) return; // already at top
    const aboveZ = above.zIndex ?? 1;
    setCanvasElementos(prev => prev.map(el => {
      if (el.id === selectedCanvasId) return { ...el, zIndex: aboveZ };
      if (el.id === above.id) return { ...el, zIndex: currentZ };
      return el;
    }));
    setCanvasHasChanges(true);
  }, [selectedCanvasId, canvasElementos]);

  const handleMoveBack = useCallback(() => {
    if (!selectedCanvasId) return;
    const current = canvasElementos.find(el => el.id === selectedCanvasId);
    if (!current) return;
    const currentZ = current.zIndex ?? 1;
    // Find element with the next z-index below current
    const below = canvasElementos
      .filter(el => el.id !== selectedCanvasId && (el.zIndex ?? 1) < currentZ)
      .sort((a, b) => (b.zIndex ?? 1) - (a.zIndex ?? 1))[0];
    if (!below) return; // already at bottom
    const belowZ = below.zIndex ?? 1;
    setCanvasElementos(prev => prev.map(el => {
      if (el.id === selectedCanvasId) return { ...el, zIndex: belowZ };
      if (el.id === below.id) return { ...el, zIndex: currentZ };
      return el;
    }));
    setCanvasHasChanges(true);
  }, [selectedCanvasId, canvasElementos]);

  const handleExportPng = useCallback(async () => {
    try {
      if (is3DMode && salonSceneRef.current) {
        const dataUrl = salonSceneRef.current.captureScreenshot();
        if (dataUrl) {
          const link = document.createElement('a');
          link.download = `decoracion-3d-${fiestaId || 'evento'}.png`;
          link.href = dataUrl;
          link.click();
          toast({ title: 'PNG Exportado', description: 'La captura del salón 3D se descargó correctamente.' });
          return;
        }
      }

      const exportRoot = document.querySelector('[data-deco-canvas]') as HTMLElement | null;
      if (!exportRoot) {
        toast({ title: 'Exportar PNG', description: 'No se encontró el lienzo para exportar.', variant: 'destructive' });
        return;
      }

      toast({ title: 'Exportando PNG...', description: 'Generando imagen del diseño.' });
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(exportRoot, {
        backgroundColor: canvasFondoColor || '#ffffff',
        scale: 2,
        useCORS: true,
      });
      const link = document.createElement('a');
      link.download = `decoracion-${fiestaId || 'evento'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast({ title: 'PNG Exportado', description: 'El diseño se descargó correctamente.' });
    } catch (err: any) {
      console.error('Error al exportar PNG:', err);
      toast({ title: 'Error al exportar', description: err.message || 'No se pudo generar la imagen.', variant: 'destructive' });
    }
  }, [is3DMode, canvasFondoColor, fiestaId, toast]);

  const saveCanvas = useCallback(async (silent = false) => {
    if (!fiestaId) return;
    const versionAtStart = canvasChangeVersionRef.current;
    if (!silent) setIsSavingCanvas(true);
    else setIsAutoSaving(true);
    try {
      const updatedDecoracion = {
        ...decoracionData,
        zonasDiseno,
        vistaDecorativa: {
          elementos: canvasElementos,
          fondoColor: canvasFondoColor,
          fondoImagenUrl: canvasFondoImagenUrl,
        },
      };
      const result = await updateDecoracionFiestaActual(fiestaId, updatedDecoracion);
      if (result.success) {
        if (canvasChangeVersionRef.current === versionAtStart) {
          setCanvasHasChanges(false);
        }
        setAutoSaveError(null);
        autoSaveRetriesRef.current = 0;
      } else throw new Error(result.error || 'Error al guardar el canvas');
    } catch (err: any) {
      if (silent) {
        autoSaveRetriesRef.current += 1;
        if (autoSaveRetriesRef.current >= 3) {
          setAutoSaveError('Error al guardar automáticamente — se detuvieron los reintentos. Guarde manualmente.');
          toast({ title: 'Autoguardado pausado', description: 'Se superó el límite de reintentos automáticos. Utilice el botón Guardar.', variant: 'destructive' });
        } else {
          setAutoSaveError('No se pudo guardar automáticamente — reintentando...');
        }
      } else {
        setAutoSaveError(null);
        toast({ title: 'Error al guardar', description: err.message || 'No se pudo guardar el canvas', variant: 'destructive' });
      }
    } finally {
      if (!silent) setIsSavingCanvas(false);
      else setIsAutoSaving(false);
    }
  }, [fiestaId, decoracionData, zonasDiseno, canvasElementos, canvasFondoColor, canvasFondoImagenUrl, toast]);

  const handleGuardarPlantilla = useCallback(async () => {
    if (!plantillaNombre.trim()) return;
    const nuevaPlantilla = {
      id: `plantilla_${Date.now()}`,
      nombre: plantillaNombre.trim(),
      elementos: canvasElementos,
      creadaEn: new Date().toISOString(),
    };
    const updatedDecoracion = {
      ...decoracionData,
      zonasDiseno,
      plantillasGuardadas: [...(decoracionData.plantillasGuardadas ?? []), nuevaPlantilla],
    };
    if (fiestaId) {
      const result = await updateDecoracionFiestaActual(fiestaId, updatedDecoracion);
      if (!result.success) {
        toast({ title: 'Error al guardar plantilla', description: result.error || 'No se pudo guardar la plantilla.', variant: 'destructive' });
        return;
      }
      setDecoracionData(updatedDecoracion);
    }
    setPlantillaNombre('');
    setIsPlantillaModalOpen(false);
  }, [plantillaNombre, canvasElementos, decoracionData, zonasDiseno, fiestaId, toast]);

  const handleLoadPlantilla = useCallback((elementos: ElementoDecorativo[]) => {
    setCanvasElementos(elementos);
    setCanvasHasChanges(true);
    setSelectedCanvasId(null);
    setIsLoadPlantillaModalOpen(false);
    setIsMobilePropertiesOpen(false);
  }, []);

  const handleLoadMuestrario = useCallback((elementos: ElementoDecorativo[]) => {
    setCanvasElementos(elementos);
    setCanvasHasChanges(true);
    setSelectedCanvasId(null);
    setIsMuestrarioOpen(false);
    setIsMobileLibraryOpen(false);
    setIsMobilePropertiesOpen(false);
  }, []);

  const handleOpenMuestrarioFromMobile = useCallback(() => {
    setIsMuestrarioOpen(true);
    setIsMobileLibraryOpen(false);
  }, []);

  // Auto-save 2 seconds after the last canvas change (stop if max retries reached)
  useEffect(() => {
    if (!canvasHasChanges && !autoSaveError) return;
    if (autoSaveRetriesRef.current >= 3) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveCanvas(true);
    }, 2000);
    return () => { if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current); };
  }, [canvasHasChanges, autoSaveError, saveCanvas]);

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[400px]"><Loader2 className="w-12 h-12 animate-spin text-primary" /><p className="ml-3 text-lg">Cargando decoración...</p></div>;
  }

  return (
    <div data-testid="decoracion-page" className="space-y-6">

      {/* Deco Item Modal */}
      <Dialog open={isDecoItemModalOpen} onOpenChange={setIsDecoItemModalOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Agregar al Catálogo</DialogTitle>
            <DialogDescription>
              <span className="font-bold text-primary">{newDecoItemName}</span>
              {newDecoItemCat ? ` — ${newDecoItemCat}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs uppercase font-black tracking-widest text-slate-400">Nombre</Label>
              <Input value={newDecoItemName} onChange={e => setNewDecoItemName(e.target.value)} className="rounded-xl h-12 bg-slate-50 border-none text-slate-900" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-xs uppercase font-black tracking-widest text-slate-400">Cantidad</Label>
                <Input type="number" min={1} value={newDecoItemQty} onChange={e => setNewDecoItemQty(Number(e.target.value))} className="rounded-xl h-12 bg-slate-50 border-none text-slate-900" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs uppercase font-black tracking-widest text-slate-400">Costo Interno ($)</Label>
                <Input
                  type="number" min={0} step="0.01"
                  value={newDecoItemCosto ?? ''}
                  onChange={e => setNewDecoItemCosto(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="Opcional"
                  className="rounded-xl h-12 bg-slate-50 border-none text-slate-900"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase font-black tracking-widest text-slate-400">Zona</Label>
              <Select value={newDecoItemZona} onValueChange={setNewDecoItemZona}>
                <SelectTrigger className="rounded-xl h-12 bg-slate-50 border-none">
                  <SelectValue placeholder="Seleccionar zona..." />
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {validZonasForSelect.map(z => <SelectItem key={z.id} value={z.id}>{z.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase font-black tracking-widest text-slate-400">Imagen de referencia (opcional)</Label>
              <UploadButton
                currentUrl={newDecoItemImageUrl}
                onUrlChange={url => setNewDecoItemImageUrl(url)}
                fiestaId={fiestaId || undefined}
                accept="image/*"
              />
            </div>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setIsDecoItemModalOpen(false)} className="flex-1 rounded-xl h-12">Cancelar</Button>
            <Button onClick={handleSaveDecoItemFromModal} className="flex-1 rounded-xl h-12 shadow-lg shadow-primary/20" disabled={!newDecoItemName.trim()}>
              <PlusCircle className="w-4 h-4 mr-2" /> Agregar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Nueva Zona Modal */}
      <Dialog open={isNuevaZonaOpen} onOpenChange={setIsNuevaZonaOpen}>
        <DialogContent className="sm:max-w-sm rounded-3xl border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Nueva Zona de Diseño</DialogTitle>
            <DialogDescription>Podés crear zonas como: Recepción, Mesa de Honor, Pista, Candy Bar, etc.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Input
              value={nuevaZonaNombre}
              onChange={e => setNuevaZonaNombre(e.target.value)}
              placeholder="Ej: Recepción, Mesa Principal, Pista..."
              className="rounded-xl h-12 bg-slate-50 border-none"
              onKeyDown={e => { if (e.key === 'Enter') handleCreateZona(); }}
              autoFocus
            />
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setIsNuevaZonaOpen(false)} className="flex-1 rounded-xl h-12">Cancelar</Button>
            <Button onClick={handleCreateZona} className="flex-1 rounded-xl h-12 shadow-lg shadow-primary/20" disabled={!nuevaZonaNombre.trim()}>
              <PlusCircle className="w-4 h-4 mr-2" /> Crear Zona
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Palette className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold tracking-tight font-headline">Decoración y Diseño</h1>
          <Badge variant="outline" className="text-xs font-semibold px-3 py-1 bg-white border-slate-200">
            {conteoInvitados.total > 0
              ? `Invitados: ${conteoInvitados.total} (${conteoInvitados.adultos} adultos, ${conteoInvitados.ninos} niños)`
              : 'Sin invitados cargados'}
          </Badge>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button asChild variant="ghost" size="sm">
            <Link href="/asistente">
              <Sparkles className="w-4 h-4 mr-1.5 text-primary" />
              Ver en Asistente AK
            </Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => loadDecoracionData(true)}>
            <RefreshCw className="w-4 h-4 mr-2" /> Sincronizar
          </Button>
          <Button asChild variant="outline" disabled={isSaving}><Link href={`/fiestas/nueva/decoracion/pdf?fiestaId=${fiestaId}`}><FileText className="w-4 h-4 mr-2" />Ver PDF</Link></Button>
          <Button asChild variant="outline" disabled={isSaving}><Link href={`/fiestas/nueva?fiestaId=${fiestaId}`}><ArrowLeft className="w-4 h-4 mr-2" />Volver</Link></Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="canvas">
        <TabsList className="mb-4 flex flex-wrap h-auto gap-1 bg-slate-100 p-1 rounded-2xl">
          <TabsTrigger value="canvas" className="gap-2 rounded-xl data-[state=active]:shadow-sm">
            <LayoutDashboard className="w-4 h-4" /> Canvas Interactivo
          </TabsTrigger>
          <TabsTrigger value="estilo" className="gap-2 rounded-xl data-[state=active]:shadow-sm">
            <Star className="w-4 h-4" /> Estilo
          </TabsTrigger>
          <TabsTrigger value="gastos" className="gap-2 rounded-xl data-[state=active]:shadow-sm">
            <DollarSign className="w-4 h-4" /> Gastos Internos
          </TabsTrigger>
          <TabsTrigger value="checklist" className="gap-2 rounded-xl data-[state=active]:shadow-sm">
            <CheckSquare className="w-4 h-4" /> Checklist
          </TabsTrigger>
          <TabsTrigger value="inspiracion" className="gap-2 rounded-xl data-[state=active]:shadow-sm">
            <ImageIconLucide className="w-4 h-4" /> Inspiración
          </TabsTrigger>
        </TabsList>

        {/* TAB: ESTILO */}
        <TabsContent value="estilo" className="space-y-6">
          <Card className="border-none shadow-xl rounded-[2rem] overflow-hidden bg-white/80 backdrop-blur-md">
            <CardHeader className="bg-gradient-to-r from-primary/10 to-primary/5 p-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-primary rounded-2xl shadow-xl shadow-primary/20 text-white"><Star className="w-6 h-6" /></div>
                <div>
                  <CardTitle className="font-headline text-xl">Estilo del Evento</CardTitle>
                  <CardDescription>Elegí el estilo y se aplicará la paleta de colores automáticamente</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {ESTILOS_DECORACION.map(estilo => (
                  <button
                    key={estilo.id}
                    type="button"
                    data-testid={`estilo-card-${estilo.id}`}
                    data-selected={decoracionData.estiloDecoracion === estilo.id ? 'true' : 'false'}
                    onClick={() => handleSelectEstilo(estilo.id)}
                    className={cn(
                      "relative p-4 rounded-2xl border-2 text-left transition-all duration-300 hover:scale-[1.02] hover:shadow-xl",
                      decoracionData.estiloDecoracion === estilo.id ? "border-primary shadow-xl shadow-primary/20 bg-primary/5" : "border-slate-200 bg-white hover:border-primary/50"
                    )}
                  >
                    {decoracionData.estiloDecoracion === estilo.id && (
                      <div className="absolute top-2 right-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center">
                        <CheckSquare className="w-3 h-3 text-white" />
                      </div>
                    )}
                    <div className="text-3xl mb-2">{estilo.emoji}</div>
                    <div className="font-bold text-sm text-slate-800">{estilo.label}</div>
                    <div className="text-xs text-slate-500 mt-1 line-clamp-2">{estilo.description}</div>
                    <div className="flex gap-1 mt-3">
                      {Object.values(estilo.colors).map((c, i) => (
                        <div key={i} className="w-4 h-4 rounded-full border border-white shadow-sm" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  </button>
                ))}
              </div>
              <Separator />
              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Paleta de Colores</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  {(['primary', 'secondary', 'accent'] as const).map(key => (
                    <div key={key} className="space-y-3">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">{key === 'primary' ? 'Principal' : key === 'secondary' ? 'Secundario' : 'Acento'}</Label>
                      <div className="flex gap-3 items-center">
                        <input type="color" value={decoracionData.paletaColores?.[key] || '#ffffff'} onChange={e => handleColorChange(key, e.target.value)} className="w-14 h-14 rounded-2xl border-none cursor-pointer p-1 shadow-lg" />
                        <Input type="text" value={decoracionData.paletaColores?.[key] || ''} onChange={e => handleColorChange(key, e.target.value)} placeholder="#RRGGBB" className="rounded-xl h-10 bg-slate-50 border-none font-mono text-sm" />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                  <div className="sm:col-span-3 flex justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleSugerirPaletaIA}
                      disabled={isSugerirPaletaLoading}
                      className="rounded-xl font-bold flex items-center gap-2"
                    >
                      {isSugerirPaletaLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4 text-primary" />}
                      Sugerir Paleta con IA
                    </Button>
                  </div>
                  {predefinedPalettes.map(palette => (
                    <Button key={palette.name} type="button" variant="outline" className="h-auto p-3 text-left flex flex-col items-start gap-2 rounded-2xl hover:border-primary/50" onClick={() => handleSelectPalette(palette.colors)}>
                      <div className="flex gap-1.5">
                        <div className="w-6 h-6 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: palette.colors.primary }} />
                        <div className="w-6 h-6 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: palette.colors.secondary }} />
                        <div className="w-6 h-6 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: palette.colors.accent }} />
                      </div>
                      <span className="text-sm font-semibold">{palette.name}</span>
                    </Button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Tema del Evento</Label>
                  <Input value={decoracionData.tema || ''} onChange={e => handleInputChange('tema', e.target.value)} placeholder="Ej: Rústico Chic, Tropical, Años 80" className="rounded-xl h-12 bg-slate-50 border-none text-slate-900" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Color Cubremantel</Label>
                  <Input value={decoracionData.colorCubremantel || ''} onChange={e => handleInputChange('colorCubremantel', e.target.value)} placeholder="Ej: Blanco, Azul Marino" className="rounded-xl h-12 bg-slate-50 border-none text-slate-900" />
                </div>
              </div>

              <Separator />

              {/* Bloque 2 Orden 55: Visualización del Salón con IA */}
              <div className="space-y-4 rounded-2xl border-2 border-purple-200 bg-gradient-to-br from-purple-50/60 to-indigo-50/40 p-6">
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-purple-950 flex items-center gap-2">
                      <Wand2 className="w-5 h-5 text-purple-600" />
                      Visualización del Salón con Inteligencia Artificial
                    </h3>
                    <p className="text-sm text-purple-700">
                      Generá una imagen realista del salón decorado según el estilo y la paleta elegidos.
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <Button
                      type="button"
                      data-testid="btn-generar-salon-ai"
                      onClick={handleGenerarAi}
                      disabled={isGeneratingAi || (decoracionData.fotosGeneradasAi?.length || 0) >= 3}
                      className="rounded-2xl gap-2 bg-purple-600 hover:bg-purple-700 text-white shadow-lg shadow-purple-600/25 h-12 px-6"
                    >
                      {isGeneratingAi ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Armando tu foto…
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5" />
                          Así va a quedar tu fiesta
                        </>
                      )}
                    </Button>
                    <p data-testid="contador-fotos-ai" className="text-xs font-semibold text-purple-800">
                      Te quedan {Math.max(0, 3 - (decoracionData.fotosGeneradasAi?.length || 0))} de 3 para esta fiesta
                    </p>
                  </div>
                </div>

                {/* Galería de imágenes generadas */}
                {(decoracionData.fotosGeneradasAi?.length || 0) > 0 && (
                  <div className="space-y-3 pt-3 border-t border-purple-100">
                    <Label className="text-xs font-bold text-purple-900 uppercase tracking-wider">
                      Imágenes Generadas ({decoracionData.fotosGeneradasAi?.length} de 3)
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4" data-testid="galeria-fotos-ai">
                      {decoracionData.fotosGeneradasAi?.map((fotoUrl, idx) => (
                        <div
                          key={idx}
                          data-testid={`foto-generada-ai-${idx}`}
                          onClick={() => setSelectedAiImage(fotoUrl)}
                          className="group relative aspect-video rounded-xl overflow-hidden border-2 border-purple-200 bg-purple-950 cursor-pointer shadow-md hover:shadow-xl transition-all"
                        >
                          <NextImage
                            src={fotoUrl}
                            alt={`Visualización salón ${idx + 1}`}
                            layout="fill"
                            objectFit="cover"
                            className="group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span className="text-white text-xs font-bold bg-black/60 px-3 py-1.5 rounded-full flex items-center gap-1.5">
                              <Maximize2 className="w-3.5 h-3.5" /> Ampliar
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter className="border-t p-6">
              <Button onClick={handleSaveClick} size="lg" className="w-full sm:w-auto rounded-2xl shadow-lg shadow-primary/20" disabled={isSaving}>
                {isSaving ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
                Guardar Estilo
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* TAB: GASTOS INTERNOS */}
        <TabsContent value="gastos">
          <Card className="border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md">
            <CardHeader className="bg-gradient-to-r from-emerald-500/10 to-emerald-500/5 p-6">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-emerald-500 rounded-2xl shadow-xl shadow-emerald-500/20 text-white"><DollarSign className="w-6 h-6" /></div>
                  <div>
                    <CardTitle className="font-headline text-xl">Gastos Internos de Decoración</CardTitle>
                    <CardDescription>Control de costos operativos. La decoración tiene precio fijo para el cliente — estos gastos son para tu seguimiento interno.</CardDescription>
                  </div>
                </div>
                <Button type="button" onClick={handleSyncGastos} disabled={isSaving || (decoracionData.itemsDecoracion || []).length === 0} className="rounded-xl gap-2 bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-500/20 text-white">
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCcw className="w-4 h-4" />}
                  Sincronizar con Gastos del Evento
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {(decoracionData.itemsDecoracion || []).length === 0 ? (
                <div className="text-center py-16 opacity-40">
                  <DollarSign className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                  <p className="font-bold text-slate-500">Agregá items desde la Vista de Diseño</p>
                  <p className="text-xs text-slate-400 mt-1">Los gastos de decoración aparecerán aquí</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 text-sm text-emerald-800">
                    <strong>ℹ️ Sobre estos costos:</strong> Son gastos internos de tu empresa, no se suman al precio que le cotizás al cliente. Usá el botón de sincronización para que aparezcan en el módulo de Gestión de Costos del evento.
                  </div>
                  <div className="overflow-x-auto rounded-2xl border border-slate-100">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100">
                          <th className="text-left p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Item</th>
                          <th className="text-left p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Cat.</th>
                          <th className="text-left p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Zona</th>
                          <th className="text-center p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Cant.</th>
                          <th className="text-right p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Costo Unit.</th>
                          <th className="text-right p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Total</th>
                          <th className="text-center p-4 font-black text-[10px] uppercase tracking-widest text-slate-400">Estado</th>
                          <th className="p-4"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {(decoracionData.itemsDecoracion || []).map((item, i) => {
                          const costo = getItemCosto(item);
                          const zonaName = getZonaDisplayName(item.zona, zonasDiseno);
                          return (
                            <tr key={item.id} className={cn("border-b border-slate-50 hover:bg-slate-50/50", i % 2 === 0 ? "bg-white" : "bg-slate-50/30")}>
                              <td className="p-4">
                                <Input
                                  value={item.nombre}
                                  onChange={e => handleUpdateDecoItem(item.id, { nombre: e.target.value })}
                                  className="h-8 text-sm font-semibold"
                                />
                              </td>
                              <td className="p-4 text-slate-500 text-xs">{item.categoria}</td>
                              <td className="p-4 text-xs"><Badge variant="outline" className="rounded-full text-[10px]">{zonaName}</Badge></td>
                              <td className="p-4">
                                <Input
                                  type="number"
                                  min={1}
                                  value={item.cantidad}
                                  onChange={e => handleUpdateDecoItem(item.id, { cantidad: Math.max(1, Number(e.target.value)) })}
                                  className="h-8 w-20 text-center text-sm font-bold"
                                />
                              </td>
                              <td className="p-4">
                                <Input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={item.costoUnitario ?? ''}
                                  onChange={e => handleUpdateDecoItem(item.id, { costoUnitario: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })}
                                  className="h-8 w-28 ml-auto text-right text-sm"
                                  placeholder="—"
                                />
                              </td>
                              <td className="p-4 text-right font-bold text-slate-800">{costo > 0 ? `$${(costo * item.cantidad).toLocaleString()}` : '—'}</td>
                              <td className="p-4 text-center">
                                <Badge
                                  className={cn("text-[10px] rounded-full cursor-pointer select-none",
                                    item.estado === 'instalado' ? 'bg-green-100 text-green-700 border-green-200' :
                                    item.estado === 'comprado' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                                    'bg-amber-100 text-amber-700 border-amber-200')}
                                  onClick={() => {
                                    const next = item.estado === 'pendiente' ? 'comprado' : item.estado === 'comprado' ? 'instalado' : 'pendiente';
                                    handleUpdateDecoItemEstado(item.id, next);
                                  }}
                                >
                                  {item.estado === 'instalado' ? '✓ Instalado' : item.estado === 'comprado' ? '🛒 Comprado' : '⏳ Pendiente'}
                                </Badge>
                              </td>
                              <td className="p-4">
                                <Button variant="ghost" size="icon" onClick={() => handleDeleteDecoItem(item.id)} className="h-7 w-7 text-slate-400 hover:text-destructive rounded-lg">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-emerald-50 border-t-2 border-emerald-200">
                          <td colSpan={5} className="p-4 font-black text-right text-emerald-700 uppercase tracking-widest text-sm">TOTAL GASTOS ESTIMADOS</td>
                          <td className="p-4 text-right font-black text-xl text-emerald-700">${calcGastosTotal().toLocaleString()}</td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <p className="text-xs text-slate-400 italic text-center">* Costos internos. No se reflejan en el precio cobrado al cliente.</p>
                </div>
              )}
            </CardContent>
            <CardFooter className="border-t p-6 flex gap-3 flex-wrap">
              <Button onClick={handleSaveClick} size="lg" className="rounded-2xl shadow-lg shadow-primary/20" disabled={isSaving}>
                {isSaving ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
                Guardar
              </Button>
              <Button type="button" onClick={handleSyncGastos} size="lg" variant="outline" className="rounded-2xl gap-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50" disabled={isSaving || (decoracionData.itemsDecoracion || []).length === 0}>
                <RefreshCcw className="w-5 h-5" /> Sincronizar con Módulo de Gastos
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* TAB: CHECKLIST */}
        <TabsContent value="checklist">
          <Card className="border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md">
            <CardHeader className="bg-gradient-to-r from-sky-500/10 to-sky-500/5 p-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-sky-500 rounded-2xl shadow-xl shadow-sky-500/20 text-white"><CheckSquare className="w-6 h-6" /></div>
                <div>
                  <CardTitle className="font-headline text-xl">Checklist de Instalación</CardTitle>
                  <CardDescription>Para el día del evento: marcá cada item mientras lo instalás</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              {(decoracionData.itemsDecoracion || []).length > 0 && (decoracionData.checklistDecoracion || []).length === 0 && (
                <div className="p-4 bg-sky-50 rounded-2xl border border-sky-200 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sky-700 text-sm">Generar checklist automático</p>
                    <p className="text-xs text-sky-600">Creá una lista basada en los items del catálogo</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => { (decoracionData.itemsDecoracion || []).forEach(item => { handleAddChecklistItem(`${item.nombre} (x${item.cantidad})`, item.zona || zonasDiseno[0]?.id || 'zona_principal'); }); }} className="rounded-xl border-sky-300 text-sky-700 hover:bg-sky-100">
                    <Wand2 className="w-4 h-4 mr-2" /> Auto-generar
                  </Button>
                </div>
              )}
              {allZonasForSelect.map(zona => {
                const zonaItems = (decoracionData.checklistDecoracion || []).filter(ci => ci.zona === zona.id);
                if (zonaItems.length === 0) return null;
                const completados = zonaItems.filter(ci => ci.completado).length;
                return (
                  <div key={zona.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="font-black text-sm uppercase tracking-widest text-slate-700 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-primary" />{zona.nombre}
                      </h4>
                      <Badge variant={completados === zonaItems.length ? "default" : "secondary"} className="rounded-full">{completados}/{zonaItems.length}</Badge>
                    </div>
                    <div className="space-y-2 pl-6">
                      {zonaItems.map(ci => (
                        <div key={ci.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="flex items-center gap-3">
                            <Checkbox checked={ci.completado} onCheckedChange={() => handleToggleChecklist(ci.id)} className="rounded-md" />
                            <span className={cn("text-sm font-medium", ci.completado && "line-through text-slate-400")}>{ci.item}</span>
                          </div>
                          <Button variant="ghost" size="icon" onClick={() => handleDeleteChecklistItem(ci.id)} className="h-7 w-7 text-slate-400 hover:text-destructive rounded-lg">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    <Separator />
                  </div>
                );
              })}
              {(decoracionData.checklistDecoracion || []).length === 0 && (
                <div className="text-center py-16 opacity-40">
                  <CheckSquare className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                  <p className="font-bold text-slate-500">El checklist está vacío</p>
                  <p className="text-xs text-slate-400 mt-1">Agrega items desde la Vista de Diseño o usá auto-generar</p>
                </div>
              )}
              <div className="pt-4 border-t border-slate-100">
                <ChecklistAddForm onAdd={handleAddChecklistItem} zonas={allZonasForSelect} />
              </div>
            </CardContent>
            <CardFooter className="border-t p-6">
              <Button onClick={handleSaveClick} size="lg" className="w-full sm:w-auto rounded-2xl shadow-lg shadow-primary/20" disabled={isSaving}>
                {isSaving ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
                Guardar Checklist
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* TAB: INSPIRACIÓN */}
        <TabsContent value="inspiracion" className="space-y-6">
          <Card className="border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md">
            <CardHeader className="bg-gradient-to-r from-rose-500/10 to-rose-500/5 p-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-rose-500 rounded-2xl shadow-xl shadow-rose-500/20 text-white"><ImageIconLucide className="w-6 h-6" /></div>
                <div>
                  <CardTitle className="font-headline text-xl">Tablero de Inspiración</CardTitle>
                  <CardDescription>Subí fotos de referencia. El cliente puede darles "like" desde su portal.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="p-6 border-2 border-dashed rounded-2xl bg-muted/20 flex flex-col items-center justify-center text-center">
                <ImageIconLucide className="w-10 h-10 text-muted-foreground/40 mb-2" />
                <Label className="mb-4">Añadir foto de inspiración</Label>
                <UploadButton onUrlChange={handleAddMoodboardPhoto} fiestaId={fiestaId || undefined} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {(decoracionData.moodboardItems || []).map(item => (
                  <div key={item.id} className="relative aspect-square rounded-xl overflow-hidden border group shadow-sm bg-white">
                    <NextImage src={item.url} alt="inspiración" layout="fill" objectFit="cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                      <div className="flex justify-end">
                        <Button type="button" variant="destructive" size="icon" className="h-7 w-7" onClick={() => handleDeleteMoodboardPhoto(item.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                      {item.likedByClient && (
                        <div className="bg-white/90 backdrop-blur-sm p-1.5 rounded-lg flex items-center justify-center gap-1.5">
                          <Heart className="w-4 h-4 text-rose-500 fill-current" />
                          <span className="text-[10px] font-black text-rose-600 uppercase tracking-widest">¡Favorito!</span>
                        </div>
                      )}
                    </div>
                    {item.likedByClient && <div className="absolute top-2 left-2 bg-rose-500 text-white p-1 rounded-full shadow-lg"><Heart className="w-3 h-3 fill-current" /></div>}
                  </div>
                ))}
              </div>
              {(!decoracionData.moodboardItems || decoracionData.moodboardItems.length === 0) && (
                <p className="text-center text-sm text-muted-foreground py-10 italic">Aún no hay fotos en el tablero de inspiración.</p>
              )}
            </CardContent>
          </Card>

          {/* Fotos de ideas subidas por el cliente */}
          {!!(decoracionData.fotosIdeasCliente && decoracionData.fotosIdeasCliente.length > 0) && (
            <Card className="border-purple-200 bg-purple-50/40 shadow-xl rounded-[2rem]">
              <CardHeader className="p-6 pb-2">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-purple-600 text-white rounded-2xl shadow-lg shadow-purple-600/20">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="font-headline text-xl text-purple-950">Fotos de Referencia del Cliente</CardTitle>
                    <CardDescription className="text-purple-700">El cliente subió estas {decoracionData.fotosIdeasCliente.length} imágenes desde su portal para guiar la ambientación.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {decoracionData.fotosIdeasCliente.map((fotoUrl, fIdx) => (
                    <div key={fIdx} className="relative aspect-square rounded-xl overflow-hidden border border-purple-200 bg-white shadow-sm">
                      <NextImage src={fotoUrl} alt={`Referencia cliente ${fIdx + 1}`} layout="fill" objectFit="cover" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md">
            <CardHeader className="p-6">
              <CardTitle className="font-headline text-xl flex items-center gap-2">
                <StickyNote className="w-5 h-5 text-primary" /> Notas de la Decoración
              </CardTitle>
              <CardDescription>
                Diferenciá las notas internas del equipo del mensaje que verá el cliente en su portal.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 pt-0 space-y-6">
              {/* Notas del equipo — el cliente no las ve */}
              <div className="space-y-2 p-5 rounded-2xl border-2 border-amber-200 bg-amber-50/40">
                <div className="flex items-center justify-between">
                  <Label htmlFor="generalNotesDecoracion" className="font-bold text-amber-950 flex items-center gap-2 text-sm">
                    🔒 Notas del equipo — el cliente no las ve
                  </Label>
                  <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-800 text-[10px]">
                    Privado del equipo
                  </Badge>
                </div>
                <p className="text-xs text-amber-700">
                  Anotaciones internas del staff sobre montaje, proveedores, costos o detalles confidenciales.
                </p>
                <Textarea
                  id="generalNotesDecoracion"
                  data-testid="textarea-notas-equipo"
                  value={decoracionData.generalNotesDecoracion || ''}
                  onChange={e => handleInputChange('generalNotesDecoracion', e.target.value)}
                  rows={4}
                  placeholder="Ideas, conceptos, elementos clave, notas para el equipo..."
                  className="rounded-xl bg-white border-amber-200 resize-none text-slate-900 shadow-sm"
                />
              </div>

              {/* Para el cliente — esto se publica en su portal */}
              <div className="space-y-2 p-5 rounded-2xl border-2 border-purple-200 bg-purple-50/40">
                <div className="flex items-center justify-between">
                  <Label htmlFor="notaDecoracionParaElCliente" className="font-bold text-purple-950 flex items-center gap-2 text-sm">
                    🌐 Para el cliente — esto se publica en su portal
                  </Label>
                  <Badge variant="outline" className="border-purple-300 bg-purple-100 text-purple-800 text-[10px]">
                    Visible en el portal
                  </Badge>
                </div>
                <p className="text-xs text-purple-700">
                  Este mensaje se publica directamente en la sección de decoración del portal del cliente.
                </p>
                <Textarea
                  id="notaDecoracionParaElCliente"
                  data-testid="textarea-notas-cliente"
                  value={decoracionData.notaDecoracionParaElCliente || ''}
                  onChange={e => handleInputChange('notaDecoracionParaElCliente', e.target.value)}
                  rows={4}
                  placeholder="Escribí acá el mensaje o la propuesta de decoración que verá tu cliente..."
                  className="rounded-xl bg-white border-purple-200 resize-none text-slate-900 shadow-sm"
                />
              </div>
            </CardContent>
            <CardFooter className="border-t p-6">
              <Button onClick={handleSaveClick} size="lg" className="w-full sm:w-auto rounded-2xl shadow-lg shadow-primary/20" disabled={isSaving}>
                {isSaving ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
                Guardar
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* TAB: CANVAS INTERACTIVO */}
        <TabsContent value="canvas">
          {/* Guardar Plantilla Modal */}
          <Dialog open={isPlantillaModalOpen} onOpenChange={setIsPlantillaModalOpen}>
            <DialogContent className="sm:max-w-sm rounded-3xl border-none shadow-2xl">
              <DialogHeader>
                <DialogTitle className="font-headline text-2xl">Guardar como Plantilla</DialogTitle>
                <DialogDescription>Dale un nombre a esta configuración del canvas para reutilizarla.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <Input
                  value={plantillaNombre}
                  onChange={e => setPlantillaNombre(e.target.value)}
                  placeholder="Ej: Decoración Romántica, Mesa Principal..."
                  className="rounded-xl h-12 bg-slate-50 border-none"
                  onKeyDown={e => { if (e.key === 'Enter') handleGuardarPlantilla(); }}
                  autoFocus
                />
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setIsPlantillaModalOpen(false)} className="flex-1 rounded-xl h-12">Cancelar</Button>
                <Button onClick={handleGuardarPlantilla} className="flex-1 rounded-xl h-12 shadow-lg shadow-primary/20" disabled={!plantillaNombre.trim()}>
                  <Save className="w-4 h-4 mr-2" /> Guardar
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Cargar Plantilla Modal */}
          <Dialog open={isLoadPlantillaModalOpen} onOpenChange={setIsLoadPlantillaModalOpen}>
            <DialogContent className="sm:max-w-md rounded-3xl border-none shadow-2xl">
              <DialogHeader>
                <DialogTitle className="font-headline text-2xl">Cargar Plantilla</DialogTitle>
                <DialogDescription>Seleccioná una plantilla guardada para cargarla en el canvas.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-4 max-h-80 overflow-y-auto">
                {(decoracionData.plantillasGuardadas ?? []).length === 0 ? (
                  <p className="text-center text-sm text-slate-400 py-8">No hay plantillas guardadas todavía.</p>
                ) : (
                  (decoracionData.plantillasGuardadas ?? []).map(pt => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => handleLoadPlantilla(pt.elementos)}
                      className="w-full flex items-center justify-between p-4 rounded-2xl bg-slate-50 hover:bg-primary/5 border border-transparent hover:border-primary/20 text-left transition-all"
                    >
                      <div>
                        <p className="font-semibold text-sm text-slate-700">{pt.nombre}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{pt.elementos.length} elementos · {new Date(pt.creadaEn).toLocaleDateString('es-AR')}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300" />
                    </button>
                  ))
                )}
              </div>
              <Button variant="outline" onClick={() => setIsLoadPlantillaModalOpen(false)} className="w-full rounded-xl h-11">Cerrar</Button>
            </DialogContent>
          </Dialog>

          {/* Muestrario Modal */}
          <Dialog open={isMuestrarioOpen} onOpenChange={setIsMuestrarioOpen}>
            <DialogContent className="sm:max-w-lg rounded-3xl border-none shadow-2xl">
              <DialogHeader>
                <DialogTitle className="font-headline text-2xl">Muestrario de Decoraciones</DialogTitle>
                <DialogDescription>Decoraciones de eventos anteriores para usar como base.</DialogDescription>
              </DialogHeader>
              <DecoMuestrario onLoadDecoracion={handleLoadMuestrario} />
            </DialogContent>
          </Dialog>

          <Sheet open={isMobileLibraryOpen} onOpenChange={setIsMobileLibraryOpen}>
            <SheetContent side="bottom" className="rounded-t-[2rem] p-0 md:hidden" style={{ height: MOBILE_LIBRARY_SHEET_HEIGHT }}>
              <SheetHeader className="p-4 pb-2 border-b border-slate-100">
                <SheetTitle className="text-base flex items-center gap-2">
                  <Package className="w-4 h-4 text-violet-500" /> Biblioteca
                </SheetTitle>
                <SheetDescription>Agregá elementos al canvas o cargá un muestrario.</SheetDescription>
              </SheetHeader>
              <div className="p-4 overflow-hidden flex flex-col" style={{ height: `calc(${MOBILE_LIBRARY_SHEET_HEIGHT} - 88px)` }}>
                <div className="mb-3">
                  <Button type="button" variant="outline" size="sm" onClick={handleOpenMuestrarioFromMobile} className="w-full rounded-xl text-xs h-9 gap-1">
                    <LayoutDashboard className="w-3.5 h-3.5" /> Muestrario
                  </Button>
                </div>
                {fiestaId ? (
                  <DecoElementLibrary
                    fiestaId={fiestaId}
                    onAddElement={(libEl) => {
                      handleAddLibraryElement(libEl);
                      setIsMobileLibraryOpen(false);
                    }}
                    customElements={decoracionData.customElements}
                    onUploadCustom={handleUploadCustomElement}
                  />
                ) : (
                  <div className="text-center text-slate-400 text-xs py-8">Cargando...</div>
                )}
              </div>
            </SheetContent>
          </Sheet>

          <Sheet open={isMobilePropertiesOpen} onOpenChange={setIsMobilePropertiesOpen}>
            <SheetContent side="right" className="w-[92vw] p-0 md:hidden">
              <div className="h-full overflow-y-auto">
                <Card className="border-none shadow-none rounded-none">
                  {selectedCanvasEl ? (
                    <>
                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="font-headline text-sm flex items-center gap-2">
                          <Palette className="w-4 h-4 text-primary" /> Propiedades
                        </CardTitle>
                        <Badge variant="secondary" className="rounded-full capitalize w-fit text-xs">{selectedCanvasEl.tipo}</Badge>
                      </CardHeader>
                      <CardContent className="p-4 pt-2 space-y-4">
                        {!isSelectedCanvasImage && Array.from({ length: selectedCanvasColoresLength }).map((_, idx) => (
                          <DecoColorPicker
                            key={idx}
                            label={idx === 0 ? 'Color principal' : idx === 1 ? 'Color secundario' : `Color ${idx + 1}`}
                            value={getSelectedCanvasColor(idx)}
                            onChange={(color) => handleUpdateSelectedElColor(idx, color)}
                            paletteColors={paletaColoresArray.filter(Boolean)}
                          />
                        ))}
                        {isSelectedCanvasImage && (
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="text-xs text-slate-500">Tinte de color</label>
                              <input
                                type="color"
                                value={selectedCanvasEl.tintColor ?? '#ffffff'}
                                onChange={e => handleUpdateSelectedElProp('tintColor', e.target.value)}
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white p-1 cursor-pointer"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs text-slate-500">Intensidad tinte ({Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}%)</label>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={1}
                                value={Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}
                                onChange={e => handleUpdateSelectedElProp('tintOpacity', Number(e.target.value) / 100)}
                                className="w-full h-2 accent-primary"
                              />
                            </div>
                          </div>
                        )}
                        <div className="border-t border-slate-100 pt-3">
                          <DecoZonaPanel
                            selectedElement={selectedCanvasEl}
                            onChangeZona={handleUpdateSelectedElZona}
                            hiddenZones={canvasHiddenZones}
                            onToggleZoneVisibility={handleZoneToggle}
                          />
                        </div>
                        <div className="border-t border-slate-100 pt-3 space-y-3">
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Escala ({(selectedCanvasEl.escala ?? 1).toFixed(1)}x)</label>
                            <input
                              type="range" min={0.2} max={5} step={0.1}
                              value={selectedCanvasEl.escala ?? 1}
                              onChange={e => handleUpdateSelectedElProp('escala', Number(e.target.value))}
                              className="w-full h-2 accent-primary"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Rotación ({Math.round(selectedCanvasEl.rotacion ?? 0)}°)</label>
                            <input
                              type="range" min={0} max={360} step={1}
                              value={selectedCanvasEl.rotacion ?? 0}
                              onChange={e => handleUpdateSelectedElProp('rotacion', Number(e.target.value))}
                              className="w-full h-2 accent-primary"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Opacidad ({Math.round((selectedCanvasEl.opacity ?? 1) * 100)}%)</label>
                            <input
                              type="range" min={0.1} max={1} step={0.05}
                              value={selectedCanvasEl.opacity ?? 1}
                              onChange={e => handleUpdateSelectedElProp('opacity', Number(e.target.value))}
                              className="w-full h-2 accent-primary"
                            />
                          </div>
                        </div>
                      </CardContent>
                    </>
                  ) : (
                    <>
                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="font-headline text-sm flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-primary" /> Zonas
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-4 pt-0">
                        <DecoZonaPanel
                          selectedElement={null}
                          onChangeZona={handleUpdateSelectedElZona}
                          hiddenZones={canvasHiddenZones}
                          onToggleZoneVisibility={handleZoneToggle}
                        />
                      </CardContent>
                    </>
                  )}
                </Card>
              </div>
            </SheetContent>
          </Sheet>

          <div className="flex flex-col md:flex-row gap-4 items-start min-h-[600px]">
            {/* LEFT: Library panel */}
            <div className="w-full md:w-64 flex-shrink-0 hidden md:block">
              <Card className="border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md sticky top-4 h-[700px] flex flex-col">
                <CardHeader className="bg-gradient-to-r from-violet-500/10 to-violet-500/5 p-4 rounded-t-[2rem] flex-shrink-0">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-violet-500 rounded-xl shadow-lg text-white"><Package className="w-4 h-4" /></div>
                    <CardTitle className="font-headline text-sm">Biblioteca</CardTitle>
                  </div>
                  <div className="flex gap-1.5 mt-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setIsMuestrarioOpen(true)} className="flex-1 rounded-xl text-xs h-8 gap-1">
                      <LayoutDashboard className="w-3 h-3" /> Muestrario
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => openDecoItemModal('Personalizado', '', currentZona?.id)} className="flex-1 rounded-xl text-xs h-8 gap-1">
                      <PlusCircle className="w-3 h-3" /> Catálogo
                    </Button>
                  </div>
                  {/* Zone selector */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {zonasDiseno.map(zona => (
                      <Button
                        key={zona.id}
                        type="button"
                        variant={selectedZonaId === zona.id ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setSelectedZonaId(zona.id)}
                        className="rounded-lg text-[10px] h-6 px-2 gap-1"
                      >
                        <MapPin className="w-2.5 h-2.5" />
                        {zona.nombre}
                      </Button>
                    ))}
                    <Button type="button" variant="ghost" size="sm" onClick={() => setIsNuevaZonaOpen(true)} className="rounded-lg text-[10px] h-6 px-2 gap-1 border border-dashed border-slate-200">
                      <PlusCircle className="w-2.5 h-2.5" /> Zona
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 p-3 overflow-hidden flex flex-col">
                  {fiestaId ? (
                    <DecoElementLibrary
                      fiestaId={fiestaId}
                      onAddElement={handleAddLibraryElement}
                      customElements={decoracionData.customElements}
                      onUploadCustom={handleUploadCustomElement}
                    />
                  ) : (
                    <div className="text-center text-slate-400 text-xs py-8">Cargando...</div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* CENTER: Canvas + properties */}
            <div className="w-full flex-1 min-w-0 space-y-4">
              {/* Toolbar */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-2 md:hidden">
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsMobileLibraryOpen(true)} className="rounded-xl h-8 text-xs gap-1">
                    <Package className="w-3.5 h-3.5" /> Biblioteca
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsMobilePropertiesOpen(true)} className="rounded-xl h-8 text-xs gap-1">
                    <Palette className="w-3.5 h-3.5" /> Propiedades
                  </Button>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    id="showGridCheck"
                    checked={showGrid}
                    onChange={e => setShowGrid(e.target.checked)}
                    className="accent-primary"
                  />
                  <label htmlFor="showGridCheck" className="text-xs font-medium text-slate-600 cursor-pointer select-none flex items-center gap-1">
                    <Grid className="w-3.5 h-3.5" /> Cuadrícula
                  </label>
                </div>
                <div className="flex items-center gap-1.5 ml-2">
                  <label className="text-xs font-medium text-slate-600">Fondo:</label>
                  <input
                    type="color"
                    value={canvasFondoColor}
                    onChange={e => { setCanvasFondoColor(e.target.value); setCanvasHasChanges(true); }}
                    className="w-7 h-7 rounded border border-slate-200 cursor-pointer p-0.5"
                    title="Color de fondo"
                  />
                </div>
                {/* Background image upload */}
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-medium text-slate-600">Fondo foto:</label>
                  <input
                    type="file"
                    id="canvasFondoFileInput"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        setCanvasFondoImagenUrl(ev.target?.result as string);
                        setCanvasHasChanges(true);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl h-8 text-xs gap-1"
                    onClick={() => document.getElementById('canvasFondoFileInput')?.click()}
                  >
                    <ImageIconLucide className="w-3 h-3" />
                    {canvasFondoImagenUrl ? 'Cambiar foto' : 'Subir foto salón'}
                  </Button>
                  {canvasFondoImagenUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="rounded-xl h-8 text-xs text-red-400 hover:text-red-600"
                      onClick={() => { setCanvasFondoImagenUrl(''); setCanvasHasChanges(true); }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  )}
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  {autoSaveError ? (
                    <span className="text-[10px] text-rose-500 font-medium border border-rose-200 bg-rose-50 px-1.5 py-0.5 rounded">
                      ⚠️ {autoSaveError}
                    </span>
                  ) : isAutoSaving ? (
                    <span className="text-[10px] text-slate-400 animate-pulse">Guardando...</span>
                  ) : canvasHasChanges ? (
                    <span className="text-[10px] text-amber-500">⚡ Sin guardar</span>
                  ) : null}
                  <Badge variant="secondary" className="rounded-full h-6 text-[10px] px-2.5">
                    {canvasElementos.length} elementos
                  </Badge>
                  <Button type="button" data-testid="btn-exportar-png" variant="outline" size="sm" onClick={handleExportPng} className="rounded-xl h-8 text-xs gap-1">
                    <Download className="w-3 h-3" /> Exportar PNG
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="outline" size="sm" className="rounded-xl h-8 text-xs gap-1 text-red-600 border-red-200 hover:bg-red-50" disabled={canvasElementos.length === 0}>
                        <Trash2 className="w-3 h-3" /> Limpiar todo
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>¿Limpiar todo el canvas?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Se eliminarán todos los elementos del lienzo actual. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={handleClearCanvasAll} className="bg-red-600 hover:bg-red-700">
                          Sí, limpiar
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsPlantillaModalOpen(true)} className="rounded-xl h-8 text-xs gap-1">
                    <Save className="w-3 h-3" /> Guardar plantilla
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsLoadPlantillaModalOpen(true)} className="rounded-xl h-8 text-xs gap-1">
                    <RefreshCcw className="w-3 h-3" /> Cargar plantilla
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => saveCanvas(false)}
                    disabled={isSavingCanvas}
                    className="rounded-xl h-8 shadow-lg shadow-primary/20 text-xs gap-1"
                  >
                    {isSavingCanvas ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Guardar
                  </Button>
                  <Button
                    type="button"
                    data-testid="btn-vista-3d"
                    variant={is3DMode ? "default" : "outline"}
                    size="sm"
                    onClick={() => setIs3DMode(m => !m)}
                    className="rounded-xl h-8 text-xs gap-1 font-bold"
                    title={is3DMode ? 'Volver a plano 2D' : 'Ver salón en 3D'}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {is3DMode ? 'Plano 2D' : 'Vista 3D'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsFullscreen(f => !f)}
                    className="rounded-xl h-8 text-xs gap-1"
                    title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    {isFullscreen ? 'Salir' : 'Pantalla completa'}
                  </Button>
                </div>
              </div>

              {/* Canvas */}
              <div className={cn(
                isFullscreen ? 'fixed inset-0 z-50 bg-white/98 backdrop-blur-sm flex flex-col p-4' : ''
              )}>
                {isFullscreen && (
                  <div className="flex items-center justify-between mb-2 flex-shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-700">Modo Pantalla Completa</span>
                      {autoSaveError ? (
                        <span className="text-[10px] text-rose-500 font-medium border border-rose-200 bg-rose-50 px-1.5 py-0.5 rounded">
                          ⚠️ {autoSaveError}
                        </span>
                      ) : isAutoSaving ? (
                        <span className="text-[10px] text-slate-400 animate-pulse">Guardando...</span>
                      ) : canvasHasChanges ? (
                        <span className="text-[10px] text-amber-500">⚡ Sin guardar</span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => saveCanvas(false)}
                        disabled={isSavingCanvas}
                        className="rounded-xl h-8 shadow-lg shadow-primary/20 text-xs gap-1"
                      >
                        {isSavingCanvas ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Guardar
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setIsFullscreen(false)} className="rounded-xl h-8 text-xs gap-1">
                        <Minimize2 className="w-3.5 h-3.5" /> Salir (Esc)
                      </Button>
                    </div>
                  </div>
                )}
                <div className={cn('relative', isFullscreen ? 'flex flex-1 gap-3 min-h-0' : '')}>
                  <Card className={cn("border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md overflow-hidden", isFullscreen ? 'flex-1 flex flex-col' : '')}>
                    <CardContent className={cn("p-4", isFullscreen ? 'flex-1 flex flex-col min-h-0' : '')}>
                      {is3DMode ? (
                        <div className="w-full h-[600px] rounded-2xl overflow-hidden bg-slate-950 relative">
                          <SalonSceneAislada>
                            <SalonScene
                              captureRef={salonSceneRef}
                              decoracion={{
                                ...decoracionData,
                                salonElements: [
                                  ...(decoracionData.salonElements || []),
                                  ...canvasElementos.map((el) => ({
                                    id: el.id,
                                    name: el.etiqueta || el.tipo,
                                    x: el.x,
                                    y: el.y,
                                    width: el.width || 80,
                                    height: el.height || 80,
                                    rotation: el.rotacion || 0,
                                    type: 'element' as const,
                                    category: el.tipo?.toLowerCase().includes('mesa') ? 'mesa' : el.tipo,
                                    backgroundColor: el.colores?.[0] || '#c9a96e',
                                  })),
                                ],
                                itemsDecoracion: [
                                  ...(decoracionData.itemsDecoracion || []),
                                  ...(decoracionData.items || []).map((it) => ({
                                    id: it.id,
                                    nombre: it.name,
                                    categoria: it.category || 'decoracion',
                                    cantidad: it.quantity || 1,
                                  })),
                                ],
                              }}
                            />
                          </SalonSceneAislada>
                          {/* 3D Items overlay demonstration */}
                          <div className="absolute top-4 left-4 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-white text-xs flex items-center gap-2">
                            <Layers className="w-3.5 h-3.5 text-primary" />
                            <span>Vista 3D Interactiva del Salón (Prismm)</span>
                          </div>

                          <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
                            <Button
                              type="button"
                              data-testid="btn-generar-salon-ai-3d"
                              onClick={handleGenerarAi}
                              disabled={isGeneratingAi || (decoracionData.fotosGeneradasAi?.length || 0) >= 3}
                              className="rounded-xl gap-2 bg-purple-600/90 hover:bg-purple-600 text-white shadow-lg backdrop-blur-md text-xs font-semibold h-9 px-4 border border-purple-400/30"
                            >
                              {isGeneratingAi ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Armando tu foto…
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  Así va a quedar tu fiesta
                                </>
                              )}
                            </Button>
                          </div>

                          {/* Muebles y elementos 3D posicionados según las coordenadas reales del plano */}
                          {canvasElementos.length > 0 && (
                            <div className="absolute bottom-4 left-4 z-10 flex flex-wrap gap-2 pointer-events-none">
                              {canvasElementos.map((el) => {
                                // La cuenta vive en un archivo aparte y tiene su propia
                                // prueba: antes estaba escrita aca adentro y nadie la
                                // comprobaba, por eso los muebles caian todos en el cero.
                                const { x: wX, z: wZ } = ubicarMuebleEnLaEscena(
                                  { id: el.id, x: el.x, y: el.y, width: el.width, height: el.height },
                                  {
                                    salonWidth: decoracionData.salonWidth,
                                    salonHeight: decoracionData.salonHeight,
                                    pixelsPerMeter: decoracionData.pixelsPerMeter,
                                  }
                                );
                                return (
                                  <div
                                    key={`mueble_3d_${el.id}`}
                                    data-3d-mueble="true"
                                    data-id={el.id}
                                    data-x={wX}
                                    data-z={wZ}
                                    className="bg-slate-900/90 border border-amber-500/40 text-amber-300 text-xs px-2.5 py-1 rounded-lg backdrop-blur-md flex items-center gap-1.5 shadow-lg"
                                  >
                                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                                    <span className="font-semibold">{el.etiqueta || el.tipo}</span>
                                    <span className="text-[10px] text-slate-400 font-mono">({wX}m, {wZ}m)</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <DecoCanvas
                          elementos={canvasElementos}
                          onChange={handleCanvasElementsChange}
                          selectedId={selectedCanvasId}
                          onSelectId={setSelectedCanvasId}
                          hiddenZones={canvasHiddenZones}
                          fondoColor={canvasFondoColor}
                          fondoImagenUrl={canvasFondoImagenUrl || undefined}
                          showGrid={showGrid}
                          fullscreen={isFullscreen}
                        />
                      )}
                    </CardContent>
                  </Card>

                  {/* Floating element library in fullscreen mode */}
                  {isFullscreen && fiestaId && (
                    <div className="w-72 flex-shrink-0 flex flex-col gap-2 overflow-hidden">
                      <Card className="border-none shadow-xl rounded-2xl bg-white/90 backdrop-blur-md flex flex-col h-full">
                        <CardHeader className="p-3 pb-2 bg-gradient-to-r from-violet-500/10 to-violet-500/5 rounded-t-2xl flex-shrink-0">
                          <div className="flex items-center gap-2">
                            <div className="p-1.5 bg-violet-500 rounded-lg text-white"><Package className="w-3.5 h-3.5" /></div>
                            <CardTitle className="font-headline text-xs">Biblioteca de Elementos</CardTitle>
                          </div>
                        </CardHeader>
                        <CardContent className="p-2 flex-1 overflow-hidden">
                          <DecoElementLibrary
                            fiestaId={fiestaId}
                            onAddElement={handleAddLibraryElement}
                            customElements={decoracionData.customElements}
                            onUploadCustom={handleUploadCustomElement}
                          />
                        </CardContent>
                        {selectedCanvasEl && (
                          <div className="p-3 border-t border-slate-100 space-y-2 overflow-y-auto max-h-72 flex-shrink-0">
                            {/* Layer controls */}
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Capas</p>
                            <div className="grid grid-cols-4 gap-1">
                              <Button type="button" variant="outline" size="sm" onClick={handleBringToFront} className="rounded-lg h-7 text-[10px] px-1 gap-0.5" title="Al frente">
                                <ChevronsUp className="w-3 h-3" />
                              </Button>
                              <Button type="button" variant="outline" size="sm" onClick={handleMoveForward} className="rounded-lg h-7 text-[10px] px-1 gap-0.5" title="Subir capa">
                                <ChevronUp className="w-3 h-3" />
                              </Button>
                              <Button type="button" variant="outline" size="sm" onClick={handleMoveBack} className="rounded-lg h-7 text-[10px] px-1 gap-0.5" title="Bajar capa">
                                <ChevronDown className="w-3 h-3" />
                              </Button>
                              <Button type="button" variant="outline" size="sm" onClick={handleSendToBack} className="rounded-lg h-7 text-[10px] px-1 gap-0.5" title="Al fondo">
                                <ChevronsDown className="w-3 h-3" />
                              </Button>
                            </div>

                            {/* Color controls for SVG elements */}
                            {!isSelectedCanvasImage && Array.from({ length: selectedCanvasColoresLength }).map((_, idx) => (
                              <div key={`fs-color-${idx}`} className="space-y-1">
                                <label className="text-[10px] text-slate-500">{idx === 0 ? 'Color principal' : idx === 1 ? 'Color secundario' : `Color ${idx + 1}`}</label>
                                <div className="flex items-center gap-1 flex-wrap">
                                  {paletaColoresArray.filter(Boolean).map((color, i) => (
                                    <button
                                      key={`${color}-${i}`}
                                      type="button"
                                      className="w-5 h-5 rounded-full border border-white shadow"
                                      style={{
                                        backgroundColor: color,
                                        outline: getSelectedCanvasColor(idx) === color ? '2px solid #3B82F6' : 'none',
                                        outlineOffset: 1,
                                      }}
                                      onClick={() => handleUpdateSelectedElColor(idx, color)}
                                    />
                                  ))}
                                  <input
                                    type="color"
                                    value={getSelectedCanvasColor(idx)}
                                    onChange={e => handleUpdateSelectedElColor(idx, e.target.value)}
                                    className="w-6 h-6 rounded border p-0.5 cursor-pointer"
                                  />
                                </div>
                              </div>
                            ))}

                            {/* Tint controls for PNG/image elements */}
                            {isSelectedCanvasImage && (
                              <div className="space-y-2">
                                <div className="space-y-1">
                                  <label className="text-[10px] text-slate-500">Tinte de color</label>
                                  <input
                                    type="color"
                                    value={selectedCanvasEl.tintColor ?? '#ffffff'}
                                    onChange={e => handleUpdateSelectedElProp('tintColor', e.target.value)}
                                    className="h-7 w-full rounded border border-slate-200 bg-white p-0.5 cursor-pointer"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] text-slate-500">Intensidad ({Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}%)</label>
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    value={Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}
                                    onChange={e => handleUpdateSelectedElProp('tintOpacity', Number(e.target.value) / 100)}
                                    className="w-full h-2 accent-primary"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </Card>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6">
                <details className="group" onToggle={(e) => setPlantillasAbiertas(e.currentTarget.open)}>
                  <summary className="cursor-pointer font-bold text-base flex items-center gap-2 list-none select-none">
                    <span className="group-open:rotate-90 transition-transform">▶</span>
                    Plantillas de Diseño
                  </summary>
                  {/* Se arma recién al abrir: cerrada no pide los borradores al servidor ni se dibuja sin ancho. */}
                  {plantillasAbiertas && <div className="mt-4">
                    <DecoTemplateGallery
                      currentElementos={canvasElementos}
                      currentFondoColor={canvasFondoColor}
                      currentFondoImagenUrl={canvasFondoImagenUrl}
                      onApplyTemplate={(template) => {
                        setCanvasElementos(template.elementos);
                        setCanvasFondoColor(template.fondoColor);
                        setCanvasFondoImagenUrl(template.fondoImagenUrl ?? '');
                        setCanvasHasChanges(true);
                      }}
                    />
                  </div>}
                </details>
              </div>

              <div className="mt-4">
                <details className="group">
                  <summary className="cursor-pointer font-bold text-base flex items-center gap-2 list-none select-none">
                    <span className="group-open:rotate-90 transition-transform">▶</span>
                    Catálogo de Decoración — <span className="text-primary font-semibold">{currentZona?.nombre ?? 'Zona'}</span>
                  </summary>
                  <div className="mt-4">
                    {/* Zone bar */}
                    <div className="flex items-center gap-2 flex-wrap mb-4 p-3 bg-white/80 rounded-2xl border border-slate-100">
                      <div className="flex items-center gap-1 text-xs font-black uppercase tracking-widest text-slate-400 mr-2">
                        <Layers className="w-4 h-4" /> Zona:
                      </div>
                      {zonasDiseno.map(zona => (
                        <div key={zona.id} className="flex items-center gap-0.5">
                          <Button
                            type="button"
                            variant={selectedZonaId === zona.id ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setSelectedZonaId(zona.id)}
                            className={cn('rounded-xl gap-1.5 transition-all', selectedZonaId === zona.id ? 'shadow-lg shadow-primary/20' : '')}
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            {zona.nombre}
                            {(decoracionData.itemsDecoracion || []).filter(i => i.zona === zona.id).length > 0 && (
                              <Badge variant="secondary" className="ml-1 text-[10px] h-4 px-1.5 rounded-full">
                                {(decoracionData.itemsDecoracion || []).filter(i => i.zona === zona.id).length}
                              </Badge>
                            )}
                          </Button>
                          {zonasDiseno.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 rounded-lg text-slate-300 hover:text-destructive ml-0.5" onClick={() => handleDeleteZona(zona.id)}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      ))}
                      <Button type="button" variant="outline" size="sm" onClick={() => setIsNuevaZonaOpen(true)} className="rounded-xl gap-1.5 border-dashed border-primary/40 text-primary hover:bg-primary/5">
                        <PlusCircle className="w-3.5 h-3.5" /> Nueva Zona
                      </Button>
                    </div>
                    {/* Items in current zone */}
                    {(decoracionData.itemsDecoracion || []).filter(i => i.zona === currentZona?.id).length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {(decoracionData.itemsDecoracion || []).filter(i => i.zona === currentZona?.id).map(item => (
                          <div key={item.id} className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                            <span className="font-semibold text-slate-700">{item.nombre}</span>
                            <span className="text-slate-400">x{item.cantidad}</span>
                            <button type="button" onClick={() => handleDeleteDecoItem(item.id)} className="text-slate-300 hover:text-destructive transition-colors"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Catalog grid */}
                    <div className="p-3 rounded-2xl border border-dashed border-violet-300 bg-violet-50/50 mb-4">
                      <Button type="button" variant="outline" size="sm" className="w-full rounded-xl gap-1.5 border-violet-300 text-violet-700 hover:bg-violet-50 text-xs" onClick={() => openDecoItemModal('Personalizado', '', currentZona?.id)}>
                        <PlusCircle className="w-3.5 h-3.5" /> Agregar elemento personalizado
                      </Button>
                    </div>
                    {/* `[&>*]:min-w-0`: las celdas de una grilla no se encogen
                        por debajo del ancho de su contenido, asi que los nombres
                        largos estiraban la fila y el recorte de texto no llegaba
                        a aplicarse. */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 [&>*]:min-w-0">
                      {CATALOGO_ITEMS.map(cat => {
                        const countInZone = (decoracionData.itemsDecoracion || []).filter(di => di.categoria === cat.categoria && di.zona === currentZona?.id).length;
                        return (
                          <div key={cat.categoria} className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-base">{cat.emoji}</span>
                              <h4 className="font-black text-[10px] uppercase tracking-widest text-slate-600 flex-1">{cat.categoria}</h4>
                              {countInZone > 0 && <Badge variant="default" className="text-[9px] h-4 px-1.5 rounded-full shrink-0">{countInZone}</Badge>}
                            </div>
                            <div className="space-y-1">
                              {cat.items.map(itemNombre => {
                                const ya = (decoracionData.itemsDecoracion || []).some(di => di.nombre === itemNombre && di.zona === currentZona?.id);
                                return (
                                  <button
                                    key={itemNombre}
                                    type="button"
                                    onClick={() => !ya && openDecoItemModal(cat.categoria, itemNombre, currentZona?.id)}
                                    className={cn(
                                      'w-full p-2 rounded-xl text-left text-xs font-medium transition-all duration-150 flex items-center gap-2',
                                      ya ? 'bg-violet-50 text-violet-700 cursor-default border border-violet-200' : 'bg-slate-50 text-slate-700 hover:bg-violet-50 hover:text-violet-700 cursor-pointer border border-transparent hover:border-violet-200'
                                    )}
                                  >
                                    {ya ? <CheckSquare className="w-3.5 h-3.5 shrink-0 text-violet-500" /> : <PlusCircle className="w-3.5 h-3.5 shrink-0 text-slate-300" />}
                                    <span className="truncate">{itemNombre}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              </div>

              {/* Properties bar for selected element */}
              {selectedCanvasId !== null && selectedCanvasEl && (
                <Card className="border-none shadow-sm rounded-2xl bg-white/90">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-black uppercase tracking-widest text-slate-500">Elemento seleccionado:</span>
                      <Badge variant="secondary" className="rounded-full capitalize">{selectedCanvasEl.tipo}</Badge>

                      <Button type="button" variant="outline" size="sm" onClick={handleBringToFront} className="rounded-xl h-8 text-xs gap-1" title="Traer al frente">
                        <ChevronsUp className="w-3.5 h-3.5" /> Al frente
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={handleMoveForward} className="rounded-xl h-8 text-xs gap-1" title="Avanzar una capa">
                        <ChevronUp className="w-3.5 h-3.5" /> Subir capa
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={handleMoveBack} className="rounded-xl h-8 text-xs gap-1" title="Retroceder una capa">
                        <ChevronDown className="w-3.5 h-3.5" /> Bajar capa
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={handleSendToBack} className="rounded-xl h-8 text-xs gap-1" title="Enviar al fondo">
                        <ChevronsDown className="w-3.5 h-3.5" /> Al fondo
                      </Button>
                    </div>

                    <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-slate-500">Escala ({(selectedCanvasEl.escala ?? 1).toFixed(1)}x)</label>
                        <input
                          type="range"
                          min={0.2}
                          max={5}
                          step={0.1}
                          value={selectedCanvasEl.escala ?? 1}
                          onChange={e => handleUpdateSelectedElProp('escala', Number(e.target.value))}
                          className="w-full h-2 accent-primary"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs text-slate-500">Opacidad ({Math.round((selectedCanvasEl.opacity ?? 1) * 100)}%)</label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={Math.round((selectedCanvasEl.opacity ?? 1) * 100)}
                          onChange={e => handleUpdateSelectedElProp('opacity', Number(e.target.value) / 100)}
                          className="w-full h-2 accent-primary"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs text-slate-500">Etiqueta</label>
                        <input
                          type="text"
                          value={selectedCanvasEl.etiqueta ?? ''}
                          onChange={e => handleUpdateSelectedElProp('etiqueta', e.target.value)}
                          className="w-full h-9 rounded-lg border border-slate-200 px-3 text-sm"
                          placeholder="Ej: Mesa principal"
                        />
                      </div>

                      {!isSelectedCanvasImage && Array.from({ length: selectedCanvasColoresLength }).map((_, idx) => (
                        <div key={`svg-color-${idx}`} className="space-y-1">
                          <label className="text-xs text-slate-500">{idx === 0 ? 'Color principal' : idx === 1 ? 'Color secundario' : `Color ${idx + 1}`}</label>
                          <input
                            type="color"
                            value={getSelectedCanvasColor(idx)}
                            onChange={e => handleUpdateSelectedElColor(idx, e.target.value)}
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white p-1 cursor-pointer"
                          />
                        </div>
                      ))}

                      {isSelectedCanvasImage && (
                        <>
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Tinte</label>
                            <input
                              type="color"
                              value={selectedCanvasEl.tintColor ?? '#ffffff'}
                              onChange={e => handleUpdateSelectedElProp('tintColor', e.target.value)}
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white p-1 cursor-pointer"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Intensidad tinte ({Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}%)</label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}
                              onChange={e => handleUpdateSelectedElProp('tintOpacity', Number(e.target.value) / 100)}
                              className="w-full h-2 accent-primary"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div className="mt-4 flex justify-end">
                      <Button type="button" variant="destructive" size="sm" onClick={handleDeleteSelected} className="rounded-xl h-8 text-xs gap-1">
                        <Trash2 className="w-3.5 h-3.5" /> Eliminar
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* RIGHT: Properties / Zone panel */}
            <div className="w-52 flex-shrink-0 hidden md:block">
              <Card className="border-none shadow-xl rounded-[2rem] bg-white/80 backdrop-blur-md sticky top-4">
                {selectedCanvasEl ? (
                  <>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="font-headline text-sm flex items-center gap-2">
                        <Palette className="w-4 h-4 text-primary" /> Propiedades
                      </CardTitle>
                      <Badge variant="secondary" className="rounded-full capitalize w-fit text-xs">{selectedCanvasEl.tipo}</Badge>
                    </CardHeader>
                    <CardContent className="p-4 pt-2 space-y-4 overflow-y-auto max-h-[620px]">
                      {/* Color pickers for SVG elements / tint for image elements */}
                      {!isSelectedCanvasImage && Array.from({ length: selectedCanvasColoresLength }).map((_, idx) => (
                        <DecoColorPicker
                          key={idx}
                          label={idx === 0 ? 'Color principal' : idx === 1 ? 'Color secundario' : `Color ${idx + 1}`}
                          value={getSelectedCanvasColor(idx)}
                          onChange={(color) => handleUpdateSelectedElColor(idx, color)}
                          paletteColors={paletaColoresArray.filter(Boolean)}
                        />
                      ))}
                      {isSelectedCanvasImage && (
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Tinte de color</label>
                            <input
                              type="color"
                              value={selectedCanvasEl.tintColor ?? '#ffffff'}
                              onChange={e => handleUpdateSelectedElProp('tintColor', e.target.value)}
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white p-1 cursor-pointer"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-slate-500">Intensidad tinte ({Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}%)</label>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={Math.round((selectedCanvasEl.tintOpacity ?? 0) * 100)}
                              onChange={e => handleUpdateSelectedElProp('tintOpacity', Number(e.target.value) / 100)}
                              className="w-full h-2 accent-primary"
                            />
                          </div>
                        </div>
                      )}
                      {/* Zone assignment */}
                      <div className="border-t border-slate-100 pt-3">
                        <DecoZonaPanel
                          selectedElement={selectedCanvasEl}
                          onChangeZona={handleUpdateSelectedElZona}
                          hiddenZones={canvasHiddenZones}
                          onToggleZoneVisibility={handleZoneToggle}
                        />
                      </div>
                      <div className="border-t border-slate-100 pt-3 space-y-3">
                        <div className="space-y-1">
                          <label className="text-xs text-slate-500">Escala ({(selectedCanvasEl.escala ?? 1).toFixed(1)}x)</label>
                          <input
                            type="range" min={0.2} max={5} step={0.1}
                            value={selectedCanvasEl.escala ?? 1}
                            onChange={e => handleUpdateSelectedElProp('escala', Number(e.target.value))}
                            className="w-full h-2 accent-primary"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-slate-500">Rotación ({Math.round(selectedCanvasEl.rotacion ?? 0)}°)</label>
                          <input
                            type="range" min={0} max={360} step={1}
                            value={selectedCanvasEl.rotacion ?? 0}
                            onChange={e => handleUpdateSelectedElProp('rotacion', Number(e.target.value))}
                            className="w-full h-2 accent-primary"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-slate-500">Opacidad ({Math.round((selectedCanvasEl.opacity ?? 1) * 100)}%)</label>
                          <input
                            type="range" min={0.1} max={1} step={0.05}
                            value={selectedCanvasEl.opacity ?? 1}
                            onChange={e => handleUpdateSelectedElProp('opacity', Number(e.target.value))}
                            className="w-full h-2 accent-primary"
                          />
                        </div>
                        {/* Layer controls */}
                        <div className="border-t border-slate-100 pt-3">
                          <p className="text-xs text-slate-500 mb-2">Orden de capas (z-index: {selectedCanvasEl.zIndex ?? 1})</p>
                          <div className="grid grid-cols-2 gap-1">
                            <Button type="button" variant="outline" size="sm" onClick={handleBringToFront} className="rounded-lg h-7 text-[10px] gap-0.5">
                              <ChevronsUp className="w-3 h-3" /> Al frente
                            </Button>
                            <Button type="button" variant="outline" size="sm" onClick={handleMoveForward} className="rounded-lg h-7 text-[10px] gap-0.5">
                              <ChevronUp className="w-3 h-3" /> Subir
                            </Button>
                            <Button type="button" variant="outline" size="sm" onClick={handleMoveBack} className="rounded-lg h-7 text-[10px] gap-0.5">
                              <ChevronDown className="w-3 h-3" /> Bajar
                            </Button>
                            <Button type="button" variant="outline" size="sm" onClick={handleSendToBack} className="rounded-lg h-7 text-[10px] gap-0.5">
                              <ChevronsDown className="w-3 h-3" /> Al fondo
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </>
                ) : (
                  <>
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="font-headline text-sm flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-primary" /> Zonas
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <DecoZonaPanel
                        selectedElement={null}
                        onChangeZona={handleUpdateSelectedElZona}
                        hiddenZones={canvasHiddenZones}
                        onToggleZoneVisibility={handleZoneToggle}
                      />
                      <p className="text-xs text-slate-400 text-center mt-4 leading-snug">
                        Seleccioná un elemento del canvas para ver sus propiedades
                      </p>
                    </CardContent>
                  </>
                )}
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog para ampliar imagen generada con IA */}
      <Dialog open={!!selectedAiImage} onOpenChange={open => !open && setSelectedAiImage(null)}>
        <DialogContent className="max-w-4xl rounded-3xl p-3 border-none bg-slate-950 shadow-2xl">
          <DialogHeader className="p-4 pb-2 text-white">
            <DialogTitle className="font-headline text-lg text-slate-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-400" />
              Vista del Salón Decorado con IA
            </DialogTitle>
          </DialogHeader>
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden mt-1">
            {selectedAiImage && (
              <NextImage
                src={selectedAiImage}
                alt="Salón decorado IA ampliado"
                layout="fill"
                objectFit="contain"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ChecklistAddForm({ onAdd, zonas }: { onAdd: (item: string, zona: string) => void; zonas: { id: string; nombre: string }[] }) {
  const [item, setItem] = React.useState('');
  const validZonas = React.useMemo(() => zonas.filter(z => z.id && z.id.trim() !== ''), [zonas]);
  const [zona, setZona] = React.useState(validZonas[0]?.id || 'zona_principal');
  React.useEffect(() => {
    if (!validZonas.some(z => z.id === zona)) {
      setZona(validZonas[0]?.id || 'zona_principal');
    }
  }, [validZonas, zona]);
  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <Input value={item} onChange={e => setItem(e.target.value)} placeholder="Nuevo item del checklist..." className="rounded-xl h-11 bg-slate-50 border-none flex-1 text-slate-900"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (item.trim()) { onAdd(item, zona); setItem(''); } } }} />
      <Select value={zona} onValueChange={setZona}>
        <SelectTrigger className="rounded-xl h-11 bg-slate-50 border-none w-full sm:w-44 text-slate-900"><SelectValue /></SelectTrigger>
        <SelectContent className="rounded-2xl border-none shadow-2xl">
          {validZonas.map(z => <SelectItem key={z.id} value={z.id}>{z.nombre}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button type="button" onClick={() => { if (item.trim()) { onAdd(item, zona); setItem(''); } }} disabled={!item.trim()} className="rounded-xl h-11 px-6 shadow-lg shadow-primary/20">
        <PlusCircle className="w-4 h-4 mr-2" /> Añadir
      </Button>
    </div>
  );
}

function DecoracionPageWrapperInner() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-[400px]"><Loader2 className="w-12 h-12 animate-spin text-primary" /></div>}>
      <DecoracionYDisenoEventoContent />
    </Suspense>
  );
}




export default function DecoracionPageWrapper() {
  return (
    <__AkSuspense fallback={<div className="p-8 text-center text-sm text-slate-500">Cargando…</div>}>
      <__AkTabHostShell
        queryKey="subtab"
        tabs={[{"id":"decoracion","label":"Decoración y salón"},{"id":"pdf","label":"Imprimir / PDF"}]}
        renderDefault={() => <DecoracionPageWrapperInner />}
        renderTab={(tab) => { if (tab === 'pdf') return <__AkPanel1 />; return null; }}
      />
    </__AkSuspense>
  );
}
