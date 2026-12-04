'use client';
import { AvisoDeDatos } from '@/components/legal/AvisoDeDatos';

import { useCallback, useEffect, useRef, useState } from 'react';
import NextImage from 'next/image';
import {
  BellRing,
  Camera,
  CheckCircle2,
  Loader2,
  Martini,
  Shuffle,
  Wine,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  cancelBarDrinkOrder,
  changeBarDrinkOrder,
  createBarDrinkOrder,
  getGuestBarOrders,
  getPublicBarraTecnologicaDashboard,
  uploadBarMagicPhoto,
} from '@/app/actions/fiesta/barra-tecnologica.actions';
import type { BarDrinkOrder, PublicBarTechnologyDashboard } from '@/types/barra-tecnologica';
import type { Invitado, Trago } from '@/types/fiesta';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface MiniQuioscoProps {
  fiestaId: string;
  guest: Pick<Invitado, 'id' | 'nombre' | 'tableNumber'> & { categoria?: string };
  guestAccessToken: string;
  canShareToSocial: boolean;
  onClose: () => void;
}

const ORDER_STATUS: Record<string, string> = {
  nuevo: 'Pedido recibido',
  preparando: 'En preparacion',
  listo: 'Listo para retirar',
};

export function MiniQuiosco({ fiestaId, guest, guestAccessToken, canShareToSocial, onClose }: MiniQuioscoProps) {
  const { toast } = useToast();
  const [dashboard, setDashboard] = useState<PublicBarTechnologyDashboard | null>(null);
  const [myOrders, setMyOrders] = useState<BarDrinkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const esMenor = Boolean(guest.categoria && guest.categoria !== 'Adulto');
  const [selectedDrink, setSelectedDrink] = useState<Trago | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<'con_alcohol' | 'sin_alcohol'>(
    esMenor ? 'sin_alcohol' : 'con_alcohol',
  );
  const [drinkToChange, setDrinkToChange] = useState<BarDrinkOrder | null>(null);
  const [isOrdering, setIsOrdering] = useState(false);
  const [isCanceling, setIsCanceling] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [readyDrinkAlert, setReadyDrinkAlert] = useState<{ id: string; drinkName: string } | null>(null);
  const prevOrderStatusRef = useRef<Record<string, string> | null>(null);

  const loadData = useCallback(async () => {
    setLoadError(false);
    try {
      const [dashboardResult, ordersResult] = await Promise.all([
        getPublicBarraTecnologicaDashboard(fiestaId),
        getGuestBarOrders(fiestaId, guest.id, guestAccessToken),
      ]);
      if (!dashboardResult.success || !dashboardResult.data || !ordersResult.success) throw new Error('No se pudo cargar el quiosco.');
      const nextOrders = ordersResult.orders || [];
      const prevStatuses = prevOrderStatusRef.current;
      const newlyReady = prevStatuses !== null
        ? nextOrders.find((order) => order.status === 'listo' && prevStatuses[order.id] !== 'listo')
        : undefined;
      if (newlyReady && typeof navigator !== 'undefined') {
        navigator.vibrate?.([200, 100, 200]);
      }
      const nextStatuses: Record<string, string> = {};
      for (const order of nextOrders) {
        nextStatuses[order.id] = order.status;
      }
      prevOrderStatusRef.current = nextStatuses;
      setReadyDrinkAlert((current) => {
        if (newlyReady) return { id: newlyReady.id, drinkName: newlyReady.drinkName };
        if (current && !nextOrders.some((order) => order.id === current.id && order.status === 'listo')) {
          return null;
        }
        return current;
      });
      setDashboard(dashboardResult.data);
      setMyOrders(nextOrders);
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [fiestaId, guest.id, guestAccessToken]);

  useEffect(() => {
    loadData();
    const interval = window.setInterval(loadData, 5_000);
    return () => window.clearInterval(interval);
  }, [loadData]);

  const isSubmittingOrderRef = useRef(false);
  const currentClientRequestIdRef = useRef<string | null>(null);

  const submitOrder = async (drinkId: string) => {
    if (isSubmittingOrderRef.current) return;
    isSubmittingOrderRef.current = true;
    setIsOrdering(true);
    if (!currentClientRequestIdRef.current) {
      currentClientRequestIdRef.current = crypto.randomUUID();
    }
    const clientRequestId = currentClientRequestIdRef.current;
    try {
      const result = drinkToChange
        ? await changeBarDrinkOrder(fiestaId, drinkToChange.id, drinkId, guest.id, guestAccessToken, selectedVersion, clientRequestId)
        : await createBarDrinkOrder({
          fiestaId,
          drinkId,
          guestName: guest.nombre,
          guestId: guest.id,
          guestAccessToken,
          clientRequestId,
          tableNumber: guest.tableNumber,
          version: selectedVersion,
        });
      if (result.success) {
        currentClientRequestIdRef.current = null;
        toast({ title: 'Pedido registrado', description: 'Te avisaremos cuando este listo.' });
        setSelectedDrink(null);
        setDrinkToChange(null);
        void loadData().catch((e) => console.warn('[MiniQuiosco] loadData tras pedido:', e));
      } else {
        toast({ title: 'No se pudo registrar', description: result.error || 'Intentá nuevamente. Si el problema continúa, avisá al equipo de la barra.', variant: 'destructive' });
      }
    } catch {
      // Corte de señal: el mismo `clientRequestId` se reusa al reintentar, así el servidor no
      // lo anota dos veces si el primero había llegado.
      toast({ title: 'No se pudo confirmar el pedido', description: 'Se cortó la conexión. Fijate en "Mi pedido actual" antes de volver a pedir.', variant: 'destructive' });
      await loadData().catch(() => undefined);
    } finally {
      isSubmittingOrderRef.current = false;
      setIsOrdering(false);
    }
  };

  const handleCancel = async (orderId: string) => {
    setIsCanceling(orderId);
    try {
      const result = await cancelBarDrinkOrder(fiestaId, orderId, guest.id, guestAccessToken);
      if (result.success) {
        toast({ title: 'Pedido cancelado', description: 'Tu pedido fue cancelado.' });
      } else {
        toast({ title: 'No se pudo cancelar', description: 'Intentá nuevamente. Si el problema continúa, avisá al equipo de la barra.', variant: 'destructive' });
      }
    } catch {
      // Se cortó la señal: no se sabe si llegó. No se dice "cancelado"; se vuelve a mirar
      // el pedido para mostrar cómo quedó de verdad (Codex, auditoría 82, BAR82-CANCEL).
      toast({ title: 'No se pudo cancelar', description: 'Se cortó la conexión. Fijate cómo quedó tu pedido y, si sigue, probá de nuevo.', variant: 'destructive' });
    } finally {
      // El botón se libera SIEMPRE, aunque falle la recarga.
      setIsCanceling(null);
      await loadData().catch(() => undefined);
    }
  };

  const handleMediaUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('fiestaId', fiestaId);
      formData.append('authorName', guest.nombre);
      formData.append('caption', 'Brindis desde la barra');
      formData.append('followConfirmed', 'true');
      formData.append('file', file);
      formData.append('source', 'kiosco');
      const result = await uploadBarMagicPhoto(formData);
      toast(result.success
        ? {
            title: 'Recuerdo enviado',
            // Lo que pasó de verdad con el muro: publicada, esperando al equipo, o solo guardada.
            description: result.publicacion === 'pendiente_aprobacion'
              ? 'Tu foto quedó guardada y espera la aprobación del equipo para salir en el muro.'
              : result.publicacion === 'sin_publicar'
                ? 'Tu foto quedó guardada.'
                : 'Tu foto aparecera en el muro social.',
          }
        : { title: 'No se pudo subir', description: 'Intentá nuevamente. Si el problema continúa, avisá al equipo de la barra.', variant: 'destructive' });
    } catch {
      toast({ title: 'No se pudo subir', description: 'Intenta nuevamente.', variant: 'destructive' });
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  const activeOrder = myOrders.find((order) => ['nuevo', 'preparando', 'listo'].includes(order.status));
  const accentColor = dashboard?.settings?.accentColor || '#b91c1c';
  const rawDrinks = dashboard?.drinks || [];
  // Los tragos agotados se muestran al final del carrusel
  const drinks = [...rawDrinks].sort((a, b) => {
    const aAgotado = a.stockDisponible !== undefined && a.stockDisponible <= 0;
    const bAgotado = b.stockDisponible !== undefined && b.stockDisponible <= 0;
    if (aAgotado === bAgotado) return 0;
    return aAgotado ? 1 : -1;
  });
  const availableDrinks = drinks.filter((d) => d.stockDisponible === undefined || d.stockDisponible > 0);
  const defaultVersionForDrink = (drink: Trago): 'con_alcohol' | 'sin_alcohol' => {
    if (esMenor) return 'sin_alcohol';
    if (!drink.recetaIngredientes?.length && drink.recetaIngredientesSinAlcohol?.length) {
      return 'sin_alcohol';
    }
    return 'con_alcohol';
  };
  const chooseRandomDrink = () => {
    if (availableDrinks.length) {
      const chosen = availableDrinks[Math.floor(Math.random() * availableDrinks.length)];
      setSelectedDrink(chosen);
      setSelectedVersion(defaultVersionForDrink(chosen));
    }
  };

  if (isLoading) {
    return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950 p-6 text-center text-white" role="status" aria-live="polite"><div><Loader2 className="mx-auto h-10 w-10 animate-spin" /><p className="mt-4 text-sm font-medium text-slate-200">Estamos preparando el quiosco de tragos.</p></div></div>;
  }

  if (loadError) {
    return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950 p-6 text-center text-white"><div className="max-w-sm"><h2 className="text-xl font-black">No pudimos abrir el quiosco</h2><p className="mt-3 text-sm text-slate-300">Intentá nuevamente. Si el problema continúa, avisá al equipo de la barra.</p><div className="mt-5 flex justify-center gap-3"><Button variant="outline" onClick={onClose}>Cerrar</Button><Button onClick={() => { setIsLoading(true); loadData(); }} className="bg-white text-slate-950 hover:bg-slate-200">Reintentar</Button></div></div></div>;
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50 text-slate-950">
      <header className="flex min-h-16 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm">
        <div><p className="text-xs font-black uppercase tracking-widest text-slate-500">Barra tecnologica</p><h2 className="mt-1 text-lg font-black">Quiosco de tragos</h2></div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar quiosco" className="rounded-lg"><X className="h-5 w-5" /></Button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-6">
          {readyDrinkAlert && (
            <div
              role="alert"
              aria-live="assertive"
              className="flex items-start justify-between gap-3 rounded-2xl border-2 border-emerald-400 bg-emerald-600 p-5 text-white shadow-lg"
            >
              <div className="flex items-start gap-3">
                <BellRing className="mt-0.5 h-7 w-7 flex-none animate-bounce" />
                <p className="text-lg font-black leading-snug">
                  ¡Tu {readyDrinkAlert.drinkName} está listo! Retiralo en la barra
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setReadyDrinkAlert(null)}
                aria-label="Cerrar aviso de trago listo"
                className="h-8 w-8 flex-none text-white hover:bg-emerald-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
          {activeOrder && <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start gap-3"><div className="grid h-11 w-11 flex-none place-items-center rounded-lg bg-slate-100" style={{ color: accentColor }}>{activeOrder.status === 'nuevo' && <BellRing className="h-5 w-5" />}{activeOrder.status === 'preparando' && <Loader2 className="h-5 w-5 animate-spin" />}{activeOrder.status === 'listo' && <CheckCircle2 className="h-5 w-5" />}</div><div className="min-w-0 flex-1"><p className="text-xs font-black uppercase tracking-widest text-slate-500">Mi pedido actual</p><p className="mt-1 text-lg font-black">{activeOrder.drinkName}</p><p className="mt-1 text-sm font-bold" style={{ color: accentColor }}>{ORDER_STATUS[activeOrder.status] || activeOrder.status}</p></div></div>{activeOrder.status === 'nuevo' && <div className="mt-4 grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => handleCancel(activeOrder.id)} disabled={isCanceling === activeOrder.id} className="min-h-11 rounded-lg border-red-200 text-red-700 hover:bg-red-50">{isCanceling === activeOrder.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cancelar'}</Button><Button variant="outline" onClick={() => setDrinkToChange(activeOrder)} className="min-h-11 rounded-lg">Cambiar trago</Button></div>}{activeOrder.status === 'preparando' && <p className="mt-3 text-sm text-slate-600">El barman ya lo está preparando: ya no se puede cancelar ni cambiar.</p>}</section>}

          {canShareToSocial && <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><p className="text-xs font-black uppercase tracking-widest text-slate-500">Muro social</p><p className="mt-1 text-sm text-slate-600">Compartí una foto o video de tu brindis.</p></div><label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-bold hover:bg-slate-50"><Camera className="h-4 w-4" />{isUploading ? 'Subiendo...' : 'Subir recuerdo'}<input type="file" accept="image/*,video/*" onChange={handleMediaUpload} disabled={isUploading} className="sr-only" /></label></div></section>}

          <section><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-widest text-slate-500">Carta</p><h3 className="mt-1 text-2xl font-black">Elegí tu trago</h3></div>{!activeOrder && availableDrinks.length > 1 && <Button variant="outline" onClick={chooseRandomDrink} className="min-h-10 rounded-lg"><Shuffle className="mr-2 h-4 w-4" />Sugerirme uno</Button>}</div>{/* Carrusel de tragos. Antes era una grilla quieta de dos columnas con la foto
            del tamano de una estampilla: el trago no se veia, se leia. Ahora las
            tarjetas se pasan de costado con el dedo y se acomodan solas al soltar,
            igual que en la pantalla grande del salon.

            Las tarjetas miden 78% del ancho a proposito, para que asome la
            siguiente: si ocupan todo, el invitado cree que hay un solo trago. */}
          <div
            className="-mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Carta de tragos"
          >
            {drinks.map((drink) => {
              const isAgotado = drink.stockDisponible !== undefined && drink.stockDisponible <= 0;
              return (
                <article
                  key={drink.id}
                  className={`flex w-[78%] max-w-xs flex-none snap-center flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:w-64 transition-all ${
                    isAgotado ? 'bg-slate-100 opacity-60 grayscale border-slate-300' : ''
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                    {drink.imageUrl ? (
                      <NextImage src={drink.imageUrl} alt={drink.nombre} fill className="object-cover" unoptimized />
                    ) : (
                      /* Sin foto cargada no se deja un hueco gris: se arma una tarjeta
                         con el color de la fiesta y el trago bien grande. */
                      <div
                        className="grid h-full place-items-center"
                        style={{ background: `linear-gradient(135deg, ${accentColor}22, ${accentColor}55)` }}
                      >
                        <Wine className="h-16 w-16" style={{ color: accentColor }} />
                      </div>
                    )}
                    {isAgotado && (
                      <span className="absolute bottom-3 left-3 rounded-lg bg-black/80 px-2.5 py-1 text-xs font-black uppercase text-amber-300">
                        Agotado
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-lg font-black leading-tight text-slate-900">{drink.nombre}</p>
                    {drink.ingredientes?.length ? (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-snug text-slate-500">
                        {drink.ingredientes.join(', ')}
                      </p>
                    ) : null}
                    {/* El boton va abajo de todo y ocupa el ancho: se alcanza con el
                        pulgar y se toca sin apuntar, que es como se usa en una fiesta. */}
                    <Button
                      onClick={() => {
                        setSelectedDrink(drink);
                        setSelectedVersion(defaultVersionForDrink(drink));
                      }}
                      disabled={(Boolean(activeOrder) && !drinkToChange) || isAgotado}
                      data-testid="boton-pedir-trago"
                      className="mt-4 min-h-12 w-full rounded-xl text-base font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                      style={!isAgotado ? { backgroundColor: accentColor } : undefined}
                    >
                      {isAgotado ? 'Agotado' : drinkToChange ? 'Elegir para cambiar' : 'Pedir'}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
          {drinks.length === 0 && <p className="mt-4 rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-500">La carta todavía no esta disponible.</p>}</section>
        </div>
      </div>

      <Dialog open={Boolean(selectedDrink || drinkToChange)} onOpenChange={(open) => { if (!open) { setSelectedDrink(null); setDrinkToChange(null); } }}>
        <DialogContent className="w-[calc(100%-2rem)] rounded-lg border-slate-200 bg-white text-slate-950 sm:max-w-md">
          <DialogHeader><DialogTitle className="text-xl font-black">{drinkToChange ? 'Cambiar trago' : 'Confirmar pedido'}</DialogTitle></DialogHeader>
          {selectedDrink ? (
            <div className="py-3">
              <div className="grid h-14 w-14 place-items-center rounded-lg bg-slate-100" style={{ color: accentColor }}>
                <Martini className="h-7 w-7" />
              </div>
              <p className="mt-4 text-lg font-black">
                {selectedVersion === 'sin_alcohol' && selectedDrink.nombreSinAlcohol
                  ? selectedDrink.nombreSinAlcohol
                  : selectedDrink.nombre}
              </p>
              <p className="mt-1 text-sm text-slate-500">Se preparará a nombre de {guest.nombre}.</p>

              {/* Botones Con alcohol / Sin alcohol */}
              <div className="mt-4 flex flex-col gap-2.5">
                {!esMenor && (
                  <Button
                    type="button"
                    variant={selectedVersion === 'con_alcohol' ? 'default' : 'outline'}
                    onClick={() => setSelectedVersion('con_alcohol')}
                    className="min-h-12 w-full justify-between px-4 text-left font-bold"
                  >
                    <span>Con alcohol</span>
                    <span className="text-xs opacity-75">Solo mayores de 18</span>
                  </Button>
                )}
                {Boolean(selectedDrink.recetaIngredientesSinAlcohol && selectedDrink.recetaIngredientesSinAlcohol.length > 0) && (
                  <Button
                    type="button"
                    variant={selectedVersion === 'sin_alcohol' ? 'default' : 'outline'}
                    onClick={() => setSelectedVersion('sin_alcohol')}
                    className="min-h-12 w-full justify-between px-4 text-left font-bold"
                  >
                    <div className="flex flex-col text-left">
                      <span>{selectedDrink.nombreSinAlcohol || 'Sin alcohol'}</span>
                      {selectedDrink.nombreSinAlcohol && (
                        <span className="text-[11px] font-normal opacity-75">Sabor distinto, sin alcohol</span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-emerald-600">0% alcohol</span>
                  </Button>
                )}
              </div>

              {/* Receta */}
              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-bold uppercase tracking-wider text-slate-400">
                  Receta {selectedVersion === 'con_alcohol' ? 'con alcohol' : 'sin alcohol'}:
                </p>
                <p className="mt-1">
                  {selectedVersion === 'con_alcohol'
                    ? (selectedDrink.ingredientes?.join(', ') || 'Ingredientes clásicos')
                    : (selectedDrink.recetaSinAlcohol?.join(', ') || 'Receta sin alcohol')}
                </p>
              </div>
            </div>
          ) : (
            <p className="py-3 text-sm leading-relaxed text-slate-600">Elegí el nuevo trago de la carta para cambiar tu pedido actual.</p>
          )}
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => { setSelectedDrink(null); setDrinkToChange(null); }} className="min-h-11 rounded-lg">Cancelar</Button><Button onClick={() => selectedDrink && submitOrder(selectedDrink.id)} disabled={!selectedDrink || isOrdering || (esMenor && !selectedDrink.recetaIngredientesSinAlcohol?.length)} data-testid="boton-confirmar-pedido" className="min-h-11 rounded-lg text-white" style={{ backgroundColor: accentColor }}>{isOrdering ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar'}</Button></div>
        </DialogContent>
      </Dialog>
      <div className="pt-2 text-center"><AvisoDeDatos para="invitado" /></div>
</div>
  );
}
