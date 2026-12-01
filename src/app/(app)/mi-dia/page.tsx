import { getCrmLeadsForDashboard } from '@/app/actions/crm';
import { getHistorialAgentes } from '@/app/actions/agentes-autonomos';
import { buildWhatsAppLink } from '@/lib/commercial/contact';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { verifySession } from '@/lib/auth/session-token';
import { puede, PERMISOS } from '@/lib/auth/perfiles';
import { getFiestas } from '@/app/actions/fiesta/fiesta.actions';
import { esFiestaDemo } from '@/lib/events/event-ordering';
import { esFiestaSuspendida } from '@/lib/fiesta/revisar-fiestas';
import { diaCalendario } from '@/lib/reportes/rango-de-dias';
import { diasHastaEnUruguay, hoyEnUruguay } from '@/lib/utils';
import Link from 'next/link';
import {
  Bot,
  CheckCircle2,
  Calendar,
  ArrowRight,
  MessageSquare,
  Sparkles,
  Clock,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getParteDeLaManana, parteParaQuienMira } from '@/lib/automatico/parte-manana';
import { ParteDeLaMananaPlayer } from '@/components/mi-dia/ParteDeLaMananaPlayer';
import { MiDiaHubWrapper } from '@/components/panels/MiDiaHubWrapper';
import { PwaInstallPrompt } from '@/components/pwa-install-prompt';
import { PushNotificationPrompt } from '@/components/push-notification-prompt';

export const metadata: Metadata = {
  title: 'Mi Día',
  description: 'Panel de acciones y tareas diarias del equipo.',
};

interface AccionItem {
  id: string;
  tipo: 'cobro' | 'tarea' | 'reunion' | 'decision' | 'whatsapp';
  titulo: string;
  detalle?: string;
  categoria: 'hoy' | 'proximos_dias';
  fecha?: string;
  href?: string;
  whatsappUrl?: string;
  nombreCliente?: string;
  eventoNombre?: string;
}

