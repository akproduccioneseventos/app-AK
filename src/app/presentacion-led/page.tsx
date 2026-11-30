'use client';
import { AK_WHATSAPP_PARA_MOSTRAR } from '@/lib/public-contact';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Loader2,
  DollarSign,
  Users,
  X,
  SlidersHorizontal,
  Sparkles,
  Mic,
  MicOff,
  Send,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getServiciosEmpresaPublicos } from '@/app/actions/servicios-empresa';
import { getCompanyInfoPublica, getInvoiceTemplateSettings, getBudgetDisplaySettings } from '@/app/actions/settings';
import { getMenusPublicos } from '@/app/actions/menus-catering';
import { getCatalogoFotos } from '@/app/actions/catalogo-fotos';
import { getGaleriaItems } from '@/app/actions/galeria';
import { getPresentacionLedSettings } from '@/app/actions/contenido-publico';
import { interpretarPedidoPresentacionIA } from '@/app/actions/presentacion-ia';
import { DEFAULT_PRESENTACION_LED_SETTINGS } from '@/lib/public-content-defaults';
import type { FullMenu, MenuItem } from '@/types/catering';
import type { CatalogoFoto } from '@/types/catalogo';
import type { GaleriaFoto } from '@/types/galeria';
import type { PresentacionLedSettings } from '@/types/contenido-publico';
import { cn } from '@/lib/utils';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';

// Slide components
import { PortadaSlide } from './slides/portada-slide';
import { BeneficiosSlide } from './slides/beneficios-slide';
import { DatosEventoSlide } from './slides/datos-evento-slide';
import { SalonSlide } from './slides/salon-slide';
import { EquipoSlide } from './slides/equipo-slide';
import { CategoriaServiciosSlide } from './slides/categoria-servicios-slide';
import { EntradaSlide } from './slides/entradas-slide';
import { MenuAdolescenteSlide } from './slides/menu-adolescente-slide';
import { MenuAdultoSlide } from './slides/menu-adulto-slide';
import { RegalosSlide } from './slides/regalos-slide';
import { TestimoniosSlide } from './slides/testimonios-slide';
import { EmpresasSlide } from './slides/empresas-slide';
import { CierreSlide } from './slides/cierre-slide';
import { PlanPagosSlide } from './slides/plan-pagos-slide';
import { GaleriaLightboxModal } from './components/galeria-lightbox-modal';

// Types
import type { PageData, ClientData, CategoriaServicio, ResourceSummary } from './lib/tipos';
import { calcularTotalServicioLed } from './lib/calculos';
import { DEFAULT_BOOKING_DEPOSIT_AMOUNT } from '@/lib/budget/formal-budget';

const DEFAULT_PAGE_DATA: PageData = {
  companyInfo: {
    companyName: 'AK Producciones',
    companyAddress: 'Salto, Uruguay',
    companyTaxId: '',
    companyContact: AK_WHATSAPP_PARA_MOSTRAR,
    defaultDocumentNotes: '',
    invoiceCustomFooter: '',
  },
  logoUrl: null,
  servicios: [],
  valuePropositions: [
    'Asesoramiento integral y personalizado',
    'Sonido e iluminación de última generación',
    'Gastronomía de excelencia con opciones a medida',
    'Fotografía y video profesional para recordar cada momento',
  ],
  mostrarPrecios: true,
  menus: [],
};


// ---- Slide variants & transition ----

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? '100%' : '-100%',
    opacity: 1,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction < 0 ? '100%' : '-100%',
    opacity: 0,
  }),
};

const transition = {
  type: 'tween' as const,
  ease: 'easeInOut',
  duration: 0.12,
};
const NEXT_SLIDE_OFFSET = 1;
const SKIP_TEEN_MENU_OFFSET = 2;
const MAIN_DISHES_PER_PERSON = 1;
/** Event duration (hours) from which 2 entradas are required instead of 1 */
const ENTRADA_DUAL_DURATION_THRESHOLD = 4;
// Fixed slides: portada(0), beneficios(1), datos(2), salon(3), equipo(4)
const SALON_SLIDE_INDEX = 3;
const DYNAMIC_START = 5; // = FIXED_SLIDES_START

// ---- Helpers ----

function isSafeImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url) || url.startsWith('/') || /^data:image\//i.test(url);
}

function groupServicesByCategory(servicios: PageData['servicios']): CategoriaServicio[] {
  const map = new Map<string, CategoriaServicio>();
  for (const s of servicios) {
    const cat = s.categoria || 'Otros servicios';
    // Skip gifts — they go on the regalos slide
    if (cat === 'Regalo exclusivo') continue;
    if (!map.has(cat)) {
      map.set(cat, { nombre: cat, servicios: [] });
    }
    map.get(cat)!.servicios.push(s);
  }
  return Array.from(map.values());
}

