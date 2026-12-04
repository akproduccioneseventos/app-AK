'use client';

import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, PlusCircle, Trash2, ArrowUp, ArrowDown, Save, Loader2, RefreshCw, CheckCircle2, Clock, Mail, Sparkles, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  getPresentacionLedSettings,
  savePresentacionLedSettings,
  getCatalogoSettings,
  saveCatalogoSettings,
} from '@/app/actions/contenido-publico';
import type { CatalogoSettings, PresentacionLedSettings } from '@/types/contenido-publico';
import { useAutoSave } from '@/hooks/use-auto-save';
import { AutoSaveIndicator } from '@/components/ui/auto-save-indicator';
import { getBlogPosts, saveBlogPost, deleteBlogPost, getEstadoBlogAdmin, type EstadoBlogAdmin } from '@/app/actions/blog';
import {
  getResumenSuscriptoresBlog,
  getAjustesEnviosBlogAction,
  guardarAjustesEnviosBlogAction,
  enviarNotaASuscriptoresManual,
  generarBorradorPublicidadPorMail,
  enviarPublicidadPorMail,
} from '@/app/actions/blog-suscripcion.actions';
import { runMarketingAutomationFromAdmin } from '@/app/actions/marketing-automation';
import { RecontactoAutomaticoCard } from '@/components/marketing/recontacto-automatico-card';
import { GastoIaCard } from '@/components/marketing/gasto-ia-card';
import type { BlogPost, BlogCategory } from '@/types/blog';

const CATALOG_TYPES = ['bodas', 'xv-anos', 'cumpleanos', 'fiestas', 'corporativos', 'aniversarios'];

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