export default async function MiDiaPage() {
  const session = await verifySession();
  if (!session.success || !session.user) {
    redirect('/login');
  }

  const verContabilidad = puede(session.user, PERMISOS.CONTABILIDAD);
  let fiestas: any[] = [];
  let errorFiestas = false;
  try {
    const rawFiestas = await getFiestas(false);
    fiestas = (rawFiestas || []).filter((f) => !esFiestaDemo(f) && !esFiestaSuspendida(f));
  } catch {
    errorFiestas = true;
    fiestas = [];
  }

  const hoy = new Date();
  const hoyStr = hoyEnUruguay(hoy);

  const accionesHoy: AccionItem[] = [];
  const accionesProximas: AccionItem[] = [];

  // Recorrer fiestas para identificar acciones reales
  for (const fiesta of fiestas) {
    const nombreFiesta = fiesta.configuracion?.nombreEvento || 'Evento';
    const nombreCliente = fiesta.configuracion?.clienteNombre || fiesta.configuracion?.protagonista1Nombre || nombreFiesta;
    const telefonoCliente = fiesta.configuracion?.telefonoAsistencia;

    // Tareas
    if (Array.isArray(fiesta.tareas)) {
      for (const tarea of fiesta.tareas) {
        if (!tarea.completada && tarea.texto) {
          const item: AccionItem = {
            id: `tarea_${fiesta.id}_${tarea.id || tarea.texto}`,
            tipo: 'tarea',
            titulo: `${tarea.texto}`,
            detalle: `En ${nombreFiesta}`,
            categoria: tarea.fechaLimite && tarea.fechaLimite <= hoyStr ? 'hoy' : 'proximos_dias',
            fecha: tarea.fechaLimite,
            href: `/fiestas/nueva/tareas?fiestaId=${fiesta.id}`,
            eventoNombre: nombreFiesta,
          };
          if (item.categoria === 'hoy') {
            accionesHoy.push(item);
          } else {
            accionesProximas.push(item);
          }
        }
      }
    }

    // Reuniones
    if (Array.isArray(fiesta.reuniones)) {
      for (const reunion of fiesta.reuniones) {
        if (reunion.fecha) {
          const diaReunion = diaCalendario(reunion.fecha);
          const esHoy = diaReunion === hoyStr;
          const esFutura = diaReunion ? diaReunion > hoyStr : new Date(reunion.fecha) >= hoy;
          if (esHoy || esFutura) {
            const item: AccionItem = {
              id: `reunion_${fiesta.id}_${reunion.id || reunion.fecha}`,
              tipo: 'reunion',
              titulo: `Reunión con ${nombreCliente}`,
              detalle: reunion.titulo || `Coordinación de ${nombreFiesta}`,
              categoria: esHoy ? 'hoy' : 'proximos_dias',
              fecha: reunion.fecha,
              href: `/fiestas/nueva/reuniones?fiestaId=${fiesta.id}`,
              eventoNombre: nombreFiesta,
            };
            if (esHoy) {
              accionesHoy.push(item);
            } else {
              accionesProximas.push(item);
            }
          }
        }
      }
    }

    // Cobros y cuotas
    if (verContabilidad && fiesta.planDePagos && Array.isArray(fiesta.planDePagos.cuotas)) {
      for (const cuota of fiesta.planDePagos.cuotas) {
        if (cuota.estado !== 'pagado' && cuota.monto) {
          const esFechaPasadaOHoy = cuota.fechaVencimiento && cuota.fechaVencimiento <= hoyStr;
          const montoFormateado = new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 }).format(cuota.monto);
          const item: AccionItem = {
            id: `cuota_${fiesta.id}_${cuota.id || cuota.descripcion || cuota.monto}`,
            tipo: 'cobro',
            titulo: `Cobrarle ${cuota.descripcion || 'la cuota'} de ${montoFormateado} a ${nombreCliente}`,
            detalle: nombreFiesta,
            categoria: esFechaPasadaOHoy ? 'hoy' : 'proximos_dias',
            fecha: cuota.fechaVencimiento,
            href: `/fiestas/nueva/plan-pagos?fiestaId=${fiesta.id}`,
            eventoNombre: nombreFiesta,
            nombreCliente,
          };
          if (esFechaPasadaOHoy) {
            accionesHoy.push(item);
          } else {
            accionesProximas.push(item);
          }
        }
      }
    }

    // Mensaje de WhatsApp preparado si hay teléfono
    if (telefonoCliente && fiesta.configuracion?.fechaEvento) {
      const diasRestantes = diasHastaEnUruguay(fiesta.configuracion.fechaEvento, hoy);
      if (diasRestantes >= 0 && diasRestantes <= 14) {
        const textoWA = `¡Hola ${nombreCliente}! Te escribo desde AK Producciones para coordinar los últimos detalles de ${nombreFiesta}. ¿Cómo vienen con los preparativos?`;
        accionesHoy.push({
          id: `wa_${fiesta.id}`,
          tipo: 'whatsapp',
          titulo: `Escribirle a ${nombreCliente} para coordinar detalles`,
          detalle: `Faltan ${diasRestantes} días para ${nombreFiesta}`,
          categoria: 'hoy',
          whatsappUrl: buildWhatsAppLink(telefonoCliente, textoWA),
          eventoNombre: nombreFiesta,
          nombreCliente,
        });
      }
    }
  }

  // Seguimiento proactivo de prospectos y presupuestos (Agente Comercial)
  if (puede(session.user, PERMISOS.CRM)) {
    try {
      const leads = await getCrmLeadsForDashboard();
      for (const lead of leads) {
        if (!lead.phone) continue;
        const fechaSeguimiento = lead.followUpDate ? lead.followUpDate.split('T')[0] : undefined;
        const necesitaSeguimiento = Boolean(fechaSeguimiento && fechaSeguimiento <= hoyStr);

        if (necesitaSeguimiento) {
          const textoWA = `¡Hola ${lead.name}! Te escribo de AK Producciones para ver cómo venís con la planificación de tu evento. ¿Pudiste ver la propuesta o te quedó alguna duda?`;
          accionesHoy.push({
            id: `lead_${lead.id}`,
            tipo: 'whatsapp',
            titulo: `Seguimiento de presupuesto: ${lead.name}`,
            detalle: `Agendado para hoy · ${lead.partyType || 'Evento'}`,
            categoria: 'hoy',
            whatsappUrl: buildWhatsAppLink(lead.phone, textoWA),
            nombreCliente: lead.name,
          });
        }
      }
    } catch {
      // Si falla la lectura de CRM no rompe la pantalla del día
    }
  }

  // Los saldos y la conciliación son plata: sólo los ve quien tiene contabilidad.
  const parte = parteParaQuienMira(await getParteDeLaManana(), verContabilidad);
  const historialAgentes = puede(session.user, PERMISOS.ADMINISTRACION)
    ? await getHistorialAgentes().catch(() => [])
    : [];


  return (
    <MiDiaHubWrapper>
    <div className="space-y-8 max-w-5xl mx-auto pb-20">
      {/* Volvieron del panel viejo (/admin, que ahora redirige acá): instalar la app y recibir avisos en el teléfono. */}
      <PwaInstallPrompt />
      <PushNotificationPrompt />
      {/* Encabezado sereno */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">Tu jornada de trabajo</p>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">Mi Día</h1>
          <p className="text-sm text-slate-500 mt-1">
            Las acciones organizadas para resolver con un toque, paso a paso.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="px-3 py-1.5 rounded-xl text-xs font-bold border-slate-200 bg-white shadow-sm">
            <Calendar className="w-3.5 h-3.5 mr-1.5 text-primary" />
            {new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Montevideo' })}
          </Badge>
        </div>
      </div>

      {/* Tarjeta de interacción con el asistente del Centro de Control (Orden 283) */}
      <Card className="rounded-2xl border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-purple-50/50 to-white shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-3 bg-indigo-600 text-white rounded-2xl shadow-md shadow-indigo-600/20 shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="font-black text-slate-900 text-base sm:text-lg">Hablar con AK</h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Consultá tus fiestas, dale indicaciones por voz o texto y coordiná tus eventos con el Asistente AK.
            </p>
          </div>
        </div>
        <Button
          asChild
          size="default"
          className="rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 w-full sm:w-auto shrink-0 min-h-[44px]"
        >
          <Link href="/centro-de-control">
            <Bot className="w-4 h-4 mr-2" />
            Hablar con AK
            <ArrowRight className="w-4 h-4 ml-2" />
          </Link>
        </Button>
      </Card>

      {/* El Parte de la Mañana por el Encargado */}
      <ParteDeLaMananaPlayer parte={parte} />

            {/* Qué hicieron los asistentes hoy (Dots de AK) */}
      {historialAgentes.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <Bot className="w-5 h-5 text-indigo-600" />
            Qué hicieron los asistentes hoy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {historialAgentes.slice(0, 6).map((reg) => (
              <div key={reg.id} className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-900">{reg.agenteId.replace('_', ' ')}</span>
                  <Badge variant={reg.estado === 'exito' ? 'outline' : 'secondary'} className="text-[10px]">
                    {reg.estado === 'exito' ? 'Activo' : 'Aviso'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{reg.hallazgos.join('. ') || 'Sin novedades'}</p>
                <div className="text-[10px] text-slate-400">
                  {new Date(reg.ejecutadoEn).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Montevideo' })} hs
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Acciones para hoy */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            Para hacer hoy
          </h2>
          <span className="text-xs font-bold text-slate-400">
            {errorFiestas ? 'Error al cargar' : `${accionesHoy.length} ${accionesHoy.length === 1 ? 'acción' : 'acciones'}`}
          </span>
        </div>

        {errorFiestas ? (
          <Card role="alert" className="rounded-2xl border-amber-300 bg-amber-50/70 p-8 text-center">
            <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto mb-2" />
            <p className="font-bold text-amber-900 text-base">No pudimos cargar las fiestas ahora.</p>
            <p className="text-xs text-amber-800 mt-1 mb-4">Ocurrió un problema al leer las tareas y eventos de hoy.</p>
            <Button asChild size="sm" variant="outline" className="rounded-xl border-amber-300 text-amber-900 hover:bg-amber-100">
              <Link href="/mi-dia">Reintentar</Link>
            </Button>
          </Card>
        ) : accionesHoy.length === 0 ? (
          <Card className="rounded-2xl border-dashed border-2 border-slate-200 bg-slate-50/50 p-8 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <p className="font-bold text-slate-700 text-base">Por hoy está todo al día</p>
            <p className="text-xs text-slate-500 mt-1">No hay acciones que requieran tu atención hoy.</p>
          </Card>
        ) : (
          <div className="space-y-3">
            {accionesHoy.map((accion) => (
              <Card key={accion.id} className="rounded-2xl border-slate-200 shadow-sm hover:shadow-md transition-all bg-white overflow-hidden">
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="font-bold text-slate-800 text-sm sm:text-base">{accion.titulo}</p>
                    {accion.detalle && (
                      <p className="text-xs text-slate-500 font-medium">{accion.detalle}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                    {accion.whatsappUrl ? (
                      <Button
                        asChild
                        size="sm"
                        className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                      >
                        <a href={accion.whatsappUrl} target="_blank" rel="noopener noreferrer">
                          <MessageSquare className="w-3.5 h-3.5" />
                          Abrir WhatsApp
                          <ExternalLink className="w-3 h-3 ml-0.5 opacity-70" />
                        </a>
                      </Button>
                    ) : accion.href ? (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="rounded-xl font-bold text-xs border-slate-300 hover:bg-slate-50 gap-1.5"
                      >
                        <Link href={accion.href}>
                          Ver
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Próximos días */}
      {accionesProximas.length > 0 && (
        <section className="space-y-4 pt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
              <Clock className="w-5 h-5 text-slate-500" />
              Más adelante
            </h2>
            <span className="text-xs font-bold text-slate-400">
              {accionesProximas.length} {accionesProximas.length === 1 ? 'acción' : 'acciones'}
            </span>
          </div>

          <div className="space-y-3">
            {accionesProximas.slice(0, 10).map((accion) => (
              <Card key={accion.id} className="rounded-2xl border-slate-100 bg-slate-50/70 shadow-none hover:bg-white hover:shadow-sm transition-all">
                <CardContent className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="font-semibold text-slate-700 text-sm">{accion.titulo}</p>
                    {accion.detalle && (
                      <p className="text-xs text-slate-400">{accion.detalle}</p>
                    )}
                  </div>

                  {accion.href && (
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="rounded-xl font-bold text-xs text-slate-500 hover:text-slate-800 self-end sm:self-auto"
                    >
                      <Link href={accion.href}>
                        Ver
                        <ArrowRight className="w-3 h-3 ml-1" />
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
    </MiDiaHubWrapper>
  );
}