function normalizeCategory(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function sortCategoriesByFlow(categorias: CategoriaServicio[]): CategoriaServicio[] {
  const getPriority = (nombre: string): number => {
    const n = normalizeCategory(nombre);
    if (n.includes('discoteca') || n.includes('sonido') || n.includes('iluminacion')) return 1;
    if (n.includes('foto') || n.includes('video') || n.includes('audiovisual')) return 2;
    if (n.includes('decoracion') || n.includes('ambientacion')) return 3;
    if (n.includes('entretenimiento') || n.includes('animacion') || n.includes('robot')) return 4;
    return 10;
  };

  return [...categorias].sort((a, b) => {
    const pa = getPriority(a.nombre);
    const pb = getPriority(b.nombre);
    if (pa !== pb) return pa - pb;
    return a.nombre.localeCompare(b.nombre);
  });
}

function isMenuCategory(categoria: CategoriaServicio): boolean {
  return normalizeCategory(categoria.nombre).includes('menu');
}

// ---- Slide index constants ----
const FIXED_SLIDES_START = 5; // portada(0), beneficios(1), datos evento(2), salon(3), equipo(4)

// ---- Main Component ----

export default function PresentacionLedPage() {
  const router = useRouter();
  const [data, setData] = useState<PageData>(DEFAULT_PAGE_DATA);
  const [catalogoFotos, setCatalogoFotos] = useState<CatalogoFoto[]>([]);
  const [galeriaFotos, setGaleriaFotos] = useState<GaleriaFoto[]>([]);
  const [bookingDepositAmount, setBookingDepositAmount] = useState<number>(DEFAULT_BOOKING_DEPOSIT_AMOUNT);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null);
  const [selectedTeenMenuId, setSelectedTeenMenuId] = useState<string | null>(null);
  const [selectedEntradasIds, setSelectedEntradasIds] = useState<string[]>([]);
  // entradasCount is derived from duration (1 if < ENTRADA_DUAL_DURATION_THRESHOLD hours, 2 otherwise)
  const [presentacionSettings, setPresentacionSettings] = useState<PresentacionLedSettings>(DEFAULT_PRESENTACION_LED_SETTINGS);
  const [clientData, setClientData] = useState<ClientData>({
    nombre: '', fechaEvento: '', tipoFiesta: '', cantidadInvitados: '', invitadosAdultos: '', invitadosAdolescentes: '', duracionHoras: '', tieneSalon: undefined, salon: '',
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryCategoria, setGalleryCategoria] = useState('');
  const [serviceGalleryFotos, setServiceGalleryFotos] = useState<GaleriaFoto[] | null>(null);
  const [showBudgetPanel, setShowBudgetPanel] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [iaOpen, setIaOpen] = useState(false);
  const [iaFrase, setIaFrase] = useState('');
  const [iaLoading, setIaLoading] = useState(false);
  const [iaError, setIaError] = useState<string | null>(null);
  const [iaOpciones, setIaOpciones] = useState<Array<{ id: string; nombre: string }>>([]);
  const [iaPendingAccion, setIaPendingAccion] = useState<'agregar' | 'sacar'>('agregar');
  const [iaFeedback, setIaFeedback] = useState<{ texto: string; deshacer: () => void } | null>(null);
  const [iaListening, setIaListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const speechRecognitionRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const hydratedRef = useRef(false);
  const pendingSlideRestoreRef = useRef<number | null>(null);

  // Sincroniza cantidad de invitados cuando se ajusta rápido o desde IA
  useEffect(() => {
    const adultos = Number(clientData.invitadosAdultos) || 0;
    const adolescentes = Number(clientData.invitadosAdolescentes) || 0;
    const total = adultos + adolescentes;
    if (total > 0 && clientData.cantidadInvitados !== String(total)) {
      setClientData(prev => ({ ...prev, cantidadInvitados: String(total) }));
    }
  }, [clientData.invitadosAdultos, clientData.invitadosAdolescentes]);

  // Si se elige Club Uruguay, se pone tieneSalon: false para no sumar salón externo encima
  useEffect(() => {
    if (clientData.salon?.toLowerCase().includes('club uruguay') && clientData.tieneSalon !== false) {
      setClientData(prev => ({ ...prev, tieneSalon: false }));
    }
  }, [clientData.salon, clientData.tieneSalon]);

  // Hydrate state from sessionStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined' || hydratedRef.current) return;
    try {
      const clientDataRaw = sessionStorage.getItem('presentacion_cliente_data');
      if (clientDataRaw) {
        const parsed = JSON.parse(clientDataRaw);
        if (parsed && typeof parsed === 'object') {
          setClientData(prev => ({ ...prev, ...parsed }));
        }
      }

      const serviciosRaw = sessionStorage.getItem('presentacion_servicios_seleccionados');
      if (serviciosRaw) {
        const parsed = JSON.parse(serviciosRaw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(id => typeof id === 'string' && /^[\w-]+$/.test(id));
          if (valid.length > 0) setSelectedServices(valid);
        }
      }

      const entradasRaw = sessionStorage.getItem('presentacion_entradas_seleccionadas');
      if (entradasRaw) {
        const parsed = JSON.parse(entradasRaw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(id => typeof id === 'string' && /^[\w-]+$/.test(id));
          if (valid.length > 0) setSelectedEntradasIds(valid);
        }
      }

      const menuSel = sessionStorage.getItem('presentacion_menu_seleccionado');
      if (menuSel && /^[\w-]+$/.test(menuSel)) {
        setSelectedMenuId(menuSel);
      }

      const teenMenuSel = sessionStorage.getItem('presentacion_menu_adolescente');
      if (teenMenuSel && /^[\w-]+$/.test(teenMenuSel)) {
        setSelectedTeenMenuId(teenMenuSel);
      }

      const menuEntradasRaw = sessionStorage.getItem('presentacion_menu_entradas');
      if (menuEntradasRaw === '2') {
        setClientData(prev => ({
          ...prev,
          duracionHoras: prev.duracionHoras ? prev.duracionHoras : String(ENTRADA_DUAL_DURATION_THRESHOLD)
        }));
      }

      const desdeLed = sessionStorage.getItem('desde_presentacion_led');
      const slideRegreso = sessionStorage.getItem('presentacion_slide_regreso');
      const slideActual = sessionStorage.getItem('presentacion_slide_actual');
      const targetSlideStr = desdeLed === 'true' && slideRegreso != null ? slideRegreso : slideActual;
      if (targetSlideStr != null) {
        const parsedSlide = parseInt(targetSlideStr, 10);
        if (!isNaN(parsedSlide)) {
          pendingSlideRestoreRef.current = parsedSlide;
        }
      }

      sessionStorage.removeItem('desde_presentacion_led');
      sessionStorage.removeItem('presentacion_slide_regreso');
    } catch {
      // ignore storage errors
    }
    hydratedRef.current = true;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [servicios, companyInfo, invoiceSettings, budgetSettings, menus, catalogoData, galeriaData, ledSettings] = await Promise.all([
        getServiciosEmpresaPublicos(),
        getCompanyInfoPublica(),
        getInvoiceTemplateSettings(),
        getBudgetDisplaySettings(),
        getMenusPublicos().catch(() => [] as FullMenu[]),
        getCatalogoFotos().catch(() => [] as CatalogoFoto[]),
        getGaleriaItems().catch(() => ({ fotos: [], videos: [] })),
        getPresentacionLedSettings(),
      ]);
      setData({
        companyInfo,
        logoUrl: invoiceSettings.logoUrl || null,
        servicios: servicios.filter(s => s.tipoItem === 'Servicio' || !s.tipoItem),
        valuePropositions: budgetSettings.valuePropositions || [],
        mostrarPrecios: budgetSettings.showPriceBreakdown ?? true,
        menus,
      });
      setCatalogoFotos(catalogoData);
      setGaleriaFotos(Array.isArray(galeriaData?.fotos) ? galeriaData.fotos : []);
      setPresentacionSettings(ledSettings);
      const deposit = Number(budgetSettings?.bookingDepositAmount);
      setBookingDepositAmount(
        Number.isFinite(deposit) && deposit >= 0 ? deposit : DEFAULT_BOOKING_DEPOSIT_AMOUNT,
      );
      setLoadError(null);
    } catch (e) {
      // Este catalogo se usa en el salon, con el cliente al lado y con la senal
      // que haya. Sin este aviso, si una carga fallaba la pantalla quedaba en
      // blanco para siempre y no habia forma de saber si esperar o reintentar.
      console.error('[presentacion-led] no se pudo cargar la presentacion', e);
      setLoadError('No pudimos cargar la presentacion. Revisa la senal y proba de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setTimeout(() => {
      setLoading((prev) => {
        if (prev) {
          setLoadError((err) => err || 'La carga tardó más de lo esperado. Revisá la señal y reintentá.');
          return false;
        }
        return prev;
      });
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [load]);

  // Reintento automatico cada 10 segundos si falló la carga o no hay datos
  useEffect(() => {
    if (!loadError || (data && data.servicios && data.servicios.length > 0)) return;
    const interval = setInterval(() => {
      load();
    }, 10000);
    return () => clearInterval(interval);
  }, [loadError, data, load]);

  // Derive category groups from servicios
  const categorias = useMemo<CategoriaServicio[]>(() => {
    if (!data) return [];
    const grouped = groupServicesByCategory(data.servicios);
    const menuCategories = grouped.filter(isMenuCategory);
    const ordered = sortCategoriesByFlow(grouped.filter((c) => !isMenuCategory(c)));
    return [...menuCategories, ...ordered];
  }, [data]);

  const adultMenuOptions = useMemo<FullMenu[]>(() => {
    if (!data) return [];
    const seen = new Set<string>();
    return data.menus
      .filter((menu) => menu.estadoPublicacion !== 'borrador')
      .flatMap(menu => menu.items
        .filter(item => item.type === 'Plato Principal' && Number(item.suggestedSellingPrice) > 0 && !seen.has(item.id))
        .map(item => {
          seen.add(item.id);
          return {
            id: item.id,
            name: item.name,
            description: item.notes || '',
            imageUrl: item.imageUrl,
            featured: item.isFeatured || menu.featured,
            items: [item],
          };
        }));
  }, [data]);
  const selectedMenu = useMemo(
    () => adultMenuOptions.find((menu) => menu.id === selectedMenuId) ?? null,
    [adultMenuOptions, selectedMenuId],
  );
  const adolescentMenuOptions = useMemo(() => {
    if (!data) return [] as MenuItem[];
    const seen = new Set<string>();
    const result: MenuItem[] = [];
    for (const menu of data.menus) {
      if (menu.estadoPublicacion === 'borrador') continue;
      for (const item of menu.items) {
        if (
          (item.type === 'Menú Infantil/Adolescente' || item.type === 'Menú Infantil') &&
          Number(item.suggestedSellingPrice) > 0 &&
          !seen.has(item.id)
        ) {
          seen.add(item.id);
          result.push(item);
        }
      }
    }
    return result;
  }, [data]);
  const adolescentCount = Number(clientData.invitadosAdolescentes || '0');

  // Collect entrada items from all menus before calculating the live total.
  const todasLasEntradas = useMemo<MenuItem[]>(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const result: MenuItem[] = [];
    for (const menu of data.menus) {
      if (menu.estadoPublicacion === 'borrador') continue;
      for (const item of menu.items) {
        if (item.type === 'Entrada' && Number(item.suggestedSellingPrice) > 0 && !seen.has(item.id)) {
          seen.add(item.id);
          result.push(item);
        }
      }
    }
    return result;
  }, [data]);

  /**
   * Precio por persona de un menu: la suma de lo que sale cada plato.
   *
   * Se usa el precio de venta sugerido de cada plato. Si un plato no lo tiene
   * cargado, se cae a su costo, que es preferible a contarlo como cero: un plato
   * en cero baja el total y el numero que ve el cliente queda por debajo del real.
   */
  const precioPorPersonaDeMenu = (platos: MenuItem[] | undefined) =>
    (platos ?? []).reduce(
      (suma, plato) => suma + (Number(plato.suggestedSellingPrice) || Number(plato.totalDishCost) || 0),
      0,
    );
  const requireTeenMenu = adolescentCount > 0 && adolescentMenuOptions.length > 0;

  /**
   * El total que se le muestra al cliente en la tablet.
   *
   * Antes sumaba unicamente los servicios. El menu se elegia en pantalla, se veia
   * elegido, y su precio no entraba nunca: el numero que leia el cliente quedaba
   * por debajo del real y habia que corregirselo para arriba en la cara, que es la
   * peor forma de perder una venta.
   *
   * Ahora suma los servicios con su metodo real, las entradas para todos los invitados,
   * el menu de adultos por cada adulto y el menu adolescente por cada adolescente.
   */
  const totalEstimadoConMenu = useMemo(() => {
    const adultos = Math.max(0, Number(clientData.invitadosAdultos || '0'));
    const adolescentes = Math.max(0, Number(clientData.invitadosAdolescentes || '0'));
    const servicios = selectedServices.reduce((acc, id) => {
      const srv = data?.servicios.find(s => s.id === id);
      return srv ? acc + calcularTotalServicioLed(srv, adultos, adolescentes) : acc;
    }, 0);

    const entradas = selectedEntradasIds.reduce((acc, id) => {
      const entrada = todasLasEntradas.find(item => item.id === id);
      return acc + precioPorPersonaDeMenu(entrada ? [entrada] : []) * (adultos + adolescentes);
    }, 0);
    const menuAdultos = precioPorPersonaDeMenu(selectedMenu?.items) * adultos;

    const platoAdolescente = adolescentMenuOptions.find(opt => opt.id === selectedTeenMenuId);
    const menuAdolescentes = precioPorPersonaDeMenu(platoAdolescente ? [platoAdolescente] : []) * adolescentCount;

    return Math.round(servicios + entradas + menuAdultos + menuAdolescentes);
  }, [
    selectedServices,
    data?.servicios,
    selectedEntradasIds,
    todasLasEntradas,
    clientData.invitadosAdultos,
    clientData.invitadosAdolescentes,
    selectedMenu,
    adolescentMenuOptions,
    selectedTeenMenuId,
    adolescentCount,
  ]);
  useEffect(() => {
    if (!selectedTeenMenuId) return;
    const stillExists = adolescentMenuOptions.some((opt) => opt.id === selectedTeenMenuId);
    if (!stillExists) {
      setSelectedTeenMenuId(null);
    }
  }, [adolescentMenuOptions, selectedTeenMenuId]);

  const dynamicSlides = useMemo<Array<{ type: 'entradas' | 'menu-adolescente' | 'menu-adulto' | 'categoria'; categoria?: CategoriaServicio }>>(() => {
    const categorySlides = categorias.filter((c) => {
      if (isMenuCategory(c)) return false;
      const n = normalizeCategory(c.nombre);
      // Hide catering/personal from category slides (handled separately in menu flow)
      if (n.includes('catering') || n.includes('gastronomia') || n.includes('personal')) return false;
      return true;
    });
    return [
      { type: 'entradas' },
      { type: 'menu-adulto' },
      { type: 'menu-adolescente' },
      ...categorySlides.map((categoria) => ({ type: 'categoria' as const, categoria })),
    ];
  }, [categorias]);

  const requiredEntradasCount: 1 | 2 = Number(clientData.duracionHoras) >= ENTRADA_DUAL_DURATION_THRESHOLD ? 2 : 1;

  const resourceSummary = useMemo<ResourceSummary>(() => {
    const adultos = Math.max(0, Number(clientData.invitadosAdultos || '0'));
    const ninos = Math.max(0, Number(clientData.invitadosAdolescentes || '0'));
    const invitados = adultos + ninos;
    const mesas = Math.max(1, Math.ceil(invitados / 10));
    const mozos = Math.max(1, Math.ceil(invitados / 10));
    const vajilla = invitados * Math.max(1, requiredEntradasCount + MAIN_DISHES_PER_PERSON);
    const manteleria = mesas;
    const requiereAsador = Boolean(
      selectedServices.some((id) => {
        const srv = data?.servicios.find((s) => s.id === id);
        const text = `${srv?.nombre || ''} ${srv?.categoria || ''}`.toLowerCase();
        return text.includes('asado') || text.includes('parrilla') || text.includes('asador');
      }) || selectedMenu?.name.toLowerCase().includes('asado') || selectedMenu?.description?.toLowerCase().includes('parrilla'),
    );
    return {
      invitadosTotales: invitados,
      mesas,
      sillas: invitados,
      vajilla,
      manteleria,
      mozos,
      requiereAsador,
    };
  }, [clientData.invitadosAdultos, clientData.invitadosAdolescentes, requiredEntradasCount, selectedServices, data?.servicios, selectedMenu]);

  const dynamicStartIndex = FIXED_SLIDES_START;
  const dynamicEndIndex = dynamicStartIndex + dynamicSlides.length;
  const regalosSlideIndex = dynamicEndIndex;
  const testimoniosSlideIndex = regalosSlideIndex + 1;
  const empresasSlideIndex = testimoniosSlideIndex + 1;
  const cierreSlideIndex = empresasSlideIndex + 1;
  const planPagosSlideIndex = cierreSlideIndex + 1;

  const totalSlides = data ? planPagosSlideIndex + 1 : 0;

  // Set total slides & apply pending slide restoration once data is loaded and totalSlides is known
  useEffect(() => {
    if (!data || totalSlides <= 0) return;
    const pending = pendingSlideRestoreRef.current;
    if (pending !== null) {
      pendingSlideRestoreRef.current = null;
      const clamped = Math.max(0, Math.min(pending, totalSlides - 1));
      setCurrentSlide(clamped);
    }
  }, [data, totalSlides]);

  // Persist changes to sessionStorage after hydration
  useEffect(() => {
    if (!hydratedRef.current || typeof window === 'undefined') return;
    try {
      if (clientData.nombre || clientData.fechaEvento || clientData.tipoFiesta) {
        sessionStorage.setItem('presentacion_cliente_data', JSON.stringify(clientData));
      }
      if (selectedServices.length > 0) {
        sessionStorage.setItem('presentacion_servicios_seleccionados', JSON.stringify(selectedServices));
      }
      if (selectedEntradasIds.length > 0) {
        sessionStorage.setItem('presentacion_entradas_seleccionadas', JSON.stringify(selectedEntradasIds));
      }
      if (selectedMenuId) {
        sessionStorage.setItem('presentacion_menu_seleccionado', selectedMenuId);
      }
      if (selectedTeenMenuId) {
        sessionStorage.setItem('presentacion_menu_adolescente', selectedTeenMenuId);
      }
      sessionStorage.setItem('presentacion_menu_entradas', String(requiredEntradasCount));
    } catch {
      // ignore storage errors
    }
  }, [clientData, selectedServices, selectedEntradasIds, selectedMenuId, selectedTeenMenuId, requiredEntradasCount]);

  const isPortadaSlide = currentSlide === 0;
  const isBeneficiosSlide = currentSlide === 1;
  const isDatosEventoSlide = currentSlide === 2;
  const isSalonSlide = currentSlide === 3;
  const isEquipoSlide = currentSlide === 4;
  const isDynamicSlide = currentSlide >= dynamicStartIndex && currentSlide < dynamicEndIndex;
  const dynamicIndex = isDynamicSlide ? currentSlide - dynamicStartIndex : -1;
  const currentDynamicSlide = isDynamicSlide ? dynamicSlides[dynamicIndex] : null;
  const categoriaSlidesCount = dynamicSlides.filter((s) => s.type === 'categoria').length;
  const categoriaIndex = currentDynamicSlide?.type === 'categoria'
    ? dynamicSlides.slice(0, dynamicIndex + 1).filter((s) => s.type === 'categoria').length - 1
    : 0;
  const currentCategoria = currentDynamicSlide?.type === 'categoria' ? currentDynamicSlide.categoria || null : null;
  const isRegalosSlide = currentSlide === regalosSlideIndex;
  const isTestimoniosSlide = currentSlide === testimoniosSlideIndex;
  const isEmpresasSlide = currentSlide === empresasSlideIndex;
  const isCierreSlide = currentSlide === cierreSlideIndex;
  const isPlanPagosSlide = currentSlide === planPagosSlideIndex;
  const canAdvanceFromDatos = Boolean(
    clientData.nombre.trim()
    && clientData.tipoFiesta
    && clientData.fechaEvento
    && Number(clientData.invitadosAdultos) > 0
    && clientData.duracionHoras !== '',
  );

  // Gallery handler — opens inline lightbox instead of navigating away
  const handleOpenGallery = useCallback((categoria: string) => {
    setServiceGalleryFotos(null);
    setGalleryCategoria(categoria);
    setGalleryOpen(true);
  }, []);

  const handleOpenServiceFotos = useCallback((servicioNombre: string, fotos: GaleriaFoto[]) => {
    setGalleryCategoria(servicioNombre);
    setServiceGalleryFotos(fotos);
    setGalleryOpen(true);
  }, []);

  const galleryFotos = useMemo(() => {
    if (!galleryCategoria) return catalogoFotos;
    const norm = galleryCategoria.toLowerCase();
    const byCategory = catalogoFotos.filter(
      (f) => f.categoriaServicio.toLowerCase() === norm,
    );
    return byCategory.length > 0 ? byCategory : catalogoFotos;
  }, [catalogoFotos, galleryCategoria]);

  const canAdvanceFromEntradas = todasLasEntradas.length === 0 || selectedEntradasIds.length >= requiredEntradasCount;

  const canAdvanceFromTeenMenu = !requireTeenMenu || !!selectedTeenMenuId;
  const nextDisabled = false; // Free navigation — vendor can move to any slide at any time

  const getSlideLabel = () => {
    if (isPortadaSlide) return 'Portada';
    if (isBeneficiosSlide) return '¿Por qué elegirnos?';
    if (isDatosEventoSlide) return 'Datos del Evento';
    if (isSalonSlide) return 'Nuestro Salón';
    if (isEquipoSlide) return 'Hay Equipo';
    if (currentDynamicSlide?.type === 'entradas') return 'Entradas';
    if (currentDynamicSlide?.type === 'menu-adolescente') return 'Menú adolescente';
    if (currentDynamicSlide?.type === 'menu-adulto') return 'Menú adultos';
    if (currentDynamicSlide?.type === 'categoria') return currentCategoria?.nombre ?? 'Servicios';
    if (isRegalosSlide) return 'Regalos';
    if (isTestimoniosSlide) return 'Testimonios';
    if (isEmpresasSlide) return 'Empresas Colaboradoras';
    if (isCierreSlide) return 'Presupuesto';
    if (isPlanPagosSlide) return 'Plan de Pagos';
    return '';
  };

  const goToSlide = useCallback((next: number) => {
    if (!data) return;
    const clamped = Math.max(0, Math.min(next, totalSlides - 1));
    setDirection(next > currentSlide ? 1 : -1);
    setCurrentSlide(clamped);
    // Save current slide for gallery "back to presentation" button
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('presentacion_slide_actual', String(clamped));
    }
  }, [data, currentSlide, totalSlides]);

  const isSlideVisible = useCallback((index: number) => {
    if (index === SALON_SLIDE_INDEX && clientData.tieneSalon === true) {
      return false;
    }

    // Check if it's a dynamic slide
    if (index >= DYNAMIC_START && index < dynamicEndIndex) {
      const dynIndex = index - DYNAMIC_START;
      const slide = dynamicSlides[dynIndex];
      if (slide?.type === 'menu-adolescente' && !requireTeenMenu) {
        return false;
      }
    }

    return true;
  }, [clientData.tieneSalon, requireTeenMenu, dynamicSlides, dynamicEndIndex]);

  const goNext = useCallback(() => {
    let next = currentSlide + 1;
    while (next < totalSlides && !isSlideVisible(next)) {
      next++;
    }
    if (next < totalSlides) {
      goToSlide(next);
    }
  }, [currentSlide, totalSlides, isSlideVisible, goToSlide]);

  const goPrev = useCallback(() => {
    let prev = currentSlide - 1;
    while (prev >= 0 && !isSlideVisible(prev)) {
      prev--;
    }
    if (prev >= 0) {
      goToSlide(prev);
    }
  }, [currentSlide, isSlideVisible, goToSlide]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedServices(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine !== false);
    const hasSpeech = Boolean((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition);
    setSpeechSupported(hasSpeech);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setIaOpen(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (speechRecognitionRef.current) {
        try { speechRecognitionRef.current.stop(); } catch {}
      }
    };
  }, []);

  const aplicarServicioDesdeIA = useCallback((accion: 'agregar' | 'sacar', servicioId: string) => {
    const srv = (data?.servicios || []).find((s) => s.id === servicioId);
    if (!srv) {
      setIaError('Ese servicio no está en el catálogo.');
      return;
    }

    if (accion === 'agregar') {
      const yaEstaba = selectedServices.includes(srv.id);
      if (!yaEstaba) {
        toggleSelect(srv.id);
      }
      setIaFeedback({
        texto: `Agregado: ${srv.nombre}`,
        deshacer: () => {
          if (!yaEstaba) {
            toggleSelect(srv.id);
          }
          setIaFeedback(null);
        },
      });
    } else {
      const estaba = selectedServices.includes(srv.id);
      if (estaba) {
        toggleSelect(srv.id);
      }
      setIaFeedback({
        texto: `Quitado: ${srv.nombre}`,
        deshacer: () => {
          if (estaba) {
            toggleSelect(srv.id);
          }
          setIaFeedback(null);
        },
      });
    }
    setIaOpciones([]);
    setIaError(null);
    setIaFrase('');
  }, [data?.servicios, selectedServices, toggleSelect]);

  const handleEnviarPedidoIA = useCallback(async (fraseDirecta?: string) => {
    const texto = (fraseDirecta ?? iaFrase).trim();
    if (!texto || iaLoading) return;
    setIaLoading(true);
    setIaError(null);
    setIaOpciones([]);
    try {
      const res = await interpretarPedidoPresentacionIA({
        frase: texto,
        servicios: (data?.servicios || []).map((s) => ({
          id: s.id,
          nombre: s.nombre,
          categoria: s.categoria,
        })),
      });
      if (!res.ok) {
        setIaError(res.error || 'No pude interpretar ese pedido.');
        return;
      }
      if (res.accion === 'invitados' && res.cantidad && res.cantidad > 0) {
        const anterior = clientData.invitadosAdultos;
        setClientData((prev) => ({ ...prev, invitadosAdultos: String(res.cantidad) }));
        setIaFeedback({
          texto: `Invitados: ${res.cantidad}`,
          deshacer: () => {
            setClientData((prev) => ({ ...prev, invitadosAdultos: anterior }));
            setIaFeedback(null);
          },
        });
        setIaFrase('');
        return;
      }
      if ((res.accion === 'agregar' || res.accion === 'sacar') && res.servicioId) {
        aplicarServicioDesdeIA(res.accion, res.servicioId);
        return;
      }
      if ((res.accion === 'agregar' || res.accion === 'sacar') && res.opciones && res.opciones.length > 0) {
        setIaPendingAccion(res.accion);
        setIaOpciones(res.opciones);
        return;
      }
      setIaError('No encontré un servicio exacto para ese pedido. Probá con otro nombre.');
    } catch {
      setIaError('No se pudo consultar a la IA. Podés marcar los servicios manualmente sin problema.');
    } finally {
      setIaLoading(false);
    }
  }, [iaFrase, iaLoading, data?.servicios, clientData.invitadosAdultos, aplicarServicioDesdeIA]);

  const handleToggleMicIA = useCallback(() => {
    if (typeof window === 'undefined') return;
    const SpeechRec = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    if (!SpeechRec) return;

    if (iaListening && speechRecognitionRef.current) {
      try { speechRecognitionRef.current.stop(); } catch {}
      setIaListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'es-UY';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setIaFrase(transcript.trim());
          void handleEnviarPedidoIA(transcript.trim());
        }
      };
      rec.onerror = () => setIaListening(false);
      rec.onend = () => setIaListening(false);
      speechRecognitionRef.current = rec;
      setIaListening(true);
      rec.start();
    } catch {
      setIaListening(false);
    }
  }, [iaListening, handleEnviarPedidoIA]);

  const toggleEntrada = useCallback((id: string) => {
    setSelectedEntradasIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }, []);

  const persistAndBuildBudgetQuery = useCallback((extraParams?: Record<string, string>) => {
    let effectiveEntradasIds = selectedEntradasIds;
    if (effectiveEntradasIds.length === 0 && typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem('presentacion_entradas_seleccionadas');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          effectiveEntradasIds = parsed.filter(id => typeof id === 'string' && /^[\w-]+$/.test(id));
        }
      } catch {
        // ignore parse error
      }
    }
    const safeIds = Array.from(new Set([...selectedServices, ...effectiveEntradasIds])).filter(id => /^[\w-]+$/.test(id));
    if (safeIds.length > 0) {
      sessionStorage.setItem('presentacion_servicios_seleccionados', JSON.stringify(safeIds));
    }
    if (effectiveEntradasIds.length > 0) {
      sessionStorage.setItem('presentacion_entradas_seleccionadas', JSON.stringify(effectiveEntradasIds));
    }
    if (clientData.nombre || clientData.fechaEvento || clientData.tipoFiesta) {
      const safeClientData = {
        nombre: clientData.nombre.slice(0, 200),
        fechaEvento: clientData.fechaEvento,
        tipoFiesta: clientData.tipoFiesta.slice(0, 100),
        cantidadInvitados: clientData.cantidadInvitados,
        invitadosAdultos: clientData.invitadosAdultos,
        invitadosAdolescentes: clientData.invitadosAdolescentes,
        duracionHoras: clientData.duracionHoras,
        tieneSalon: clientData.tieneSalon,
        salon: clientData.salon.slice(0, 200),
      };
      sessionStorage.setItem('presentacion_cliente_data', JSON.stringify(safeClientData));
    }
    if (selectedMenuId && /^[\w-]+$/.test(selectedMenuId)) {
      sessionStorage.setItem('presentacion_menu_seleccionado', selectedMenuId);
    }
    sessionStorage.setItem('presentacion_menu_entradas', String(requiredEntradasCount));
    if (selectedTeenMenuId && /^[\w-]+$/.test(selectedTeenMenuId)) {
      sessionStorage.setItem('presentacion_menu_adolescente', selectedTeenMenuId);
    }
    const params = new URLSearchParams();
    if (clientData.nombre.trim()) params.set('leadName', clientData.nombre.trim());
    if (clientData.fechaEvento) params.set('fecha', clientData.fechaEvento);
    if (clientData.tipoFiesta.trim()) params.set('tipoFiesta', clientData.tipoFiesta.trim());
    if (clientData.duracionHoras) params.set('duracionHoras', clientData.duracionHoras);
    if (clientData.salon.trim()) params.set('salon', clientData.salon.trim());
    if (clientData.invitadosAdultos) params.set('adultos', clientData.invitadosAdultos);
    if (clientData.invitadosAdolescentes) params.set('ninos', clientData.invitadosAdolescentes);
    safeIds.forEach((id) => params.append('servicios', id));
    effectiveEntradasIds.forEach((id) => params.append('entradas', id));
    if (selectedMenuId && /^[\w-]+$/.test(selectedMenuId)) params.set('menuId', selectedMenuId);
    if (selectedTeenMenuId && /^[\w-]+$/.test(selectedTeenMenuId)) params.set('teenMenuId', selectedTeenMenuId);
    if (extraParams) {
      Object.entries(extraParams).forEach(([k, v]) => params.set(k, v));
    }
    return params;
  }, [selectedServices, selectedEntradasIds, clientData, selectedMenuId, selectedTeenMenuId, requiredEntradasCount]);

  const handleGenerateBudget = useCallback(() => {
    const params = persistAndBuildBudgetQuery();
    const query = params.toString();
    router.push(query ? `/presupuestos/nuevo/crear?${query}` : '/presupuestos/nuevo/crear');
  }, [persistAndBuildBudgetQuery, router]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handlePlanPagos = useCallback(() => {
    const params = persistAndBuildBudgetQuery();
    const query = params.toString();
    router.push(query ? `/presupuestos/nuevo/crear?${query}` : '/presupuestos/nuevo/crear');
  }, [persistAndBuildBudgetQuery, router]);

  const handleContrato = useCallback(() => {
    const params = persistAndBuildBudgetQuery({ doc: 'contrato' });
    router.push(`/presupuestos/nuevo/crear?${params.toString()}`);
  }, [persistAndBuildBudgetQuery, router]);

  const handleCompartirPropuesta = useCallback(() => {
    const serviciosNombres = (data?.servicios || [])
      .filter((s) => selectedServices.includes(s.id))
      .map((s) => `• ${s.nombre}`)
      .join('\n');
    const texto = [
      `¡Hola! Acá te comparto la propuesta que armamos con AK Producciones para ${clientData.tipoFiesta || 'nuestro evento'}:`,
      clientData.fechaEvento ? `📅 Fecha: ${clientData.fechaEvento}` : '',
      clientData.cantidadInvitados ? `👥 Invitados: ${clientData.cantidadInvitados}` : '',
      `💰 Total estimado: $${totalEstimadoConMenu.toLocaleString('es-UY')}`,
      serviciosNombres ? `\nServicios seleccionados:\n${serviciosNombres}` : '',
      `\nPodés revisar los detalles con el equipo de AK Producciones.`,
    ].filter(Boolean).join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      // no pasa nada si falla: el mismo texto viaja dentro del enlace de WhatsApp
      // que se abre en la linea siguiente, asi que si el portapapeles esta
      // bloqueado no se pierde nada y no hay nada que avisar.
      navigator.clipboard.writeText(texto).catch(() => {});
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(waUrl, '_blank');
  }, [clientData, data?.servicios, selectedServices, totalEstimadoConMenu]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      // no pasa nada si falla: el navegador puede negar la pantalla completa (por
      // permisos o porque la pagina esta embebida). La presentacion sigue andando
      // en la ventana y el operador no tiene nada que hacer distinto.
      containerRef.current?.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      // no pasa nada si falla: si el navegador ya salio de pantalla completa por su
      // cuenta (por ejemplo con Escape), no queda nada que cerrar.
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        return;
      }
      if (e.key === 'ArrowRight') { goNext(); }
      if (e.key === ' ') { e.preventDefault(); goNext(); }
      if (e.key === 'ArrowLeft') { goPrev(); }
      if (e.key === 'f' || e.key === 'F') { toggleFullscreen(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [goNext, goPrev, toggleFullscreen]);

  if (loading && !loadError) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 text-indigo-400 animate-spin" />
          <p className="text-white/60 text-lg">Cargando presentación...</p>
        </div>
      </div>
    );
  }

  // Antes esto devolvia una pantalla en blanco: el catalogo se usa delante del
  // cliente y quedaba sin nada, sin explicacion y sin forma de reintentar.
  if (!data) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-950 p-6">
        <div className="flex max-w-md flex-col items-center gap-5 text-center">
          <p className="text-xl font-bold text-white">
            {loadError ?? 'No pudimos cargar la presentacion.'}
          </p>
          <p className="text-white/60">
            Suele ser la senal del salon. Reintentando automaticamente cada 10 segundos...
          </p>
          <button
            type="button"
            onClick={load}
            className="min-h-12 rounded-xl bg-indigo-500 px-8 text-base font-bold text-white flex items-center justify-center gap-2 hover:bg-indigo-600 transition"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            Reintentar ahora
          </button>
        </div>
      </div>
    );
  }

  const menuOptions = adultMenuOptions.map(menu => ({ id: menu.id, name: menu.name }));

  return (
    <div
      ref={containerRef}
      className="relative flex h-[100dvh] flex-col bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 overflow-hidden select-none"
    >
      {/* Decorative background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-emerald-600/20 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-64 w-64 rounded-full bg-purple-600/10 blur-3xl" />
      </div>

      {/* Top bar */}
      <header className="relative z-20 shrink-0 flex items-center justify-between px-4 sm:px-6 py-3">
        <div className="flex items-center gap-2">
          {isSafeImageUrl(data.logoUrl) ? (
            <Image src={data.logoUrl} alt="Logo" width={160} height={40} className="h-9 sm:h-10 w-auto object-contain" unoptimized />
          ) : (
            <span className="text-white font-bold text-lg">{data.companyInfo.companyName || 'AK Producciones'}</span>
          )}
        </div>

        {/* Progress bar */}
        {totalSlides > 1 && (
          <div className="flex-1 mx-4 sm:mx-8 max-w-md">
            <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${(currentSlide / (totalSlides - 1)) * 100}%` }}
              />
            </div>
            <p className="text-white/40 text-xs mt-1 text-center truncate">
              {getSlideLabel()}
            </p>
          </div>
        )}

        <div className="flex items-center gap-2 sm:gap-3">
          <Button
            variant="ghost"
            onClick={() => goToSlide(SALON_SLIDE_INDEX)}
            className="text-amber-300 hover:text-amber-200 hover:bg-amber-400/10 border border-amber-400/20 h-9 px-3 text-xs rounded-lg font-bold"
          >
            🏛️ Salón Club Uruguay
          </Button>
          <BotonComoFunciona clave="reunion-led" variant="dark" />
          {isOnline && (
            <Button
              type="button"
              variant="ghost"
              data-testid="btn-pedile-a-la-ia"
              onClick={() => setIaOpen((v) => !v)}
              className="text-indigo-200 hover:text-white hover:bg-indigo-500/20 border border-indigo-400/30 bg-indigo-500/15 h-9 px-3 text-xs rounded-lg font-bold gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Pedile a la IA
            </Button>
          )}
          <Button
            variant="ghost"
            asChild
            className="text-white/60 hover:text-white hover:bg-white/10 border border-white/10 h-9 px-3 text-xs rounded-lg font-semibold hidden sm:inline-flex"
          >
            <a href="/marketing/demo-tecnologia">
              Demo Comercial
            </a>
          </Button>
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-colors"
            title={isFullscreen ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)'}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Slides */}
      <main data-testid="presentacion-slide-stage" className="relative flex-1 min-h-0 overflow-hidden">
        <AnimatePresence custom={direction}>
          <motion.div
            key={currentSlide}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={transition}
            className="absolute inset-0"
          >
          {isPortadaSlide && (
            <PortadaSlide
              companyInfo={data.companyInfo}
              logoUrl={data.logoUrl}
              tipoFiesta={clientData.tipoFiesta}
              tituloPrincipal={presentacionSettings?.portada.tituloPrincipal}
              subtitulo={presentacionSettings?.portada.subtitulo}
              imagenFondoUrl={presentacionSettings?.portada.imagenFondoUrl}
              colorAcento={presentacionSettings?.portada.colorAcento}
              onNext={goNext}
            />
          )}
          {isBeneficiosSlide && (
            <BeneficiosSlide
              beneficios={presentacionSettings?.porQueElegirnos.beneficios}
              imagenLateralUrl={presentacionSettings?.porQueElegirnos.imagenLateralUrl}
            />
          )}
          {isDatosEventoSlide && (
            <DatosEventoSlide
              clientData={clientData}
              onClientDataChange={setClientData}
              onNext={goNext}
            />
          )}
          {isSalonSlide && (
            <SalonSlide
              catalogoFotos={catalogoFotos}
              companyInfo={data.companyInfo}
              tipoFiesta={clientData.tipoFiesta}
              titulo={presentacionSettings?.salon.titulo}
              descripcion={presentacionSettings?.salon.descripcion}
              fotosPersonalizadas={presentacionSettings?.salon.fotos}
            />
          )}
          {isEquipoSlide && (
            <EquipoSlide
              tipoFiesta={clientData.tipoFiesta}
              equipoSettings={presentacionSettings?.equipo}
              invitadosEstimados={resourceSummary.invitadosTotales || 100}
            />
          )}
          {currentDynamicSlide?.type === 'entradas' && (
            <EntradaSlide
              entradas={todasLasEntradas}
              selectedIds={selectedEntradasIds}
              requiredCount={requiredEntradasCount}
              ledFotoMap={presentacionSettings?.ledFotosMenuItems || {}}
              mostrarPrecios={data.mostrarPrecios}
              onToggle={toggleEntrada}
              onNext={goNext}
              onOpenGallery={handleOpenGallery}
            />
          )}
          {currentDynamicSlide?.type === 'menu-adolescente' && (
            <MenuAdolescenteSlide
              adolescentesCount={adolescentCount}
              options={adolescentMenuOptions}
              selectedOptionId={selectedTeenMenuId}
              ledFotoMap={presentacionSettings?.ledFotosMenuItems || {}}
              mostrarPrecios={data.mostrarPrecios}
              onSelect={setSelectedTeenMenuId}
              onNext={goNext}
              onOpenGallery={handleOpenGallery}
            />
          )}
          {currentDynamicSlide?.type === 'menu-adulto' && (
            <MenuAdultoSlide
              menus={adultMenuOptions}
              selectedMenuId={selectedMenuId}
              ledFotoMap={presentacionSettings?.ledFotosMenuItems || {}}
              mostrarPrecios={data.mostrarPrecios}
              onSelect={setSelectedMenuId}
              onNext={goNext}
              onOpenGallery={handleOpenGallery}
            />
          )}
          {currentDynamicSlide?.type === 'categoria' && currentCategoria && (
            <CategoriaServiciosSlide
              categoria={currentCategoria.nombre}
              servicios={currentCategoria.servicios}
              selectedServices={selectedServices}
              onToggleSelect={toggleSelect}
              mostrarPrecios={data.mostrarPrecios}
              categoriaIndex={categoriaIndex}
              totalCategorias={categoriaSlidesCount}
              catalogoFotos={catalogoFotos}
              galeriaFotos={galeriaFotos}
              tipoFiesta={clientData.tipoFiesta}
              ledFotoMap={presentacionSettings?.ledFotosServicios || {}}
              onOpenGallery={handleOpenGallery}
              onOpenServiceFotos={handleOpenServiceFotos}
            />
          )}
          {isRegalosSlide && (
            <RegalosSlide
              servicios={data.servicios}
              tipoFiesta={clientData.tipoFiesta}
              catalogoFotos={catalogoFotos}
              ledFotoMap={presentacionSettings?.ledFotosServicios || {}}
              onOpenGallery={handleOpenGallery}
            />
          )}
          {isTestimoniosSlide && (
            <TestimoniosSlide tipoFiesta={clientData.tipoFiesta} />
          )}
          {isEmpresasSlide && (
            <EmpresasSlide logos={presentacionSettings?.empresasColaboradoras} />
          )}
          {isCierreSlide && (
            <CierreSlide
              companyInfo={data.companyInfo}
              selectedServices={selectedServices}
              servicios={data.servicios}
              selectedMenuId={selectedMenuId}
              menus={menuOptions}
              tipoFiesta={clientData.tipoFiesta}
              clientData={clientData}
              selectedTeenMenuName={adolescentMenuOptions.find((o) => o.id === selectedTeenMenuId)?.name || null}
              totalEstimado={totalEstimadoConMenu}
              bookingDepositAmount={bookingDepositAmount}
              resourceSummary={resourceSummary}
              onGenerateBudget={handleGenerateBudget}
              onPrint={handlePrint}
              onPlanPagos={handlePlanPagos}
              onContrato={handleContrato}
              onCompartirPropuesta={handleCompartirPropuesta}
              mostrarPrecios={data.mostrarPrecios}
            />
          )}
          {isPlanPagosSlide && (
            <PlanPagosSlide
              companyInfo={data.companyInfo}
              tipoFiesta={clientData.tipoFiesta}
              clienteNombre={clientData.nombre}
              fechaEvento={clientData.fechaEvento}
              totalEstimado={totalEstimadoConMenu}
              bookingDepositAmount={bookingDepositAmount}
              mostrarPrecios={data.mostrarPrecios}
              imagenFondoUrl={presentacionSettings?.planPagosImagenUrl}
              onContrato={handleContrato}
            />
          )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom dock: floating budget bar + navigation bar */}
      <footer
        data-testid="presentacion-nav-bar"
        className="relative z-20 shrink-0 flex flex-col items-center gap-2 px-4 pt-2 pb-2.5 bg-slate-950/60 backdrop-blur-md border-t border-white/10"
      >
        {/* ── Floating real-time budget bar ── */}
        {selectedServices.length > 0 && data.mostrarPrecios && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="relative z-30"
          >
            <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-white/20 bg-slate-900/95 px-4 py-2 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <DollarSign className="h-4 w-4" />
                <span className="text-xs font-black uppercase tracking-widest">Cotización</span>
              </div>
              <div className="h-4 w-px bg-white/20" />
              <span className="text-base sm:text-lg font-black text-white">
                ${totalEstimadoConMenu.toLocaleString('es-UY')}
              </span>
              <div className="h-4 w-px bg-white/20" />
              <button
                onClick={() => setShowBudgetPanel((v) => !v)}
                className="flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-white/70 transition-all hover:bg-white/20 hover:text-white"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Ajustar
              </button>
              <span className="text-xs text-white/40">{selectedServices.length} servicio{selectedServices.length !== 1 ? 's' : ''}</span>
            </div>

            {/* Quick adjust panel */}
            <AnimatePresence>
              {showBudgetPanel && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.97 }}
                  transition={{ duration: 0.2 }}
                  className="absolute bottom-full left-1/2 mb-3 w-72 -translate-x-1/2 rounded-2xl border border-white/20 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-xl"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-black text-white">Ajuste rápido</span>
                    <button onClick={() => setShowBudgetPanel(false)} className="text-white/40 hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-white/50">Adultos</label>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setClientData((d) => ({ ...d, invitadosAdultos: String(Math.max(0, Number(d.invitadosAdultos || 0) - 10)) }))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20"
                        >-</button>
                        <span className="flex-1 text-center text-base font-black text-white">{clientData.invitadosAdultos || 0}</span>
                        <button
                          onClick={() => setClientData((d) => ({ ...d, invitadosAdultos: String(Number(d.invitadosAdultos || 0) + 10) }))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20"
                        >+</button>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-white/50">Adolescentes</label>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setClientData((d) => ({ ...d, invitadosAdolescentes: String(Math.max(0, Number(d.invitadosAdolescentes || 0) - 5)) }))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20"
                        >-</button>
                        <span className="flex-1 text-center text-base font-black text-white">{clientData.invitadosAdolescentes || 0}</span>
                        <button
                          onClick={() => setClientData((d) => ({ ...d, invitadosAdolescentes: String(Number(d.invitadosAdolescentes || 0) + 5) }))}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20"
                        >+</button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-2">
                      <Users className="h-4 w-4 text-emerald-400" />
                      <span className="text-xs font-black text-emerald-300">
                        {Number(clientData.invitadosAdultos || 0) + Number(clientData.invitadosAdolescentes || 0)} invitados totales
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* Navigation buttons */}
        <div className="flex items-center justify-center gap-3 sm:gap-4 w-full">
          <Button
            onClick={goPrev}
            disabled={currentSlide === 0}
            variant="ghost"
            size="lg"
            className="h-11 sm:h-12 px-5 sm:px-7 rounded-2xl text-white/80 hover:text-white hover:bg-white/10 border border-white/20 disabled:opacity-30 disabled:cursor-not-allowed text-sm sm:text-base font-semibold"
          >
            <ChevronLeft className="h-5 w-5 mr-1.5" />
            Anterior
          </Button>

          {/* Dot indicators */}
          <div className="flex items-center gap-0.5 mx-2 sm:mx-4">
            {Array.from({ length: Math.min(totalSlides, 9) }).map((_, i) => {
              const slideIdx = totalSlides <= 9 ? i : Math.round(i * (totalSlides - 1) / 8);
              const isCurrent = currentSlide === slideIdx;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => goToSlide(slideIdx)}
                  aria-label={`Ir a la diapositiva ${slideIdx + 1}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="inline-flex min-h-6 items-center justify-center px-1 py-2"
                >
                  <span
                    className={cn(
                      'h-2 rounded-full transition-all duration-300',
                      isCurrent
                        ? 'w-6 sm:w-8 bg-white'
                        : 'w-2 bg-white/30 hover:bg-white/60',
                    )}
                  />
                </button>
              );
            })}
          </div>

          <Button
            data-testid="btn-siguiente-slide"
            onClick={goNext}
            disabled={nextDisabled || currentSlide >= totalSlides - 1}
            size="lg"
            className={cn(
              'h-11 sm:h-12 px-5 sm:px-7 rounded-2xl text-sm sm:text-base font-bold border-0',
              'bg-white/15 hover:bg-white/25 text-white border border-white/30 disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            Siguiente
            <ChevronRight className="h-5 w-5 ml-1.5" />
          </Button>
        </div>

        {/* Keyboard hint */}
        <div className="text-white/25 text-[11px] pointer-events-none">
          ← → Navegar · F Pantalla completa
        </div>
      </footer>

      {/* ── Pedile a la IA (panel en la reunión) ── */}
      {isOnline && iaOpen && (
        <div
          data-testid="panel-pedile-a-la-ia"
          className="fixed top-16 right-4 z-40 w-[min(92vw,24rem)] rounded-2xl border border-indigo-400/30 bg-slate-900/95 p-4 text-white shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Pedile a la IA
            </span>
            <button
              type="button"
              onClick={() => setIaOpen(false)}
              className="text-white/50 hover:text-white"
              aria-label="Cerrar asistente"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleEnviarPedidoIA();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              data-testid="input-pedile-a-la-ia"
              value={iaFrase}
              onChange={(e) => setIaFrase(e.target.value)}
              placeholder="Ej: agregá la fuente de chocolate..."
              className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-indigo-400 focus:outline-none"
            />
            {speechSupported && (
              <button
                type="button"
                data-testid="btn-mic-pedile-a-la-ia"
                onClick={handleToggleMicIA}
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors',
                  iaListening
                    ? 'border-rose-400 bg-rose-500/30 text-rose-200'
                    : 'border-white/20 bg-white/10 text-white/70 hover:text-white',
                )}
                aria-label={iaListening ? 'Detener dictado' : 'Hablar pedido'}
              >
                {iaListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <button
              type="submit"
              data-testid="btn-enviar-pedile-ia"
              disabled={iaLoading || !iaFrase.trim()}
              className="flex h-8 shrink-0 items-center gap-1 rounded-xl bg-indigo-500 px-3 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-40"
            >
              {iaLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
          {iaError && (
            <p className="mt-2 text-xs text-rose-300">{iaError}</p>
          )}
          {iaOpciones.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] text-white/70">¿Cuál de estas opciones querías {iaPendingAccion === 'sacar' ? 'sacar' : 'agregar'}?</p>
              <div className="flex flex-wrap gap-1.5">
                {iaOpciones.map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => aplicarServicioDesdeIA(iaPendingAccion, op.id)}
                    className="rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-2.5 py-1 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/40"
                  >
                    {op.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Feedback inmediato de Pedile a la IA con Deshacer ── */}
      {iaFeedback && (
        <div
          data-testid="banner-pedile-ia"
          className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-emerald-400/40 bg-slate-900/95 px-4 py-2 text-xs font-bold text-white shadow-2xl backdrop-blur-xl"
        >
          <span className="text-emerald-300">{iaFeedback.texto}</span>
          <span className="text-white/30">·</span>
          <button
            type="button"
            data-testid="btn-deshacer-pedile-ia"
            onClick={iaFeedback.deshacer}
            className="flex items-center gap-1 text-amber-300 hover:text-amber-200 underline"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Deshacer
          </button>
        </div>
      )}

      {/* ── Gallery Lightbox Modal ── */}
      <GaleriaLightboxModal
        isOpen={galleryOpen}
        onClose={() => {
          setGalleryOpen(false);
          setServiceGalleryFotos(null);
        }}
        fotos={serviceGalleryFotos ?? galleryFotos}
        categoriaLabel={galleryCategoria || 'Galería'}
      />
    </div>
  );
}
