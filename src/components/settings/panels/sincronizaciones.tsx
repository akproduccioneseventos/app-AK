'use client';

import { LimpiarAgenda } from '@/components/settings/LimpiarAgenda';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  MinusCircle,
  ExternalLink,
  Zap,
  RefreshCw,
  Share2,
  Calendar,
  MessageCircle,
  CreditCard,
  Music,
  Video,
  Globe,
  TrendingUp,
  Sliders,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  getEstadoConexiones,
  probarConexionInstagramAction,
  type ResumenConexion,
} from '@/app/actions/conexiones-estado.actions';
import { sincronizarHistorialRedesAction } from '@/app/actions/social-history';

type Historial = NonNullable<ResumenConexion['historial']>;

/**
 * Estado del historial de Instagram, sacado de lo que el servidor guarda (intento, error, completo).
 * "En curso" no existe: el servidor no expone ninguna operacion activa, asi que no se inventa.
 */
function estadoHistorialInstagram(h?: Historial): {
  tipo: 'completo' | 'fallo' | 'parcial' | 'no-iniciado';
  texto: string;
  detalle?: string;
} {
  if (h?.completo) return { tipo: 'completo', texto: 'Historial completo' };
  if (h?.error) return { tipo: 'fallo', texto: 'La última sincronización falló', detalle: h.error };
  if (h?.ultimaSincronizacion) {
    return { tipo: 'parcial', texto: `Historial parcial: ${h.totalPublicaciones || 0} publicaciones traídas` };
  }
  return { tipo: 'no-iniciado', texto: 'Todavía no se sincronizó el historial' };
}

