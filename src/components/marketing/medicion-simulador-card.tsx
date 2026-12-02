'use client';

import React, { useEffect, useState } from 'react';
import { getMedicionSimuladorMesAction } from '@/app/actions/marketing';
import type { ConteoMensualSimulador } from '@/lib/marketing/medicion-simulador';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Play, CheckCircle, Calendar, DollarSign } from 'lucide-react';

export function MedicionSimuladorCard() {
  const [data, setData] = useState<ConteoMensualSimulador | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMedicionSimuladorMesAction()
      .then(res => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => (
          <Card key={i} className="animate-pulse bg-slate-50 border-slate-200">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <div className="h-4 bg-slate-200 rounded w-1/2"></div>
              <div className="h-4 w-4 bg-slate-200 rounded-full"></div>
            </CardHeader>
            <CardContent>
              <div className="h-8 bg-slate-200 rounded w-1/3 mb-1"></div>
              <div className="h-3 bg-slate-200 rounded w-3/4"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const valores = data || { empezo: 0, termino: 0, coordinoReunion: 0, venta: 0, mes: '' };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card className="border-slate-200 shadow-sm bg-white hover:border-red-600/30 transition-all">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">Empezaron</CardTitle>
          <div className="p-2 bg-red-50 text-red-600 rounded-lg">
            <Play className="h-4 w-4" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-black text-slate-900">{valores.empezo}</div>
          <p className="text-xs text-slate-500 mt-1">Visitas que iniciaron el simulador este mes</p>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm bg-white hover:border-emerald-600/30 transition-all">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">Terminaron</CardTitle>
          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
            <CheckCircle className="h-4 w-4" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-black text-slate-900">{valores.termino}</div>
          <p className="text-xs text-slate-500 mt-1">Completaron todos los pasos</p>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm bg-white hover:border-blue-600/30 transition-all">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">Coordinaron reunión</CardTitle>
          <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
            <Calendar className="h-4 w-4" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-black text-slate-900">{valores.coordinoReunion}</div>
          <p className="text-xs text-slate-500 mt-1">Solicitaron cita por WhatsApp o agenda</p>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm bg-white hover:border-purple-600/30 transition-all">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">Ventas</CardTitle>
          <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
            <DollarSign className="h-4 w-4" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-black text-slate-900">{valores.venta}</div>
          <p className="text-xs text-slate-500 mt-1">Presupuestos concretados</p>
        </CardContent>
      </Card>
    </div>
  );
}