export default function ContenidoPublicoSettingsPage() {
  const { toast } = useToast();
  const autoMarketingStarted = useRef(false);
  const [loading, setLoading] = useState(true);
  const [tipoCatalogo, setTipoCatalogo] = useState('bodas');
  const [presentacion, setPresentacion] = useState<PresentacionLedSettings | null>(null);
  const [catalogo, setCatalogo] = useState<CatalogoSettings | null>(null);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [estadoBlogAdmin, setEstadoBlogAdmin] = useState<EstadoBlogAdmin | null>(null);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
  const [editingOriginalSlug, setEditingOriginalSlug] = useState<string | null>(null);
  const [blogActionLoading, setBlogActionLoading] = useState(false);
  const [suscriptoresActivos, setSuscriptoresActivos] = useState<number | null>(null);
  const [sendingBlogSlug, setSendingBlogSlug] = useState<string | null>(null);
  const [generatingAI, setGeneratingAI] = useState(false);
  const [automationStatus, setAutomationStatus] = useState<{
    success?: boolean;
    skipped?: boolean;
    ranSeo?: boolean;
    ranInstagram?: boolean;
    message?: string;
    error?: string;
    warning?: string;
  } | null>(null);

  // Estados para la tarjeta "Mandar publicidad por mail"
  const [enviosAutomaticosActivos, setEnviosAutomaticosActivos] = useState(true);
  const [topeDiario, setTopeDiario] = useState(40);
  const [publicoDestino, setPublicoDestino] = useState<'suscriptores' | 'prospectos' | 'todos'>('suscriptores');
  const [temaPublicidad, setTemaPublicidad] = useState('');
  const [asuntoPublicidad, setAsuntoPublicidad] = useState('');
  const [cuerpoPublicidad, setCuerpoPublicidad] = useState('');
  const [generandoIA, setGenerandoIA] = useState(false);
  const [enviandoPublicidad, setEnviandoPublicidad] = useState(false);

  const handleRunMarketingAutomation = async (force = true) => {
    setGeneratingAI(true);
    try {
      const result = await runMarketingAutomationFromAdmin({ force });
      setAutomationStatus(result);
      if (result.success) {
        if (result.ranSeo) await loadBlog();
        toast({
          title: result.warning
            ? 'Automatizacion ejecutada con una conexion pendiente'
            : result.skipped
              ? 'Marketing automatico al dia'
              : 'Automatizacion ejecutada',
          description: result.warning || result.message || 'SEO e Instagram revisados correctamente.',
        });
      } else {
        toast({ title: 'Error', description: result.error || 'No se pudo ejecutar la automatizacion.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Error al conectar con el servicio de IA.', variant: 'destructive' });
    } finally {
      setGeneratingAI(false);
    }
  };

  const loadBlog = useCallback(async () => {
    try {
      const [posts, estado, resumenSuscriptores, ajustesEnvios] = await Promise.all([
        getBlogPosts(),
        getEstadoBlogAdmin().catch(() => null),
        getResumenSuscriptoresBlog().catch(() => null),
        getAjustesEnviosBlogAction().catch(() => null),
      ]);
      setBlogPosts(posts);
      if (estado) setEstadoBlogAdmin(estado);
      if (resumenSuscriptores) setSuscriptoresActivos(resumenSuscriptores.activos);
      if (ajustesEnvios) {
        setEnviosAutomaticosActivos(ajustesEnvios.enviosAutomaticosActivos);
        setTopeDiario(ajustesEnvios.topeDiario);
      }
    } catch {
      toast({ title: 'Error', description: 'No se pudieron cargar los artículos del blog.', variant: 'destructive' });
    }
  }, [toast]);

  const handleGuardarAjustesEnvios = async (nuevoActivo: boolean, nuevoTope: number) => {
    try {
      await guardarAjustesEnviosBlogAction({ enviosAutomaticosActivos: nuevoActivo, topeDiario: nuevoTope });
      setEnviosAutomaticosActivos(nuevoActivo);
      setTopeDiario(nuevoTope);
      toast({ title: 'Ajustes guardados', description: 'Configuración de envíos actualizada correctamente.' });
    } catch {
      toast({ title: 'Error', description: 'No se pudieron guardar los ajustes.', variant: 'destructive' });
    }
  };

  const handleGenerarTextoIA = async () => {
    if (!temaPublicidad.trim()) {
      toast({ title: 'Falta el tema', description: 'Escribí un tema para que la IA redacte la publicidad.', variant: 'destructive' });
      return;
    }
    setGenerandoIA(true);
    try {
      const res = await generarBorradorPublicidadPorMail({ tema: temaPublicidad, publico: publicoDestino });
      if (res.success) {
        if (res.asunto) setAsuntoPublicidad(res.asunto);
        if (res.cuerpoHtml) setCuerpoPublicidad(res.cuerpoHtml);
        toast({ title: 'Texto generado', description: 'La IA redactó el correo comercial correctamente.' });
      } else {
        toast({ title: 'Error', description: res.error || 'No se pudo generar el texto.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Error al conectar con la IA.', variant: 'destructive' });
    } finally {
      setGenerandoIA(false);
    }
  };

  const handleEnviarPublicidadManual = async () => {
    if (!asuntoPublicidad.trim() || !cuerpoPublicidad.trim()) {
      toast({ title: 'Faltan datos', description: 'Completá el asunto y el cuerpo del correo antes de enviar.', variant: 'destructive' });
      return;
    }
    if (!window.confirm(`¿Estás seguro de enviar esta publicidad a ${publicoDestino}? Se respetará el tope diario y los consentimientos.`)) {
      return;
    }

    setEnviandoPublicidad(true);
    try {
      const res = await enviarPublicidadPorMail({
        publico: publicoDestino,
        asunto: asuntoPublicidad,
        cuerpoHtml: cuerpoPublicidad,
      });
      if (res.success) {
        toast({
          title: 'Publicidad enviada',
          description: `Enviados con éxito: ${res.enviados} · Fallidos: ${res.fallidos}`,
        });
      } else {
        toast({ title: 'No se pudo enviar', description: res.error || 'Ocurrió un error al enviar.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Error al conectar con el servidor.', variant: 'destructive' });
    } finally {
      setEnviandoPublicidad(false);
    }
  };

  const handleSendPostToSubscribers = async (post: BlogPost) => {
    const totalTexto =
      suscriptoresActivos !== null
        ? `${suscriptoresActivos} suscriptor${suscriptoresActivos === 1 ? '' : 'es'} activos`
        : 'tus suscriptores activos';
    if (
      !window.confirm(
        `¿Querés enviar la nota "${post.title}" por mail a ${totalTexto}? Se respeta el tope semanal y no se reenvía a quien ya la recibió.`,
      )
    ) {
      return;
    }

    setSendingBlogSlug(post.slug);
    try {
      const res = await enviarNotaASuscriptoresManual(post.slug);
      if (res.success) {
        toast({
          title: 'Envío de nota finalizado',
          description: `Enviados: ${res.enviados} · Omitidos por tope o ya recibida: ${res.omitidosPorTope} · Fallidos: ${res.fallidos}`,
        });
      } else {
        toast({
          title: 'No se pudo enviar',
          description: res.error || 'No se pudo enviar la nota por mail.',
          variant: 'destructive',
        });
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Error al conectar con el servidor para enviar los mails.',
        variant: 'destructive',
      });
    } finally {
      setSendingBlogSlug(null);
    }
  };

  const handleSavePost = async (post: BlogPost) => {
    setBlogActionLoading(true);
    try {
      const res = await saveBlogPost(post, editingOriginalSlug ?? undefined);
      if (res.success) {
        toast({ title: 'Éxito', description: 'Artículo guardado correctamente.' });
        setEditingPost(null);
        setEditingOriginalSlug(null);
        await loadBlog();
      } else {
        toast({ title: 'Error', description: res.error || 'No se pudo guardar el artículo.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Error al conectar con el servidor.', variant: 'destructive' });
    } finally {
      setBlogActionLoading(false);
    }
  };

  const handleDeletePost = async (slug: string) => {
    if (!confirm('¿Estás seguro de que querés eliminar este artículo?')) return;
    setBlogActionLoading(true);
    try {
      const res = await deleteBlogPost(slug);
      if (res.success) {
        toast({ title: 'Éxito', description: 'Artículo eliminado correctamente.' });
        if (editingPost?.slug === slug) setEditingPost(null);
        await loadBlog();
      } else {
        toast({ title: 'Error', description: res.error || 'No se pudo eliminar el artículo.', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Error al conectar con el servidor.', variant: 'destructive' });
    } finally {
      setBlogActionLoading(false);
    }
  };

  const handleNewPost = () => {
    setEditingOriginalSlug(null);
    setEditingPost({
      slug: '',
      title: '',
      excerpt: '',
      category: 'Organizacion',
      readTime: '5 min',
      publishedAt: new Date().toISOString().split('T')[0],
      accent: 'from-purple-700 to-slate-950',
      icon: 'BookOpen',
      takeaway: '',
      sections: [{ heading: '', body: [''] }],
      checklist: [''],
    });
  };

  useEffect(() => {
    loadBlog();
  }, [loadBlog]);

  useEffect(() => {
    if (autoMarketingStarted.current) return;
    autoMarketingStarted.current = true;
    handleRunMarketingAutomation(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [p, c] = await Promise.all([
          getPresentacionLedSettings(),
          getCatalogoSettings(tipoCatalogo),
        ]);
        setPresentacion(p);
        setCatalogo(c);
      } catch {
        console.error('Error loading contenido público settings');
        toast({ title: 'Error', description: 'No se pudo cargar la configuración.', variant: 'destructive' });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [tipoCatalogo, toast]);

  const autoSaveData = useMemo(() => ({ presentacion, catalogo }), [presentacion, catalogo]);

  const { isSaving: saving, lastSaved, saveError, saveNow } = useAutoSave({
    data: autoSaveData,
    onSave: async (d) => {
      if (!d.presentacion || !d.catalogo) return { success: false, error: 'Sin datos' };
      const [presentacion, catalogo] = await Promise.all([
        savePresentacionLedSettings(d.presentacion),
        saveCatalogoSettings(tipoCatalogo, d.catalogo),
      ]);
      if (!presentacion?.success || !catalogo?.success) {
        return { success: false, error: 'No se pudo guardar el contenido público. Probá de nuevo.' };
      }
      return { success: true };
    },
    enabled: !loading && !!presentacion && !!catalogo,
  });

  if (loading) {
    return <div className="flex justify-center p-10"><Loader2 className="w-8 h-8 animate-spin" /></div>;
  }
  if (!presentacion || !catalogo) {
    return (
      <div className="flex flex-col justify-center items-center p-10 space-y-4 text-center">
        <h2 className="text-xl font-bold">Configuración no disponible</h2>
        <p className="text-muted-foreground">No se pudieron cargar los datos de contenido público.</p>
        <Button onClick={() => window.location.reload()} variant="outline">Reintentar</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold">Contenido Público</h1>
          <p className="text-sm text-muted-foreground">Editá textos e imágenes de /presentacion-led y /catalogo/[tipo].</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <AutoSaveIndicator isSaving={saving} lastSaved={lastSaved} saveError={saveError} />
          <Button asChild variant="outline"><Link href="/settings"><ArrowLeft className="w-4 h-4 mr-2" />Volver</Link></Button>
          <Button onClick={() => window.open('/presentacion-led', '_blank')} variant="outline"><ExternalLink className="w-4 h-4 mr-2" />Ver preview LED</Button>
          <Button onClick={() => window.open(`/catalogo/${tipoCatalogo}`, '_blank')} variant="outline"><ExternalLink className="w-4 h-4 mr-2" />Ver preview catálogo</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Portal LED</CardTitle>
          <CardDescription>Portada, beneficios, salón y cierre.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Título principal</Label><Input value={presentacion.portada.tituloPrincipal} onChange={(e) => setPresentacion((p) => p ? ({ ...p, portada: { ...p.portada, tituloPrincipal: e.target.value } }) : p)} /></div>
            <div className="space-y-2"><Label>Subtítulo</Label><Input value={presentacion.portada.subtitulo} onChange={(e) => setPresentacion((p) => p ? ({ ...p, portada: { ...p.portada, subtitulo: e.target.value } }) : p)} /></div>
            <div className="space-y-2"><Label>Imagen de fondo URL</Label><Input value={presentacion.portada.imagenFondoUrl} onChange={(e) => setPresentacion((p) => p ? ({ ...p, portada: { ...p.portada, imagenFondoUrl: e.target.value } }) : p)} /></div>
            <div className="space-y-2"><Label>Color de acento</Label><Input value={presentacion.portada.colorAcento} onChange={(e) => setPresentacion((p) => p ? ({ ...p, portada: { ...p.portada, colorAcento: e.target.value } }) : p)} placeholder="from-indigo-500 to-emerald-500" /></div>
          </div>

          <div className="space-y-2">
            <Label>Beneficios (máx. 6)</Label>
            {presentacion.porQueElegirnos.beneficios.map((b, idx) => (
              <div key={idx} className="grid grid-cols-[80px_1fr_auto_auto_auto] gap-2 items-center">
                <Input value={b.emoji} onChange={(e) => setPresentacion((p) => p ? ({ ...p, porQueElegirnos: { ...p.porQueElegirnos, beneficios: p.porQueElegirnos.beneficios.map((x, i) => i === idx ? { ...x, emoji: e.target.value } : x) } }) : p)} placeholder="✨" />
                <Input value={b.texto} onChange={(e) => setPresentacion((p) => p ? ({ ...p, porQueElegirnos: { ...p.porQueElegirnos, beneficios: p.porQueElegirnos.beneficios.map((x, i) => i === idx ? { ...x, texto: e.target.value } : x) } }) : p)} />
                <Button type="button" size="icon" variant="outline" onClick={() => setPresentacion((p) => p ? ({ ...p, porQueElegirnos: { ...p.porQueElegirnos, beneficios: moveItem(p.porQueElegirnos.beneficios, idx, -1) } }) : p)}><ArrowUp className="w-4 h-4" /></Button>
                <Button type="button" size="icon" variant="outline" onClick={() => setPresentacion((p) => p ? ({ ...p, porQueElegirnos: { ...p.porQueElegirnos, beneficios: moveItem(p.porQueElegirnos.beneficios, idx, 1) } }) : p)}><ArrowDown className="w-4 h-4" /></Button>
                <Button type="button" size="icon" variant="destructive" onClick={() => setPresentacion((p) => p ? ({ ...p, porQueElegirnos: { ...p.porQueElegirnos, beneficios: p.porQueElegirnos.beneficios.filter((_, i) => i !== idx) } }) : p)}><Trash2 className="w-4 h-4" /></Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setPresentacion((p) => p && p.porQueElegirnos.beneficios.length < 6 ? ({ ...p, porQueElegirnos: { ...p.porQueElegirnos, beneficios: [...p.porQueElegirnos.beneficios, { emoji: '✨', texto: '' }] } }) : p)}><PlusCircle className="w-4 h-4 mr-2" />Agregar beneficio</Button>
          </div>

          <div className="space-y-2">
            <Label>Slide Salón</Label>
            <Input value={presentacion.salon.titulo} onChange={(e) => setPresentacion((p) => p ? ({ ...p, salon: { ...p.salon, titulo: e.target.value } }) : p)} placeholder="Título" />
            <Textarea value={presentacion.salon.descripcion} onChange={(e) => setPresentacion((p) => p ? ({ ...p, salon: { ...p.salon, descripcion: e.target.value } }) : p)} placeholder="Descripción" />
            {presentacion.salon.fotos.map((foto, idx) => (
              <div key={idx} className="flex gap-2">
                <Input value={foto} onChange={(e) => setPresentacion((p) => p ? ({ ...p, salon: { ...p.salon, fotos: p.salon.fotos.map((f, i) => i === idx ? e.target.value : f) } }) : p)} />
                <Button type="button" size="icon" variant="destructive" onClick={() => setPresentacion((p) => p ? ({ ...p, salon: { ...p.salon, fotos: p.salon.fotos.filter((_, i) => i !== idx) } }) : p)}><Trash2 className="w-4 h-4" /></Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setPresentacion((p) => p ? ({ ...p, salon: { ...p.salon, fotos: [...p.salon.fotos, ''] } }) : p)}><PlusCircle className="w-4 h-4 mr-2" />Agregar foto</Button>
          </div>

          {/* Slide Equipo */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h4 className="font-bold text-slate-900">Slide del Equipo ("Hay Equipo")</h4>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Título del Equipo</Label>
                <Input
                  value={presentacion.equipo?.titulo || 'Hay Equipo 🤝'}
                  onChange={(e) => setPresentacion((p) => p ? ({ ...p, equipo: { ...(p.equipo || { titulo: '', frase: '', cantidadPersonas: 11, fotos: [] }), titulo: e.target.value } }) : p)}
                />
              </div>
              <div className="space-y-2">
                <Label>Cantidad de Personas</Label>
                <Input
                  type="number"
                  value={presentacion.equipo?.cantidadPersonas || 11}
                  onChange={(e) => setPresentacion((p) => p ? ({ ...p, equipo: { ...(p.equipo || { titulo: '', frase: '', cantidadPersonas: 11, fotos: [] }), cantidadPersonas: Number(e.target.value) || 11 } }) : p)}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Frase Principal</Label>
                <Input
                  value={presentacion.equipo?.frase || 'El día de tu fiesta somos 11 personas trabajando para vos.'}
                  onChange={(e) => setPresentacion((p) => p ? ({ ...p, equipo: { ...(p.equipo || { titulo: '', frase: '', cantidadPersonas: 11, fotos: [] }), frase: e.target.value } }) : p)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Fotos del Equipo (URLs)</Label>
              {(presentacion.equipo?.fotos || []).map((foto, idx) => (
                <div key={idx} className="flex gap-2">
                  <Input
                    value={foto}
                    onChange={(e) => setPresentacion((p) => p ? ({
                      ...p,
                      equipo: {
                        ...(p.equipo || { titulo: '', frase: '', cantidadPersonas: 11, fotos: [] }),
                        fotos: p.equipo?.fotos.map((f, i) => i === idx ? e.target.value : f) || [],
                      },
                    }) : p)}
                    placeholder="https://..."
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    onClick={() => setPresentacion((p) => p ? ({
                      ...p,
                      equipo: {
                        ...(p.equipo || { titulo: '', frase: '', cantidadPersonas: 11, fotos: [] }),
                        fotos: p.equipo?.fotos.filter((_, i) => i !== idx) || [],
                      },
                    }) : p)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() => setPresentacion((p) => p ? ({
                  ...p,
                  equipo: {
                    ...(p.equipo || { titulo: 'Hay Equipo 🤝', frase: 'El día de tu fiesta somos 11 personas trabajando para vos.', cantidadPersonas: 11, fotos: [] }),
                    fotos: [...(p.equipo?.fotos || []), ''],
                  },
                }) : p)}
              >
                <PlusCircle className="w-4 h-4 mr-2" />Agregar foto del equipo
              </Button>
            </div>
          </div>

          {/* Empresas Colaboradoras */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900">Empresas Colaboradoras (Logos con Nombre)</h4>
                <p className="text-xs text-slate-500">Agregá o editá las empresas reales que respaldan a AK Producciones.</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPresentacion((p) => p ? ({
                  ...p,
                  empresasColaboradoras: [
                    ...(p.empresasColaboradoras || []),
                    { id: `emp_${Date.now()}`, name: 'Nueva Empresa', url: '/logos/antel.svg' },
                  ],
                }) : p)}
              >
                <PlusCircle className="w-4 h-4 mr-2" />Agregar empresa
              </Button>
            </div>

            <div className="space-y-3">
              {(presentacion.empresasColaboradoras || []).map((emp, idx) => (
                <div key={emp.id || idx} className="grid grid-cols-[1fr_2fr_auto_auto] gap-2 items-center bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <Input
                    value={emp.name}
                    onChange={(e) => setPresentacion((p) => p ? ({
                      ...p,
                      empresasColaboradoras: (p.empresasColaboradoras || []).map((item, i) => i === idx ? { ...item, name: e.target.value } : item),
                    }) : p)}
                    placeholder="Nombre Empresa"
                  />
                  <Input
                    value={emp.url}
                    onChange={(e) => setPresentacion((p) => p ? ({
                      ...p,
                      empresasColaboradoras: (p.empresasColaboradoras || []).map((item, i) => i === idx ? { ...item, url: e.target.value } : item),
                    }) : p)}
                    placeholder="URL del logo (/logos/... o https://...)"
                  />
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={idx === 0}
                      onClick={() => setPresentacion((p) => p ? ({
                        ...p,
                        empresasColaboradoras: moveItem(p.empresasColaboradoras || [], idx, -1),
                      }) : p)}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={idx === (presentacion.empresasColaboradoras || []).length - 1}
                      onClick={() => setPresentacion((p) => p ? ({
                        ...p,
                        empresasColaboradoras: moveItem(p.empresasColaboradoras || [], idx, 1),
                      }) : p)}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </Button>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    onClick={() => setPresentacion((p) => p ? ({
                      ...p,
                      empresasColaboradoras: (p.empresasColaboradoras || []).filter((_, i) => i !== idx),
                    }) : p)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
            <div className="space-y-2"><Label>Título cierre</Label><Input value={presentacion.cierre.titulo} onChange={(e) => setPresentacion((p) => p ? ({ ...p, cierre: { ...p.cierre, titulo: e.target.value } }) : p)} /></div>
            <div className="space-y-2"><Label>Texto botón CTA</Label><Input value={presentacion.cierre.ctaTexto} onChange={(e) => setPresentacion((p) => p ? ({ ...p, cierre: { ...p.cierre, ctaTexto: e.target.value } }) : p)} /></div>
            <div className="space-y-2 md:col-span-2"><Label>Mensaje cierre</Label><Textarea value={presentacion.cierre.mensaje} onChange={(e) => setPresentacion((p) => p ? ({ ...p, cierre: { ...p.cierre, mensaje: e.target.value } }) : p)} /></div>
            <div className="space-y-2"><Label>Acción CTA</Label><Select value={presentacion.cierre.ctaAccion} onValueChange={(value: 'generar-presupuesto' | 'whatsapp' | 'contacto') => setPresentacion((p) => p ? ({ ...p, cierre: { ...p.cierre, ctaAccion: value } }) : p)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="generar-presupuesto">Generar presupuesto</SelectItem><SelectItem value="whatsapp">WhatsApp</SelectItem><SelectItem value="contacto">Contacto</SelectItem></SelectContent></Select></div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Catálogo por tipo</CardTitle>
          <CardDescription>Elegí el tipo de fiesta y editá su contenido.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-xs space-y-2">
            <Label>Tipo de catálogo</Label>
            <Select value={tipoCatalogo} onValueChange={setTipoCatalogo}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CATALOG_TYPES.map((tipo) => <SelectItem key={tipo} value={tipo}>{tipo}</SelectItem>)}</SelectContent></Select>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Hero título</Label><Input value={catalogo.hero.titulo} onChange={(e) => setCatalogo((c) => c ? ({ ...c, hero: { ...c.hero, titulo: e.target.value } }) : c)} /></div>
            <div className="space-y-2"><Label>Hero subtítulo</Label><Input value={catalogo.hero.subtitulo} onChange={(e) => setCatalogo((c) => c ? ({ ...c, hero: { ...c.hero, subtitulo: e.target.value } }) : c)} /></div>
            <div className="space-y-2"><Label>Hero imagen de fondo URL</Label><Input value={catalogo.hero.imagenFondoUrl} onChange={(e) => setCatalogo((c) => c ? ({ ...c, hero: { ...c.hero, imagenFondoUrl: e.target.value } }) : c)} /></div>
            <div className="space-y-2"><Label>Color</Label><Input value={catalogo.hero.color} onChange={(e) => setCatalogo((c) => c ? ({ ...c, hero: { ...c.hero, color: e.target.value } }) : c)} /></div>
          </div>

          <div className="space-y-2">
            <Label>Texto presentación</Label>
            <Textarea value={catalogo.textoPresentacion} onChange={(e) => setCatalogo((c) => c ? ({ ...c, textoPresentacion: e.target.value }) : c)} />
          </div>
          <div className="space-y-2">
            <Label>Texto ¿Por qué elegirnos?</Label>
            <Textarea value={catalogo.textoPorQueElegirnos} onChange={(e) => setCatalogo((c) => c ? ({ ...c, textoPorQueElegirnos: e.target.value }) : c)} />
          </div>

          <div className="space-y-2">
            <Label>Testimonios</Label>
            {catalogo.testimonios.map((t, idx) => (
              <div key={idx} className="flex gap-2">
                <Input value={t} onChange={(e) => setCatalogo((c) => c ? ({ ...c, testimonios: c.testimonios.map((x, i) => i === idx ? e.target.value : x) }) : c)} />
                <Button type="button" size="icon" variant="destructive" onClick={() => setCatalogo((c) => c ? ({ ...c, testimonios: c.testimonios.filter((_, i) => i !== idx) }) : c)}><Trash2 className="w-4 h-4" /></Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setCatalogo((c) => c ? ({ ...c, testimonios: [...c.testimonios, ''] }) : c)}><PlusCircle className="w-4 h-4 mr-2" />Agregar testimonio</Button>
          </div>

          <div className="space-y-2">
            <Label>Galería</Label>
            {catalogo.galeria.map((g, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <Input value={g.url} onChange={(e) => setCatalogo((c) => c ? ({ ...c, galeria: c.galeria.map((x, i) => i === idx ? { ...x, url: e.target.value } : x) }) : c)} placeholder="URL" />
                <Input value={g.alt} onChange={(e) => setCatalogo((c) => c ? ({ ...c, galeria: c.galeria.map((x, i) => i === idx ? { ...x, alt: e.target.value } : x) }) : c)} placeholder="Alt" />
                <Button type="button" size="icon" variant="destructive" onClick={() => setCatalogo((c) => c ? ({ ...c, galeria: c.galeria.filter((_, i) => i !== idx) }) : c)}><Trash2 className="w-4 h-4" /></Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => setCatalogo((c) => c ? ({ ...c, galeria: [...c.galeria, { url: '', alt: '' }] }) : c)}><PlusCircle className="w-4 h-4 mr-2" />Agregar foto</Button>
          </div>
        </CardContent>
      </Card>

      {/* TARJETA NUEVA: Mandar publicidad por mail */}
      <Card className="border-red-200 shadow-sm">
        <CardHeader className="bg-red-50/50 rounded-t-xl">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-xl flex items-center gap-2 text-slate-950">
                <Mail className="h-5 w-5 text-red-700" />
                Mandar publicidad por mail
              </CardTitle>
              <CardDescription>
                Configurá los envíos automáticos de bienvenida y resumen mensual, y enviá campañas publicitarias asistidas por IA.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          {/* Configuración de envíos automáticos */}
          <div className="grid md:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <Label className="text-sm font-bold">Envíos automáticos activos</Label>
                <p className="text-xs text-slate-500">Bienvenida al suscribirse y resumen mensual del blog.</p>
              </div>
              <input
                type="checkbox"
                checked={enviosAutomaticosActivos}
                onChange={(e) => handleGuardarAjustesEnvios(e.target.checked, topeDiario)}
                className="h-5 w-5 accent-red-700 cursor-pointer"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-bold">Tope diario de envíos automáticos / publicidad</Label>
              <Input
                type="number"
                min={1}
                max={500}
                value={topeDiario}
                onChange={(e) => {
                  const val = Number(e.target.value) || 40;
                  setTopeDiario(val);
                }}
                onBlur={() => handleGuardarAjustesEnvios(enviosAutomaticosActivos, topeDiario)}
              />
            </div>
          </div>

          {/* Formulario de envío de publicidad manual / IA */}
          <div className="space-y-4 border-t pt-4">
            <h3 className="text-base font-bold text-slate-900">Nueva campaña publicitaria por mail</h3>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Destinatarios</Label>
                <Select value={publicoDestino} onValueChange={(val: 'suscriptores' | 'prospectos' | 'todos') => setPublicoDestino(val)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="suscriptores">Suscriptores del blog</SelectItem>
                    <SelectItem value="prospectos">Prospectos del CRM con consentimiento</SelectItem>
                    <SelectItem value="todos">Todos (Suscriptores + Prospectos)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Tema / Producto para la IA</Label>
                <div className="flex gap-2">
                  <Input
                    value={temaPublicidad}
                    onChange={(e) => setTemaPublicidad(e.target.value)}
                    placeholder="Ej: Promoción de temporada de bodas con pantalla LED"
                  />
                  <Button
                    type="button"
                    onClick={handleGenerarTextoIA}
                    disabled={generandoIA || !temaPublicidad.trim()}
                    className="bg-indigo-700 hover:bg-indigo-600 shrink-0"
                  >
                    {generandoIA ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1.5" />}
                    Pedir texto a la IA
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Asunto del correo</Label>
              <Input
                value={asuntoPublicidad}
                onChange={(e) => setAsuntoPublicidad(e.target.value)}
                placeholder="Asunto atractivo para la campaña..."
              />
            </div>

            <div className="space-y-2">
              <Label>Cuerpo del correo (HTML seguro)</Label>
              <Textarea
                value={cuerpoPublicidad}
                onChange={(e) => setCuerpoPublicidad(e.target.value)}
                rows={6}
                placeholder="Escribí o generá con la IA el contenido del correo..."
              />
            </div>

            {/* Vista previa renderizada segura */}
            {cuerpoPublicidad && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Vista previa renderizada</Label>
                <div
                  className="p-4 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: cuerpoPublicidad }}
                />
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                type="button"
                onClick={handleEnviarPublicidadManual}
                disabled={enviandoPublicidad || !asuntoPublicidad.trim() || !cuerpoPublicidad.trim()}
                className="bg-red-700 hover:bg-red-600 font-bold min-w-44"
              >
                {enviandoPublicidad ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Enviar publicidad por mail
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-4">
          {/* Información de publicación del blog */}
          <div className="space-y-1.5 pb-2 border-b border-slate-100">
            <div className="text-sm font-semibold text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>
                Última nota publicada: {estadoBlogAdmin?.ultimaNota?.fecha || 'Sin notas aún'}. Próxima: {estadoBlogAdmin?.proximaFecha || '-'}.
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                <Mail className="h-3.5 w-3.5 text-red-700" />
                Suscriptores activos por mail: {suscriptoresActivos ?? 'Cargando...'}
              </span>
            </div>
            {estadoBlogAdmin?.ultimoFallo && (
              <div role="alert" className="text-sm font-bold text-rose-600 flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg">
                <span>
                  No se publicó la nota del {estadoBlogAdmin.ultimoFallo.fecha || 'último intento'}: {estadoBlogAdmin.ultimoFallo.motivo}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Blog Corporativo</CardTitle>
              <CardDescription>SEO automatico: revisa Instagram cada 6 horas y crea articulos de valor semanalmente.</CardDescription>
            </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => handleRunMarketingAutomation(true)}
              disabled={generatingAI}
              variant="outline"
              size="sm"
              className="border-indigo-200 hover:bg-indigo-50 text-indigo-700 hover:text-indigo-800"
            >
              {generatingAI ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2 text-indigo-500" />
              )}
              Actualizar ahora
            </Button>
            <Button onClick={handleNewPost} variant="outline" size="sm">
              <PlusCircle className="w-4 h-4 mr-2" />
              Nuevo artículo
            </Button>
          </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm md:grid-cols-[1fr_auto] md:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-bold text-indigo-950">
                {generatingAI ? (
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                ) : automationStatus?.success === false || automationStatus?.warning ? (
                  <Clock className="h-4 w-4 text-amber-600" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                )}
                {automationStatus?.warning ? 'Marketing activo con una conexion pendiente' : 'Marketing automatico activo'}
              </div>
              <p className="text-xs text-indigo-900/75">
                {automationStatus?.message || 'La app revisa Instagram hasta cada 6 horas y genera contenido SEO semanal cuando corresponde.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-black uppercase tracking-wider text-indigo-800">
              <span className="rounded-full bg-white px-3 py-1 shadow-sm">Instagram {automationStatus?.ranInstagram ? 'sincronizado' : automationStatus?.warning ? 'pendiente' : 'programado'}</span>
              <span className="rounded-full bg-white px-3 py-1 shadow-sm">SEO {automationStatus?.ranSeo ? 'generado' : 'programado'}</span>
            </div>
          </div>

          <RecontactoAutomaticoCard />

          <GastoIaCard />

          {/* List of articles */}
          <div className="border rounded-lg divide-y bg-slate-50/50">
            {blogPosts.map((post) => (
              <div key={post.slug} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-slate-900">{post.title}</h4>
                  <p className="text-xs text-muted-foreground">
                    URL: /blog/{post.slug} | Categoría: <span className="font-semibold">{post.category}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    onClick={() => handleSendPostToSubscribers(post)}
                    variant="outline"
                    size="sm"
                    disabled={sendingBlogSlug === post.slug || blogActionLoading}
                  >
                    {sendingBlogSlug === post.slug ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Mail className="w-4 h-4 mr-2" />
                    )}
                    Enviar por mail
                  </Button>
                  <Button onClick={() => { setEditingPost(post); setEditingOriginalSlug(post.slug); }} variant="outline" size="sm">
                    Editar
                  </Button>
                  <Button onClick={() => handleDeletePost(post.slug)} variant="destructive" size="icon">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
            {blogPosts.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No hay artículos de blog creados. Hacé clic en "Nuevo artículo" para comenzar.
              </div>
            )}
          </div>

          {/* Post editor form */}
          {editingPost && (
            <div className="border p-6 rounded-2xl bg-white space-y-6 shadow-sm">
              <h3 className="text-lg font-bold text-slate-950">
                {editingPost.slug ? 'Editar Artículo' : 'Nuevo Artículo'}
              </h3>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Título del Artículo</Label>
                  <Input
                    value={editingPost.title}
                    onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                    placeholder="Ej: Cómo elegir el menú para tu boda"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Slug de la URL (único)</Label>
                  <Input
                    value={editingPost.slug}
                    onChange={(e) => setEditingPost({ ...editingPost, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                    placeholder="ej-como-elegir-el-menu"
                    disabled={!!blogPosts.find(p => p.slug === editingPost.slug) && editingPost.slug !== (blogPosts.find(p => p.slug === editingPost.slug)?.slug || '')}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Categoría</Label>
                  <Select
                    value={editingPost.category}
                    onValueChange={(val: BlogCategory) => setEditingPost({ ...editingPost, category: val })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Organizacion">Organización</SelectItem>
                      <SelectItem value="Presupuesto">Presupuesto</SelectItem>
                      <SelectItem value="Catering">Catering</SelectItem>
                      <SelectItem value="XV anos">XV años</SelectItem>
                      <SelectItem value="Bodas">Bodas</SelectItem>
                      <SelectItem value="Checklists">Checklists</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tiempo de lectura</Label>
                  <Input
                    value={editingPost.readTime}
                    onChange={(e) => setEditingPost({ ...editingPost, readTime: e.target.value })}
                    placeholder="Ej: 5 min"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Color de acento (Tailwind Gradient)</Label>
                  <Input
                    value={editingPost.accent}
                    onChange={(e) => setEditingPost({ ...editingPost, accent: e.target.value })}
                    placeholder="from-purple-700 to-slate-950"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Icono (Nombre de icono Lucide)</Label>
                  <Input
                    value={editingPost.icon}
                    onChange={(e) => setEditingPost({ ...editingPost, icon: e.target.value })}
                    placeholder="CalendarCheck, Utensils, Heart, BookOpen..."
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Resumen (Excerpt)</Label>
                  <Textarea
                    value={editingPost.excerpt}
                    onChange={(e) => setEditingPost({ ...editingPost, excerpt: e.target.value })}
                    placeholder="Breve introducción del artículo..."
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Conclusión clave (Takeaway)</Label>
                  <Textarea
                    value={editingPost.takeaway}
                    onChange={(e) => setEditingPost({ ...editingPost, takeaway: e.target.value })}
                    placeholder="Idea central o consejo clave..."
                  />
                </div>
              </div>

              {/* Sections */}
              <div className="space-y-4 border-t pt-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold text-slate-800">Secciones de Contenido</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingPost({
                      ...editingPost,
                      sections: [...(editingPost.sections || []), { heading: '', body: [''] }]
                    })}
                  >
                    <PlusCircle className="w-4 h-4 mr-2" /> Agregar sección
                  </Button>
                </div>

                {(editingPost.sections || []).map((sec, sIdx) => (
                  <div key={sIdx} className="p-4 border rounded-xl bg-slate-50 space-y-3 relative">
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute top-2 right-2 h-7 w-7"
                      onClick={() => setEditingPost({
                        ...editingPost,
                        sections: editingPost.sections.filter((_, i) => i !== sIdx)
                      })}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <div className="space-y-2 pr-8">
                      <Label>Subtítulo de la Sección</Label>
                      <Input
                        value={sec.heading}
                        onChange={(e) => setEditingPost({
                          ...editingPost,
                          sections: editingPost.sections.map((s, i) => i === sIdx ? { ...s, heading: e.target.value } : s)
                        })}
                        placeholder="Ej: Empezar con un plan claro"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Cuerpo de la Sección (Párrafos, uno por línea)</Label>
                      <Textarea
                        value={sec.body.join('\n')}
                        onChange={(e) => setEditingPost({
                          ...editingPost,
                          sections: editingPost.sections.map((s, i) => i === sIdx ? { ...s, body: e.target.value.split('\n').filter(Boolean) } : s)
                        })}
                        rows={4}
                        placeholder="Escribí los párrafos. Cada salto de línea creará un párrafo separado..."
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Checklist */}
              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold text-slate-800">Checklist recomendada</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingPost({
                      ...editingPost,
                      checklist: [...(editingPost.checklist || []), '']
                    })}
                  >
                    <PlusCircle className="w-4 h-4 mr-2" /> Agregar ítem
                  </Button>
                </div>

                {(editingPost.checklist || []).map((item, cIdx) => (
                  <div key={cIdx} className="flex gap-2 items-center">
                    <Input
                      value={item}
                      onChange={(e) => setEditingPost({
                        ...editingPost,
                        checklist: editingPost.checklist?.map((x, i) => i === cIdx ? e.target.value : x)
                      })}
                      placeholder="Ej: Definir la cantidad de invitados"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => setEditingPost({
                        ...editingPost,
                        checklist: editingPost.checklist?.filter((_, i) => i !== cIdx)
                      })}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>

              {/* Editor buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t">
                <Button
                  onClick={() => setEditingPost(null)}
                  variant="outline"
                  disabled={blogActionLoading}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={() => handleSavePost(editingPost)}
                  disabled={blogActionLoading || !editingPost.title || !editingPost.slug}
                  className="min-w-32"
                >
                  {blogActionLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Guardar
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={saveNow} disabled={saving} className="min-w-44">
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Guardar ahora
        </Button>
      </div>
    </div>
  );
}