export default function SincronizacionesPage() {
  const [conexiones, setConexiones] = useState<ResumenConexion[] | null>(null);
  const [errorLectura, setErrorLectura] = useState(false);
  const [lecturaIncompleta, setLecturaIncompleta] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<'todas' | 'conectada' | 'falta-configurarla' | 'no-se-usa'>('todas');
  const [probandoInstagram, setProbandoInstagram] = useState(false);
  const [sincronizandoHistorial, setSincronizandoHistorial] = useState(false);
  const [resultadoInstagram, setResultadoInstagram] = useState<{
    probado: boolean;
    success: boolean;
    estado: 'conectada' | 'falta-configurarla' | 'fallando';
    motivo: string;
    detalle?: string;
  } | null>(null);
  const [mostrarGuiaInstagram, setMostrarGuiaInstagram] = useState(false);

  const sincronizarInstagramCompleto = async () => {
    try {
      setSincronizandoHistorial(true);
      const res = await sincronizarHistorialRedesAction({ forceFull: true });
      const erroresRed = (res.detallesPorRed || [])
        .filter((d) => Boolean(d.error))
        .map((d) => `${d.red}: ${d.error}`)
        .join(' | ');
      const huboErrorSinDatos =
        !res.success ||
        ((res.totalLeidas || 0) === 0 && (res.totalImportadas || 0) === 0 && erroresRed.length > 0);

      if (!huboErrorSinDatos) {
        setResultadoInstagram({
          probado: true,
          success: true,
          estado: 'conectada',
          motivo: '¡Historial sincronizado con éxito!',
          detalle: res.mensaje,
        });
        const actualizadas = await getEstadoConexiones();
        setConexiones(actualizadas);
        setLecturaIncompleta(
          Boolean(
            (actualizadas as any)?.lecturaIncompleta ||
            actualizadas.some((c) => Boolean(c.lecturaIncompleta)),
          ),
        );
      } else {
        setResultadoInstagram({
          probado: true,
          success: false,
          estado: 'fallando',
          motivo: 'No se pudo completar la sincronización del historial.',
          detalle: erroresRed || res.error || res.mensaje,
        });
      }
    } catch (err: any) {
      setResultadoInstagram({
        probado: true,
        success: false,
        estado: 'fallando',
        motivo: 'Ocurrió un error al sincronizar.',
        detalle: err?.message || 'Verificá tu conexión a internet.',
      });
    } finally {
      setSincronizandoHistorial(false);
    }
  };

  const probarInstagram = async () => {
    try {
      setProbandoInstagram(true);
      const res = await probarConexionInstagramAction();
      setResultadoInstagram({
        probado: true,
        success: res.success,
        estado: res.estado,
        motivo: res.motivo,
        detalle: res.detalle,
      });
    } catch (err: any) {
      setResultadoInstagram({
        probado: true,
        success: false,
        estado: 'fallando',
        motivo: `Error al ejecutar la prueba: ${err?.message || 'Error desconocido'}`,
      });
    } finally {
      setProbandoInstagram(false);
    }
  };

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const data = await getEstadoConexiones();
      setConexiones(data);
      setLecturaIncompleta(
        Boolean(
          (data as any)?.lecturaIncompleta ||
          data.some((c) => Boolean(c.lecturaIncompleta)),
        ),
      );
      setErrorLectura(false);
    } catch (err) {
      console.error('Error al cargar conexiones:', err);
      setErrorLectura(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const sinDatos = conexiones === null;
  const lista = conexiones ?? [];
  const total = lista.length;
  const conectadas = lista.filter((c) => c.estado === 'conectada').length;
  const faltantes = lista.filter((c) => c.estado === 'falta-configurarla').length;
  const noUsa = lista.filter((c) => c.estado === 'no-se-usa').length;

  const filtradas = lista.filter((c) => {
    if (filtro === 'todas') return true;
    return c.estado === filtro;
  });

  return (
    <div className="container max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
          <Link href="/settings">
            <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:text-slate-800">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <Zap className="h-6 w-6 text-indigo-600" />
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">¿Qué está conectado?</h1>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {lecturaIncompleta
                ? 'No se pudo leer el estado de las conexiones. Probá de nuevo.'
                : `Estado real y transparente de las ${lista.length} integraciones y plataformas externas.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={cargarDatos}
            disabled={loading}
            className="gap-2 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </Button>
          <Link href="/settings/tareas-automaticas">
            <Button size="sm" variant="outline" className="gap-2 text-amber-700 border-amber-300 hover:bg-amber-50">
              <Zap className="h-4 w-4" />
              Tareas automáticas
            </Button>
          </Link>
        </div>
      </div>

      {sinDatos && loading && !errorLectura && (
        <p className="text-sm text-slate-500" role="status">Leyendo el estado de las conexiones...</p>
      )}
      {errorLectura && sinDatos && !loading && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-red-900">No pudimos leer el estado de las conexiones.</p>
          <Button size="sm" variant="outline" onClick={cargarDatos} className="gap-2 border-red-300 text-red-800 hover:bg-red-100">
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      )}
      {errorLectura && !sinDatos && (
        <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-amber-900">No se pudo actualizar; lo que ves puede estar desactualizado.</p>
          <Button size="sm" variant="outline" onClick={cargarDatos} disabled={loading} className="gap-2 border-amber-400 text-amber-900 hover:bg-amber-100">
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      )}
      {lecturaIncompleta && !errorLectura && (
        <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-amber-900">No se pudo leer el estado de las conexiones. Probá de nuevo.</p>
          <Button size="sm" variant="outline" onClick={cargarDatos} disabled={loading} className="gap-2 border-amber-400 text-amber-900 hover:bg-amber-100">
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      )}

      {/* Resumen de contadores */}
      {!sinDatos && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="col-span-full mb-4">
          <LimpiarAgenda />
        </div>
        <Card
          onClick={() => setFiltro('todas')}
          className={`cursor-pointer transition-all border-slate-200 shadow-sm ${
            filtro === 'todas' ? 'ring-2 ring-indigo-500 bg-indigo-50/20' : 'hover:bg-slate-50'
          }`}
        >
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-xs font-semibold text-slate-500">TOTAL PLATAFORMAS</CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-800">{total}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-slate-400">Servicios soportados</CardContent>
        </Card>

        <Card
          onClick={() => setFiltro('conectada')}
          className={`cursor-pointer transition-all border-emerald-200 bg-emerald-50/40 shadow-sm ${
            filtro === 'conectada' ? 'ring-2 ring-emerald-500' : 'hover:bg-emerald-50/70'
          }`}
        >
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-xs font-semibold text-emerald-700">CONECTADAS</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              {conectadas}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-emerald-600 font-medium">Funcionando activas</CardContent>
        </Card>

        <Card
          onClick={() => setFiltro('falta-configurarla')}
          className={`cursor-pointer transition-all border-amber-200 bg-amber-50/40 shadow-sm ${
            filtro === 'falta-configurarla' ? 'ring-2 ring-amber-500' : 'hover:bg-amber-50/70'
          }`}
        >
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-xs font-semibold text-amber-700">FALTA CONFIGURAR</CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-700 flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              {faltantes}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-amber-600 font-medium">Requieren datos o cuenta</CardContent>
        </Card>

        <Card
          onClick={() => setFiltro('no-se-usa')}
          className={`cursor-pointer transition-all border-slate-200 bg-slate-50/60 shadow-sm ${
            filtro === 'no-se-usa' ? 'ring-2 ring-slate-400' : 'hover:bg-slate-100/60'
          }`}
        >
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-xs font-semibold text-slate-600">NO SE USA</CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-600 flex items-center gap-2">
              <MinusCircle className="h-5 w-5 text-slate-500" />
              {noUsa}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-slate-500 font-medium">Opcionales desactivadas</CardContent>
        </Card>
      </div>

      )}

      {/* Lista de Conexiones */}
      {!sinDatos && (
      <Card className="border-slate-200 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-slate-50/70 border-b border-slate-200 py-4 px-6">
          <div className="flex items-center justify-between">
            <div>
              {/* no pasa nada si falla: la lista se muestra recién con datos cargados (!sinDatos). */}
              <CardTitle className="text-base font-bold text-slate-800">
                Plataformas e Integraciones Externas ({filtradas.length})
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                La pantalla nunca simula datos: si una conexión no tiene credenciales, lo declara con honestidad.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 divide-y divide-slate-100">
          {filtradas.map((c) => {
            const esConectada = c.estado === 'conectada';
            const esFaltante = c.estado === 'falta-configurarla';
            const esNoUsa = c.estado === 'no-se-usa';

            return (
              <React.Fragment key={c.id}>
                <div
                  className={`p-5 sm:p-6 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    esFaltante ? 'bg-amber-50/15' : esNoUsa ? 'bg-slate-50/30 opacity-80' : 'hover:bg-slate-50/40'
                  }`}
                >
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="font-bold text-base text-slate-900">{c.nombre}</span>
                    <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                      {c.categoria}
                    </span>

                    {esConectada && (
                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 gap-1 font-semibold text-xs">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        Conectada
                      </Badge>
                    )}
                    {esFaltante && (
                      <Badge className="bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-100 gap-1 font-bold text-xs">
                        <AlertCircle className="h-3 w-3 text-amber-600" />
                        Falta configurarla
                      </Badge>
                    )}
                    {esNoUsa && (
                      <Badge className="bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100 gap-1 font-medium text-xs">
                        <MinusCircle className="h-3 w-3 text-slate-400" />
                        No se usa
                      </Badge>
                    )}
                  </div>

                  {/* Detalle actual */}
                  <p className="text-xs text-slate-500 font-medium">
                    <strong className="text-slate-700">Estado actual: </strong>
                    {c.detalle}
                  </p>

                  {/* Qué se pierde si falta */}
                  {(esFaltante || esNoUsa) && (
                    <p className="text-sm text-slate-600 leading-relaxed">
                      <strong className="text-amber-800 font-semibold">Qué se pierde: </strong>
                      {c.queSePierdeSiFalta}
                    </p>
                  )}
                </div>

                {/* Botón de configurar y probar */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 md:pt-0">
                  {c.id === 'instagram' && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={probarInstagram}
                        disabled={probandoInstagram}
                        className="gap-2 font-medium border-pink-300 text-pink-700 hover:bg-pink-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${probandoInstagram ? 'animate-spin' : ''}`} />
                        {probandoInstagram ? 'Probando...' : 'Probar conexión'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={sincronizarInstagramCompleto}
                        disabled={sincronizandoHistorial}
                        className="gap-2 font-medium border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${sincronizandoHistorial ? 'animate-spin' : ''}`} />
                        {sincronizandoHistorial ? 'Sincronizando...' : 'Sincronizar historial'}
                      </Button>
                    </>
                  )}
                  {c.enlaceConfiguracion && (
                    <Link href={c.enlaceConfiguracion}>
                      <Button
                        size="sm"
                        variant={esFaltante ? 'default' : 'outline'}
                        className={`gap-2 font-medium ${
                          esFaltante
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            : 'text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {esConectada ? 'Administrar' : 'Configurar'}
                      </Button>
                    </Link>
                  )}
                </div>
              </div>

              {/* Guía y resultado específico de Instagram */}
              {c.id === 'instagram' && (
                <div className="p-4 bg-slate-50 border-t border-slate-100 space-y-3">
                  {/* Resumen del historial guardado */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-white rounded-lg border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Publicaciones guardadas:</span>
                      <strong className="text-slate-900 text-sm">{c.historial?.totalPublicaciones || 0} publicaciones</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Publicación más antigua:</span>
                      <strong className="text-slate-900 text-sm">
                        {c.historial?.fechaMasVieja
                          ? new Date(c.historial.fechaMasVieja).toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric' })
                          : 'Sin publicaciones'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Estado del historial:</span>
                      {(() => {
                        const est = estadoHistorialInstagram(c.historial);
                        if (est.tipo === 'completo') {
                          return (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              {est.texto}
                            </span>
                          );
                        }
                        return (
                          <span className={`inline-flex flex-col font-semibold ${est.tipo === 'fallo' ? 'text-red-700' : est.tipo === 'parcial' ? 'text-amber-700' : 'text-slate-600'}`}>
                            <span className="inline-flex items-center gap-1">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              {est.texto}
                            </span>
                            {est.detalle && <span className="text-xs font-normal opacity-90">Motivo: {est.detalle}</span>}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {resultadoInstagram && (
                    <div
                      className={`p-3 rounded-lg text-sm border flex items-start gap-2 ${
                        resultadoInstagram.success
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : resultadoInstagram.estado === 'fallando'
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      {resultadoInstagram.success ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold">{resultadoInstagram.motivo}</p>
                        {resultadoInstagram.detalle && (
                          <p className="text-xs mt-0.5 opacity-90">{resultadoInstagram.detalle}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setMostrarGuiaInstagram(!mostrarGuiaInstagram)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition"
                    >
                      {mostrarGuiaInstagram ? 'Ocultar guía de conexión' : '¿Cómo conectar Instagram paso a paso (sin saber programar)?'}
                    </button>
                  </div>

                  {mostrarGuiaInstagram && (
                    <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs text-slate-700 space-y-2">
                      <p className="font-bold text-slate-900 text-sm mb-1">Pasos para conectar tu cuenta de Instagram:</p>
                      <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                        <li>
                          <strong>Tener cuenta profesional:</strong> Asegurate de que tu cuenta de Instagram sea comercial o creadora y esté vinculada a la página de Facebook de AK Producciones.
                        </li>
                        <li>
                          <strong>Crear acceso en Meta:</strong> Entrá a <a href="https://developers.facebook.com" target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline">developers.facebook.com</a> con la misma cuenta de Facebook y creá una aplicación de tipo <em>Negocios</em>.
                        </li>
                        <li>
                          <strong>Generar clave de lectura:</strong> En el menú de Instagram, generá el token de acceso para leer publicaciones y convertilo en token de larga duración (dura 60 días).
                        </li>
                        <li>
                          <strong>Guardar en el servidor:</strong> Cargá el token de acceso y el número de cuenta de Instagram en los ajustes de conexiones del servidor.
                        </li>
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </React.Fragment>
          );
        })}
        </CardContent>
      </Card>
      )}
    </div>
  );
}
