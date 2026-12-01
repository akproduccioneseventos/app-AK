'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2, BarChart3, Martini, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { getBarraTecnologicaDashboard } from '@/app/actions/fiesta/barra-tecnologica.actions';
import type { BarTechnologyDashboard } from '@/types/barra-tecnologica';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { BotonComoFunciona } from '@/components/tutorial/BotonComoFunciona';

export default function BarraStatsPage() {
  const params = useParams();
  const fiestaId = params.fiestaId as string;
  const [dashboard, setDashboard] = useState<BarTechnologyDashboard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await getBarraTecnologicaDashboard(fiestaId);
        if (res.success && res.data) {
          setDashboard(res.data);
          setLoadError(null);
        } else {
          setLoadError(res.error || 'No se pudieron cargar las estadísticas de la barra.');
        }
      } catch (err: any) {
        setLoadError(err?.message || 'Error de conexión al cargar estadísticas.');
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [fiestaId]);

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-zinc-950"><Loader2 className="w-10 h-10 animate-spin text-rose-500" /></div>;
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-white p-6 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-rose-500" />
        <h1 className="text-xl font-bold">Error al cargar estadísticas</h1>
        <p className="text-sm text-zinc-400 max-w-md">{loadError}</p>
        <button onClick={() => window.location.reload()} className="px-4 py-2 bg-rose-600 rounded-lg text-xs font-bold hover:bg-rose-500">Reintentar</button>
      </div>
    );
  }

  const orders = dashboard?.orders || [];
  const delivered = orders.filter(o => o.status === 'entregado');
  const canceled = orders.filter(o => o.status === 'cancelado');

  // Tragos consumidos
  const drinksCount = delivered.reduce((acc, o) => {
    acc[o.drinkName] = (acc[o.drinkName] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const sortedDrinks = Object.entries(drinksCount).sort((a, b) => b[1] - a[1]);
  const maxDrink = sortedDrinks[0]?.[1] || 1;
  const drinksWithStock = (dashboard?.drinks || []).filter((d) => typeof d.stockDisponible === 'number');
  const lowOrEmptyDrinks = drinksWithStock.filter((d) => (d.stockDisponible ?? 0) <= 5);

  return (
    <main className="min-h-screen bg-zinc-950 text-slate-100 p-6 md:p-12">
      <div className="max-w-5xl mx-auto space-y-8">

        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
              <BarChart3 className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-black tracking-tight text-white">Estadísticas de la Barra</h1>
              <p className="text-zinc-400">{dashboard?.eventName}</p>
            </div>
          </div>
          <BotonComoFunciona clave="barman" variant="dark" />
        </header>

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                <Martini className="w-4 h-4 text-rose-400" /> Total Consumidos
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-5xl font-black text-white">{delivered.length}</p>
              <p className="text-sm text-zinc-500 mt-1">Tragos entregados a los invitados</p>
            </CardContent>
          </Card>

          <Card className="bg-white/5 border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" /> Promedio
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-5xl font-black text-white">
                {delivered.length > 0 && orders.length > 0
                  ? Math.round((delivered.length / orders.length) * 100)
                  : 0}%
              </p>
              <p className="text-sm text-zinc-500 mt-1">Tasa de finalización de pedidos</p>
            </CardContent>
          </Card>

          <Card className="bg-white/5 border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Cancelados
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-5xl font-black text-white">{canceled.length}</p>
              <p className="text-sm text-zinc-500 mt-1">Pedidos que fueron cancelados</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Tragos Más Consumidos */}
          <Card className="bg-white/5 border-white/10 col-span-1">
            <CardHeader>
              <CardTitle className="text-xl font-black text-white">Ranking de Tragos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {sortedDrinks.length === 0 ? (
                <p className="text-sm text-zinc-500">Todavía no hay tragos registrados.</p>
              ) : (
                sortedDrinks.map(([name, count], idx) => (
                  <div key={name} className="space-y-2">
                    <div className="flex justify-between text-sm font-bold">
                      <span className="text-zinc-200">
                        {idx === 0 && '🥇 '}
                        {idx === 1 && '🥈 '}
                        {idx === 2 && '🥉 '}
                        {name}
                      </span>
                      <span className="text-rose-400">{count} entregados</span>
                    </div>
                    <Progress value={(count / maxDrink) * 100} className="h-2 bg-zinc-800" indicatorClassName="bg-rose-500" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Alertas de Stock (sólo cuando la barra tiene stock real por trago) */}
          {drinksWithStock.length > 0 && (
            <Card className="bg-white/5 border-white/10 col-span-1">
              <CardHeader>
                <CardTitle className="text-xl font-black text-white flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-400" /> Stock real de tragos
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {lowOrEmptyDrinks.length > 0 ? (
                  lowOrEmptyDrinks.map((drink) => (
                    <div
                      key={drink.id}
                      className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm"
                    >
                      <span className="font-bold text-amber-100">{drink.nombre}</span>
                      <span className="font-black text-amber-300">
                        {(drink.stockDisponible ?? 0) <= 0 ? 'Agotado' : `${drink.stockDisponible} disp.`}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center p-6 text-center bg-emerald-500/10 rounded-2xl border border-emerald-500/20">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
                    <p className="text-sm font-bold text-emerald-400">Todos los tragos con stock disponible</p>
                    <p className="text-xs text-emerald-300/80 mt-1">
                      {drinksWithStock.length} tragos con control de stock activo
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

      </div>
    </main>
  );
}
