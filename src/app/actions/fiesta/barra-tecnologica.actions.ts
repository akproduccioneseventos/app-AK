'use server';

import path from 'path';
import { LECTURA_COMPLETA } from '@/lib/fiesta/lectura-completa';
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { FiestaEnPlanificacion, Trago } from '@/types/fiesta';
import type { ServicioEmpresa } from '@/types/empresa';
import type {
  BarDrinkOrder,
  BarDrinkOrderStatus,
  BarStockMovement,
  BarTechnologyData,
  CierreDeBarraGuardado,
  AperturaDeBarraGuardada,
  BarTechnologyDashboard,
  BarTechnologySettings,
  CreateBarDrinkOrderInput,
  PublicBarTechnologyDashboard,
} from '@/types/barra-tecnologica';
import { defaultCartaTragosData } from '@/lib/fiesta-defaults';
import { mergeMasterTragosWithFiesta } from '@/lib/carta-tragos-master';
import { leerCartaTragosMaster } from '@/lib/carta-tragos/leer-carta-master';
import { getFiestaById, saveFiesta } from './fiesta.actions';
import { actualizarFiesta } from '@/lib/fiesta/actualizar-fiesta';
import { uploadToStorage } from '@/lib/firebase/storage';
import { AK_INSTAGRAM_HANDLE } from '@/lib/barra-tecnologica';
import { createSocialMediaPostFromUrlForStation } from '@/app/actions/social-gallery';
import { checkImageSafety } from '@/lib/social-fiesta/content-safety-ai';
import type { ResultadoRevisionImagen } from '@/lib/social-fiesta/content-review';
import { createEntertainmentAccessToken } from '@/lib/auth/entertainment-token';
import { calculateActualStockMovement, getBarScheduleError, isTruthyFollowConfirmation, isValidBarOrderTransition, normalizeBarTime } from '@/lib/barra-tecnologica';
import { limpiarCacheInsumos } from '@/lib/insumos/leer-insumos';
import { readData, writeData } from '@/lib/data-service';
import { AsyncMutex } from '@/lib/mutex';
import { mutateGenericJsonArray, mutateGenericJsonArrayConTransaccion } from '@/lib/generic-json-store';
import { preserveFiestaSecrets } from '@/lib/fiesta/get-fiesta-raw';
import * as logger from '@/lib/logger';
import {
  ajustesAlConteo,
  compararConElConteo,
  consumoPorPedidos,
  insumosDeLaBarra,
  type FilaDelCierre,
} from '@/lib/barra/cierre-de-barra';
import { requireEventPermission } from '@/lib/auth/event-access';
import { PERMISOS } from '@/lib/auth/perfiles';

import { enforcePublicRateLimit } from '@/lib/commercial/public-rate-limit';
import { sinBaseDisponible } from '@/lib/firebase/modo-local';

/**
 * Quién opera la barra desde la sesión (Codex, auditoría 66): la noche (el operador, sólo en su
 * fiesta) o insumos (dueño, secretaria). Antes alcanzaba cualquier sesión, y estas acciones
 * descuentan y reponen botellas.
 */
const PERMISO_DE_LA_BARRA = [PERMISOS.NOCHE, PERMISOS.INSUMOS] as const;


const BAR_ORDERS_COLLECTION = 'bar_drink_orders';
const MAX_BAR_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_BAR_VIDEO_SIZE = 60 * 1024 * 1024;

const DEFAULT_BAR_SETTINGS: BarTechnologySettings = {
  enabled: true,
  title: 'Barra tecnologica AK',
  subtitle: 'Elegí tu trago en la pantalla y el barman lo ve al instante.',
  guestPrompt: 'Toca un trago, confirma tu pedido y despues sacate una foto para el muro social.',
  barmanTitle: 'Pedidos de barra en vivo',
  hashtag: '#AKProducciones',
  instagramHandle: AK_INSTAGRAM_HANDLE,
  brandText: 'Compartí tu foto y etiquetá a AK Producciones',
  accentColor: '#dc2626',
  requireGuestName: false,
  allowPhotoCapture: true,
  autoPublishPhotos: true,
  showIngredients: true,
  showAlcoholFreeTag: true,
  showDrinkDescription: true,
  showDrinkVideo: true,
  requireSocialFollowForPhotos: true,
  socialFollowPrompt: 'Para subir tu foto al muro, primero seguinos en redes y despues confirma en la pantalla.',
};

function sanitizeText(value?: string, fallback = '', maxLength = 160) {
  return String(value || fallback).trim().slice(0, maxLength);
}

function sanitizeHashtag(value?: string) {
  const clean = sanitizeText(value, DEFAULT_BAR_SETTINGS.hashtag)
    .replace(/\s+/g, '')
    .replace(/[^#\w]/g, '');
  const withHash = clean.startsWith('#') ? clean : `#${clean || 'AKProducciones'}`;
  return withHash.length > 1 ? withHash : DEFAULT_BAR_SETTINGS.hashtag;
}

function getDefaultSettings(fiesta?: FiestaEnPlanificacion | null): BarTechnologySettings {
  const eventName = fiesta?.configuracion?.nombreEvento || 'la fiesta';
  return {
    ...DEFAULT_BAR_SETTINGS,
    title: `Barra tecnologica de ${eventName}`,
  };
}

function normalizeSettings(settings: Partial<BarTechnologySettings> | undefined, fiesta?: FiestaEnPlanificacion | null): BarTechnologySettings {
  const defaults = getDefaultSettings(fiesta);
  return {
    ...defaults,
    ...(settings || {}),
    hashtag: sanitizeHashtag(settings?.hashtag || defaults.hashtag),
    instagramHandle: sanitizeText(settings?.instagramHandle || defaults.instagramHandle),
    accentColor: sanitizeText(settings?.accentColor || defaults.accentColor),
    title: sanitizeText(settings?.title || defaults.title, defaults.title),
    subtitle: sanitizeText(settings?.subtitle || defaults.subtitle, defaults.subtitle),
    guestPrompt: sanitizeText(settings?.guestPrompt || defaults.guestPrompt, defaults.guestPrompt),
    barmanTitle: sanitizeText(settings?.barmanTitle || defaults.barmanTitle, defaults.barmanTitle),
    brandText: sanitizeText(settings?.brandText || defaults.brandText, defaults.brandText),
    socialFollowPrompt: sanitizeText(settings?.socialFollowPrompt || defaults.socialFollowPrompt, defaults.socialFollowPrompt, 220),
    enabled: settings?.enabled ?? defaults.enabled,
    requireGuestName: settings?.requireGuestName ?? defaults.requireGuestName,
    allowPhotoCapture: settings?.allowPhotoCapture ?? defaults.allowPhotoCapture,
    autoPublishPhotos: settings?.autoPublishPhotos ?? defaults.autoPublishPhotos,
    showIngredients: settings?.showIngredients ?? defaults.showIngredients,
    showAlcoholFreeTag: settings?.showAlcoholFreeTag ?? defaults.showAlcoholFreeTag,
    showDrinkDescription: settings?.showDrinkDescription ?? defaults.showDrinkDescription,
    showDrinkVideo: settings?.showDrinkVideo ?? defaults.showDrinkVideo,
    requireSocialFollowForPhotos: settings?.requireSocialFollowForPhotos ?? defaults.requireSocialFollowForPhotos,
    openingTime: normalizeBarTime(settings?.openingTime),
    closingTime: normalizeBarTime(settings?.closingTime),
  };
}

function getStoredBarData(fiesta: FiestaEnPlanificacion | null): BarTechnologyData {
  const stored = fiesta?.others?.barraTecnologica || {};
  return {
    ...stored,
    settings: normalizeSettings(stored.settings, fiesta),
    orders: Array.isArray(stored.orders) ? stored.orders : [],
  };
}

async function getDb(): Promise<Firestore | null> {
  if (sinBaseDisponible()) return null;
  try {
    const { dbAdmin } = await import('@/lib/firebase/server');
    return (dbAdmin as Firestore | null) || null;
  } catch {
    return null;
  }
}

async function getBarDrinks(fiesta: FiestaEnPlanificacion): Promise<Trago[]> {
  const masterItems = await leerCartaTragosMaster().catch(() => defaultCartaTragosData.items);
  const fiestaItems = fiesta.cartaTragos?.items || defaultCartaTragosData.items;
  const fechaEvento = fiesta.configuracion?.fechaEvento || (fiesta as any).eventDate;
  const merged = mergeMasterTragosWithFiesta(masterItems, fiestaItems, fechaEvento);

  const sorted = [...merged].sort((a, b) => {
    const aCustom = a.id?.startsWith('custom_') ? 1 : 0;
    const bCustom = b.id?.startsWith('custom_') ? 1 : 0;
    return bCustom - aCustom;
  });

  return sorted
    .filter((drink) => drink && drink.nombre)
    .map((drink) => ({
      ...drink,
      ingredientes: drink.ingredientes || [],
      stockDisponible: drink.stockDisponible,
    }));
}

let stockPromiseChain = Promise.resolve();

/**
 * Pone una tarea de stock en la cola, **y la cola sigue andando aunque la tarea falle**.
 *
 * **Por que.** Antes la cola se guardaba tal cual: si una tarea fallaba —un corte momentaneo
 * al guardar—, la cola quedaba **rechazada para siempre**, y cada pedido siguiente se colgaba
 * de ella y fallaba **sin llegar a intentar nada**. Un solo error dejaba la barra sin poder
 * descontar ni devolver botellas hasta reiniciar el servidor. Lo midio Codex el 23 de
 * setiembre de 2026.
 *
 * El que llama igual recibe el error de SU tarea: no se esconde. Lo que se limpia es solo la
 * cola, para el que viene despues.
 */
function enLaColaDeStock(tarea: () => Promise<void>): Promise<void> {
  const esta = stockPromiseChain.then(tarea);
  stockPromiseChain = esta.catch(() => undefined);
  return esta;
}
const INSUMOS_FILE = 'insumos.json';

/**
 * **Botellas que hay que devolver y no se pudo.**
 *
 * Cuando un pedido no se guarda, se devuelven las botellas que se habian descontado. Si
 * **tambien** falla esa devolucion, antes quedaba solo un aviso en el registro del servidor y
 * el stock quedaba bajo para siempre —marcando "sin stock" un trago que habia—. Lo marco Codex
 * el 23 de setiembre de 2026.
 *
 * Ahora la devolucion pendiente queda **anotada**, y **se reintenta sola** al llegar el
 * proximo pedido. Cada una se identifica por el pedido que la genero, y se saca de la lista
 * **antes** de devolver: si la devolucion vuelve a fallar se vuelve a anotar. Asi nunca se
 * devuelven dos veces las mismas botellas, que inflaria el stock.
 */
const DEVOLUCIONES_PENDIENTES_FILE = 'barra-devoluciones-pendientes.json';
type DevolucionPendiente = { pedido: string; movimientos: BarStockMovement[]; anotadaEn: string };

async function anotarDevolucionPendiente(pedido: string, movimientos: BarStockMovement[]) {
  // Con base, la lista se cambia adentro de una transaccion: el turno de abajo cuida un
  // solo servidor, y dos servidores anotando a la vez perdian una devolucion.
  if (await getDb()) {
    await mutateGenericJsonArray<DevolucionPendiente>(DEVOLUCIONES_PENDIENTES_FILE, (lista) =>
      lista.some((d) => d.pedido === pedido)
        ? null
        : [...lista, { pedido, movimientos, anotadaEn: new Date().toISOString() }]);
    return;
  }
  await enLaColaDeStock(async () => {
    const lista = await readData<DevolucionPendiente[]>(DEVOLUCIONES_PENDIENTES_FILE, []);
    if (lista.some((d) => d.pedido === pedido)) return;
    lista.push({ pedido, movimientos, anotadaEn: new Date().toISOString() });
    await writeData(DEVOLUCIONES_PENDIENTES_FILE, lista);
  });
}

async function notificarFallaDevolucionBarra(
  fallidos: Array<{ insumoId: string; nombre?: string; motivo: string }>,
) {
  if (fallidos.length === 0) return;
  let catalogo: ServicioEmpresa[] = [];
  if (fallidos.some((f) => !f.nombre)) {
    const { leerInsumosCrudos } = await import('@/lib/insumos/leer-insumos');
    catalogo = await leerInsumosCrudos().catch(() => []);
  }
  const detalle = fallidos.map((f) => {
    const nombre = f.nombre || catalogo.find((c) => c.id === f.insumoId)?.nombre || f.insumoId;
    return `${nombre} (${f.motivo})`;
  });
  logger.warn('[barra-tecnologica] botellas pendientes sin poder devolver:', { detalle });
  try {
    const { createNotification } = await import('@/lib/notifications/create-notification');
    // no-mira-el-resultado: aviso interno al panel; lo importante ya quedó guardado o registrado.
    await createNotification({
      tipo: 'alerta',
      titulo: 'Devolución de botellas pendiente en barra',
      mensaje: `No se pudieron devolver botellas de: ${detalle.join(', ')}. Quedaron pendientes para revisar en depósito.`,
      href: '/empresa/insumos',
      modulo: 'barra',
    });
  } catch (notifyErr) {
    logger.warn('[barra-tecnologica] no se pudo crear la notificación de devolución fallida:', notifyErr);
  }
}

async function reintentarDevolucionesPendientes() {
  const db = await getDb();
  if (db) {
    // Devolver las botellas y sacarlas de la lista es UNA sola operacion de la base (25 de
    // septiembre de 2026, lo marco Codex). Antes se vaciaba la lista y despues se devolvia:
    // un reinicio del servidor en el medio perdia la devolucion. Ahora, si algo se corta,
    // no paso nada y la lista sigue ahi para el proximo pedido. Si un insumo ya no existe o
    // tiene stock inválido, sus botellas quedan pendientes y se avisa al equipo (Orden 372 B5.2).
    let devueltas: DevolucionPendiente[] = [];
    const fallidos = new Map<string, { insumoId: string; nombre?: string; motivo: string }>();
    try {
      await mutateGenericJsonArrayConTransaccion<DevolucionPendiente>(
        DEVOLUCIONES_PENDIENTES_FILE,
        async (lista, transaction, base) => {
          devueltas = [];
          fallidos.clear();
          if (lista.length === 0) return null;
          const totales = new Map<string, number>();
          for (const pendiente of lista) {
            for (const mov of pendiente.movimientos || []) {
              if (!mov?.insumoId || !(mov.cantidad > 0)) continue;
              totales.set(mov.insumoId, (totales.get(mov.insumoId) || 0) + mov.cantidad);
            }
          }
          const ids = [...totales.keys()];
          const refs = ids.map((id) => base.collection('insumos').doc(id));
          const snapshots = refs.length > 0 ? await transaction.getAll(...refs) : [];
          const validIds = new Set<string>();
          snapshots.forEach((snapshot, index) => {
            const insumoId = ids[index];
            if (!snapshot.exists) {
              fallidos.set(insumoId, { insumoId, motivo: 'el insumo ya no existe en depósito' });
              return;
            }
            const data = snapshot.data();
            const rawDisponible = data?.cantidadDisponible;
            const available = rawDisponible === undefined || rawDisponible === null || rawDisponible === ''
              ? NaN
              : Number(rawDisponible);
            if (!Number.isFinite(available)) {
              fallidos.set(insumoId, {
                insumoId,
                nombre: data?.nombre ? String(data.nombre) : undefined,
                motivo: 'el stock no es un número válido',
              });
              return;
            }
            validIds.add(insumoId);
            transaction.update(snapshot.ref, { cantidadDisponible: available + (totales.get(insumoId) || 0) });
          });

          const restantes: DevolucionPendiente[] = [];
          for (const pendiente of lista) {
            const movs = pendiente.movimientos || [];
            const movsDevueltos = movs.filter((m) => m?.insumoId && m.cantidad > 0 && validIds.has(m.insumoId));
            const movsFallidos = movs.filter((m) => m?.insumoId && m.cantidad > 0 && fallidos.has(m.insumoId));
            if (movsDevueltos.length > 0) {
              devueltas.push({ ...pendiente, movimientos: movsDevueltos });
            }
            if (movsFallidos.length > 0) {
              restantes.push({ ...pendiente, movimientos: movsFallidos });
            }
          }
          return restantes;
        },
      );
    } catch (error) {
      logger.warn('[barra-tecnologica] no se pudieron devolver las botellas pendientes; quedan anotadas:', error);
      return;
    }
    if (devueltas.length > 0) {
      limpiarCacheInsumos();
      for (const d of devueltas) logger.info(`[barra-tecnologica] se devolvieron las botellas pendientes del pedido ${d.pedido}.`);
    }
    if (fallidos.size > 0) {
      await notificarFallaDevolucionBarra([...fallidos.values()]);
    }
    return;
  }

  // Sin base (modo local de pruebas): un solo servidor, con su turno. No se promete
  // durabilidad ante un corte: no hay donde guardarla.
  let pendientes: DevolucionPendiente[] = [];
  try {
    await enLaColaDeStock(async () => {
      pendientes = await readData<DevolucionPendiente[]>(DEVOLUCIONES_PENDIENTES_FILE, []);
      if (pendientes.length > 0) await writeData(DEVOLUCIONES_PENDIENTES_FILE, []);
    });
  } catch (error) {
    logger.warn('[barra-tecnologica] no se pudo leer la lista de devoluciones pendientes:', error);
    return;
  }
  const fallidosLocales: Array<{ insumoId: string; nombre?: string; motivo: string }> = [];
  for (const pendiente of pendientes) {
    try {
      const noDevueltos = await reponerStock(pendiente.movimientos);
      if (noDevueltos.length > 0) {
        fallidosLocales.push(...noDevueltos);
        await anotarDevolucionPendiente(
          pendiente.pedido,
          noDevueltos.map(({ insumoId, cantidad }) => ({ insumoId, cantidad })),
        );
      }
      if (noDevueltos.length < (pendiente.movimientos || []).length) {
        logger.info(`[barra-tecnologica] se devolvieron las botellas pendientes del pedido ${pendiente.pedido}.`);
      }
    } catch (error) {
      await anotarDevolucionPendiente(pendiente.pedido, pendiente.movimientos).catch(() => {
        logger.error('[barra-tecnologica] devolucion pendiente perdida, corregir a mano:', { ...pendiente, error });
      });
    }
  }
  if (fallidosLocales.length > 0) {
    await notificarFallaDevolucionBarra(fallidosLocales);
  }
}

function aggregateRecipe(
  drink: Trago,
  version: 'con_alcohol' | 'sin_alcohol' = 'sin_alcohol',
): Array<{ insumoId: string; cantidad: number }> {
  const totals = new Map<string, number>();
  const ingredients = version === 'con_alcohol'
    ? (drink.recetaIngredientes || [])
    : (drink.recetaIngredientesSinAlcohol || []);
  for (const ingredient of ingredients) {
    if (!ingredient.insumoId || ingredient.cantidad <= 0) continue;
    totals.set(ingredient.insumoId, (totals.get(ingredient.insumoId) || 0) + ingredient.cantidad);
  }
  return Array.from(totals, ([insumoId, cantidad]) => ({ insumoId, cantidad }));
}

/**
 * Descuenta las botellas del trago. Con `exigirCompleto` (el pedido del invitado), si un ingrediente
 * que se controla no alcanza no descuenta nada y tira el aviso: no se confirma un trago sin
 * ingredientes. El pedido manual del barman no lo exige: el barman ve las botellas de verdad.
 */
async function descontarStock(
  drink: Trago,
  opciones: { exigirCompleto?: boolean; version?: 'con_alcohol' | 'sin_alcohol' } = {},
): Promise<BarStockMovement[]> {
  const recipe = aggregateRecipe(drink, opciones.version);
  if (recipe.length === 0) return [];
  const db = await getDb();
  if (db) {
    const omitidos: string[] = [];
    const movements = await db.runTransaction(async transaction => {
      const refs = recipe.map(item => db.collection('insumos').doc(item.insumoId));
      const snapshots = await transaction.getAll(...refs);
      if (opciones.exigirCompleto && snapshots.some((snapshot, index) => {
        if (!snapshot.exists) return false;
        const available = Number(snapshot.data()?.cantidadDisponible);
        return Number.isFinite(available) && available < recipe[index].cantidad;
      })) {
        throw new Error('Se terminó un ingrediente de ese trago. Probá con otro o avisale al barman.');
      }
      const applied: BarStockMovement[] = [];
      snapshots.forEach((snapshot, index) => {
        const insumoId = recipe[index].insumoId;
        if (!snapshot.exists) {
          omitidos.push(`${insumoId} (inexistente)`);
          return;
        }
        const data = snapshot.data();
        const rawDisponible = data?.cantidadDisponible;
        const available = rawDisponible === undefined || rawDisponible === null || rawDisponible === ''
          ? NaN
          : Number(rawDisponible);
        if (!Number.isFinite(available)) {
          omitidos.push(`${data?.nombre || insumoId} (sin stock numérico)`);
          return;
        }
        const cantidad = calculateActualStockMovement(available, recipe[index].cantidad);
        transaction.update(snapshot.ref, { cantidadDisponible: available - cantidad });
        if (cantidad > 0) applied.push({ insumoId, cantidad });
      });
      return applied;
    });
    if (omitidos.length > 0) {
      logger.warn('[barra-tecnologica] insumos omitidos al descontar stock:', { omitidos });
    }
    limpiarCacheInsumos();
    return movements;
  }

  const movements: BarStockMovement[] = [];
  const nextPromise = enLaColaDeStock(async () => {
    const inventory = await readData<ServicioEmpresa[]>(INSUMOS_FILE, []);
    if (opciones.exigirCompleto && recipe.some((item) => {
      const supply = inventory.find(candidate => candidate.id === item.insumoId);
      return supply?.cantidadDisponible !== undefined && Number.isFinite(supply.cantidadDisponible) && supply.cantidadDisponible < item.cantidad;
    })) {
      throw new Error('Se terminó un ingrediente de ese trago. Probá con otro o avisale al barman.');
    }
    for (const item of recipe) {
      const supply = inventory.find(candidate => candidate.id === item.insumoId);
      if (!supply || supply.cantidadDisponible === undefined) continue;
      const cantidad = calculateActualStockMovement(supply.cantidadDisponible, item.cantidad);
      supply.cantidadDisponible -= cantidad;
      if (cantidad > 0) movements.push({ insumoId: item.insumoId, cantidad });
    }
    await writeData(INSUMOS_FILE, inventory);
    limpiarCacheInsumos();
  });

  await nextPromise;
  return movements;
}

/**
 * Descontar las botellas y guardar el pedido en UNA sola operacion de la base (25 de
 * septiembre de 2026, pregunta 25). Antes eran dos: si el servidor se cortaba entre
 * descontar y guardar, las botellas quedaban descontadas por un pedido que no existe.
 *
 * Ademas mira adentro de la misma operacion si el pedido ya estaba: dos toques que caen en
 * dos servidores a la vez descuentan una sola vez.
 */
async function descontarYGuardarEnUnaOperacion(
  db: Firestore,
  drink: Trago,
  order: BarDrinkOrder,
  version: 'con_alcohol' | 'sin_alcohol' = 'sin_alcohol',
): Promise<{ yaEstaba?: BarDrinkOrder; sinStock?: boolean; movimientos: BarStockMovement[] }> {
  const recipe = aggregateRecipe(drink, version);
  const resultado = await db.runTransaction(async (transaction) => {
    const orderRef = db.collection(BAR_ORDERS_COLLECTION).doc(order.id);
    const existente = await transaction.get(orderRef);
    if (existente.exists) return { yaEstaba: existente.data() as BarDrinkOrder, movimientos: [] };
    const refs = recipe.map((item) => db.collection('insumos').doc(item.insumoId));
    const snapshots = refs.length > 0 ? await transaction.getAll(...refs) : [];
    // Si un ingrediente que se controla no alcanza, no se confirma el trago (Codex, auditoría 66).
    // Se mira ADENTRO de la operación, así dos pedidos a la vez no se llevan la misma última botella.
    // Un insumo sin stock cargado no frena: no se sabe cuánto hay.
    const falta = snapshots.some((snapshot, index) => {
      if (!snapshot.exists) return false;
      const available = Number(snapshot.data()?.cantidadDisponible);
      return Number.isFinite(available) && available < recipe[index].cantidad;
    });
    if (falta) return { sinStock: true, movimientos: [] };
    const movimientos: BarStockMovement[] = [];
    const omitidos: string[] = [];
    snapshots.forEach((snapshot, index) => {
      const insumoId = recipe[index].insumoId;
      if (!snapshot.exists) {
        omitidos.push(`${insumoId} (inexistente)`);
        return;
      }
      const data = snapshot.data();
      const rawDisponible = data?.cantidadDisponible;
      const available = rawDisponible === undefined || rawDisponible === null || rawDisponible === ''
        ? NaN
        : Number(rawDisponible);
      if (!Number.isFinite(available)) {
        omitidos.push(`${data?.nombre || insumoId} (sin stock numérico)`);
        return;
      }
      const cantidad = calculateActualStockMovement(available, recipe[index].cantidad);
      transaction.update(snapshot.ref, { cantidadDisponible: available - cantidad });
      if (cantidad > 0) movimientos.push({ insumoId, cantidad });
    });
    transaction.set(orderRef, { ...order, stockMovements: movimientos });
    return { movimientos, omitidos };
  });
  if (resultado.omitidos && resultado.omitidos.length > 0) {
    logger.warn('[barra-tecnologica] insumos omitidos al descontar stock en pedido:', { orderId: order.id, omitidos: resultado.omitidos });
  }
  if (!resultado.yaEstaba && !resultado.sinStock) limpiarCacheInsumos();
  return resultado;
}

async function reponerStock(movements: BarStockMovement[]): Promise<Array<{ insumoId: string; cantidad: number; nombre?: string; motivo: string }>> {
  if (movements.length === 0) return [];
  const noDevueltos: Array<{ insumoId: string; cantidad: number; nombre?: string; motivo: string }> = [];
  const db = await getDb();
  if (db) {
    await db.runTransaction(async transaction => {
      noDevueltos.length = 0;
      const refs = movements.map(item => db.collection('insumos').doc(item.insumoId));
      const snapshots = await transaction.getAll(...refs);
      snapshots.forEach((snapshot, index) => {
        const mov = movements[index];
        if (!snapshot.exists) {
          noDevueltos.push({ insumoId: mov.insumoId, cantidad: mov.cantidad, motivo: 'el insumo ya no existe en depósito' });
          return;
        }
        const data = snapshot.data();
        const rawDisponible = data?.cantidadDisponible;
        const available = rawDisponible === undefined || rawDisponible === null || rawDisponible === ''
          ? NaN
          : Number(rawDisponible);
        if (!Number.isFinite(available)) {
          noDevueltos.push({
            insumoId: mov.insumoId,
            cantidad: mov.cantidad,
            nombre: data?.nombre ? String(data.nombre) : undefined,
            motivo: 'el stock no es un número válido',
          });
          return;
        }
        transaction.update(snapshot.ref, { cantidadDisponible: available + mov.cantidad });
      });
    });
    limpiarCacheInsumos();
    return noDevueltos;
  }

  const nextPromise = enLaColaDeStock(async () => {
    noDevueltos.length = 0;
    const inventory = await readData<ServicioEmpresa[]>(INSUMOS_FILE, []);
    for (const movement of movements) {
      const supply = inventory.find(candidate => candidate.id === movement.insumoId);
      if (!supply) {
        noDevueltos.push({ insumoId: movement.insumoId, cantidad: movement.cantidad, motivo: 'el insumo ya no existe en depósito' });
        continue;
      }
      const rawDisponible = supply.cantidadDisponible;
      if (rawDisponible === undefined || rawDisponible === null || !Number.isFinite(Number(rawDisponible))) {
        noDevueltos.push({
          insumoId: movement.insumoId,
          cantidad: movement.cantidad,
          nombre: supply.nombre,
          motivo: 'el stock no es un número válido',
        });
        continue;
      }
      supply.cantidadDisponible = Number(rawDisponible) + movement.cantidad;
    }
    await writeData(INSUMOS_FILE, inventory);
    limpiarCacheInsumos();
  });

  await nextPromise;
  return noDevueltos;
}

async function getFirestoreOrders(fiestaId: string): Promise<BarDrinkOrder[] | null> {
  const db = await getDb();
  if (!db) return null;

  const snapshot = await db
    .collection(BAR_ORDERS_COLLECTION)
    .where('fiestaId', '==', fiestaId)
    .get();

  return snapshot.docs
    .map((doc: QueryDocumentSnapshot) => doc.data() as BarDrinkOrder)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Guardado de respaldo de los pedidos, dentro de la fiesta.
 *
 * **No pasa por `saveFiesta`** (25 de septiembre de 2026): esa accion pide permiso del equipo,
 * y el pedido de un invitado nunca lo tiene. El respaldo tiraba "No autorizado", el pedido del
 * invitado se perdia y se le contestaba que no se pudo. Quien llama ya comprobo quien pide
 * (el enlace del invitado, o la sesion del equipo).
 *
 * Y la fiesta **se vuelve a leer adentro del turno**: guardar la que se leyo al principio
 * pisaba lo que el equipo hubiera cambiado mientras tanto. Solo se tocan los pedidos.
 */
async function saveFallbackOrders(
  fiestaId: string,
  cambiar: (orders: BarDrinkOrder[]) => BarDrinkOrder[],
): Promise<{ success: boolean; error?: string }> {
  // `publicRsvp` aca significa "sin permiso de escritura sobre la fiesta" (ver arriba). Lee y
  // escribe adentro de la transaccion de la fiesta (`actualizarFiesta`): un cierre o una
  // apertura que se guardan al mismo tiempo no pisan el pedido, ni al reves.
  const r = await actualizarFiesta(fiestaId, (fresca) => {
    const stored = getStoredBarData(fresca);
    return {
      ...fresca,
      others: {
        ...(fresca.others || {}),
        barraTecnologica: {
          ...stored,
          orders: cambiar(stored.orders || []),
          updatedAt: new Date().toISOString(),
        },
      },
    };
  }, { publicRsvp: true });
  return r.success ? { success: true } : { success: false, error: r.error || 'Fiesta no encontrada.' };
}

const conElPedidoNuevo = (order: BarDrinkOrder) => (orders: BarDrinkOrder[]) =>
  orders.some((o) => o.id === order.id) ? orders : [order, ...orders];

function pedidosDeLaFiesta(
  fiesta: FiestaEnPlanificacion,
  firestoreOrders: BarDrinkOrder[] | null | undefined,
): BarDrinkOrder[] {
  const map = new Map<string, BarDrinkOrder>();
  for (const order of getStoredBarData(fiesta).orders || []) {
    if (order?.id) map.set(order.id, order);
  }
  for (const order of firestoreOrders || []) {
    if (order?.id) map.set(order.id, order);
  }
  return [...map.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

const manualOrderLocks = new Map<string, AsyncMutex>();
function getManualOrderMutex(key: string): AsyncMutex {
  let mutex = manualOrderLocks.get(key);
  if (!mutex) {
    mutex = new AsyncMutex();
    manualOrderLocks.set(key, mutex);
  }
  return mutex;
}

export async function getBarraTecnologicaDashboard(fiestaId: string): Promise<{ success: boolean; data?: BarTechnologyDashboard; error?: string }> {
  try {
    await requireEventPermission(fiestaId, PERMISO_DE_LA_BARRA);
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');

    const stored = getStoredBarData(fiesta);
    const [drinks, firestoreOrders] = await Promise.all([
      getBarDrinks(fiesta),
      getFirestoreOrders(fiestaId).catch(() => null),
    ]);

    const orders = pedidosDeLaFiesta(fiesta, firestoreOrders);

    return {
      success: true,
      data: {
        fiestaId,
        eventName: fiesta.configuracion?.nombreEvento || 'Evento AK',
        settings: stored.settings,
        drinks,
        orders,
        apertura: stored.apertura,
        cierre: stored.cierre,
        backgroundImageUrl: fiesta.cartaTragos?.backgroundImageUrl || '',
        protagonistaFotoUrl: fiesta.cartaTragos?.protagonistaFotoUrl || '',
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo cargar la barra tecnologica.' };
  }
}

function findAuthorizedGuest(fiesta: FiestaEnPlanificacion, guestId: string, guestAccessToken: string) {
  if (!guestId || !guestAccessToken) return null;
  return (fiesta.invitados || []).find(
    (guest) => guest.id === guestId && guest.guestAccessToken === guestAccessToken,
  ) || null;
}

function orderBelongsToGuest(
  order: BarDrinkOrder,
  guest: { id: string; nombre: string },
  invitadosFiesta?: Array<{ nombre?: string }>,
) {
  if (order.guestId) return order.guestId === guest.id;
  const nombreBuscado = guest.nombre.trim().toLocaleLowerCase('es');
  if (Array.isArray(invitadosFiesta)) {
    const coincidencias = invitadosFiesta.filter(
      (i) => String(i?.nombre || '').trim().toLocaleLowerCase('es') === nombreBuscado,
    ).length;
    if (coincidencias !== 1) return false;
  }
  return order.guestName.trim().toLocaleLowerCase('es') === nombreBuscado;
}

/**
 * ¿El que reintenta es el mismo que pidió? Un pedido a nombre de un invitado sólo vuelve a ese
 * invitado, con su enlace ya comprobado; un pedido del tótem por nombre (sin invitado) sólo
 * vuelve a otro pedido del tótem.
 */
function esElMismoQuePidio(order: BarDrinkOrder, invitado: { id: string } | null) {
  if (order.guestId) return Boolean(invitado && invitado.id === order.guestId);
  return !invitado;
}

async function findBarOrder(fiesta: FiestaEnPlanificacion, orderId: string) {
  const db = await getDb();
  if (db) {
    const snapshot = await db.collection(BAR_ORDERS_COLLECTION).doc(orderId).get();
    if (snapshot.exists) {
      const order = snapshot.data() as BarDrinkOrder;
      if (order.fiestaId !== fiesta.id) return null;
      return order;
    }
  }
  return getStoredBarData(fiesta).orders?.find((order) => order.id === orderId) || null;
}

async function rebuscarPedidoYaGuardado(fiestaId: string, orderId: string): Promise<BarDrinkOrder | null> {
  const db = await getDb();
  if (db) {
    try {
      const snapshot = await db.collection(BAR_ORDERS_COLLECTION).doc(orderId).get();
      if (snapshot.exists) return snapshot.data() as BarDrinkOrder;
    } catch {
      // Si falla la relectura en Firestore, probamos en el respaldo de la fiesta.
    }
  }
  const fiestaFresca = await getFiestaById(fiestaId, LECTURA_COMPLETA).catch(() => null);
  if (!fiestaFresca) return null;
  return getStoredBarData(fiestaFresca).orders?.find((order) => order.id === orderId) || null;
}

export async function getPublicBarraTecnologicaDashboard(
  fiestaId: string,
): Promise<{ success: boolean; data?: PublicBarTechnologyDashboard; error?: string }> {
  try {
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');

    const stored = getStoredBarData(fiesta);
    const drinks = (await getBarDrinks(fiesta)).map((drink) => ({
      id: drink.id,
      nombre: drink.nombre,
      imageUrl: drink.imageUrl,
      descripcion: drink.descripcion,
      description: drink.description,
      videoUrl: drink.videoUrl,
      ingredientes: drink.ingredientes || [],
      stockDisponible: drink.stockDisponible,
      soloMayores: drink.soloMayores,
      recetaSinAlcohol: drink.recetaSinAlcohol,
      nombreSinAlcohol: drink.nombreSinAlcohol,
      recetaIngredientes: drink.recetaIngredientes,
      recetaIngredientesSinAlcohol: drink.recetaIngredientesSinAlcohol,
    }));

    return {
      success: true,
      data: {
        fiestaId,
        eventName: fiesta.configuracion?.nombreEvento || 'Evento AK',
        settings: stored.settings,
        drinks,
        backgroundImageUrl: fiesta.cartaTragos?.backgroundImageUrl || '',
        protagonistaFotoUrl: fiesta.cartaTragos?.protagonistaFotoUrl || '',
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo cargar la carta de tragos.' };
  }
}

export async function saveBarraTecnologicaSettings(
  fiestaId: string,
  settings: Partial<BarTechnologySettings>
): Promise<{ success: boolean; data?: BarTechnologySettings; error?: string }> {
  try {
    await requireEventPermission(fiestaId, PERMISO_DE_LA_BARRA);
    // Se mezcla sobre la fiesta de ESE momento: los pedidos que entraron no se pisan.
    let nextSettings!: BarTechnologySettings;
    const result = await actualizarFiesta(fiestaId, (fresca) => {
      const stored = getStoredBarData(fresca);
      nextSettings = normalizeSettings(settings, fresca);
      return {
        ...fresca,
        others: {
          ...(fresca.others || {}),
          barraTecnologica: { ...stored, settings: nextSettings, updatedAt: new Date().toISOString() },
        },
      };
    });

    if (!result.success) throw new Error(result.error || 'No se pudo guardar la configuracion.');
    return { success: true, data: nextSettings };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo guardar la barra tecnologica.' };
  }
}

export async function createBarDrinkOrder(input: CreateBarDrinkOrderInput): Promise<{ success: boolean; order?: BarDrinkOrder; error?: string }> {
  try {
    await enforcePublicRateLimit({
      scope: 'bar-drink-order',
      identity: input.fiestaId,
      limit: 30,
      windowMs: 60_000,
    });
    const fiesta = await getFiestaById(input.fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');

    const stored = getStoredBarData(fiesta);
    if (!stored.settings.enabled) return { success: false, error: 'La barra tecnologica esta pausada.' };

    const scheduleError = getBarScheduleError(stored.settings);
    if (scheduleError) return { success: false, error: scheduleError };

    // Primero se devuelven las botellas que quedaron pendientes de algun pedido fallado, asi el
    // stock que se mira para este pedido ya esta corregido.
    await reintentarDevolucionesPendientes();

    // Pedir a nombre de un invitado exige SU enlace. El totem de la barra pide por
    // nombre, sin invitado, y eso sigue igual.
    let invitado: ReturnType<typeof findAuthorizedGuest> = null;
    if (input.guestId) {
      invitado = findAuthorizedGuest(fiesta, input.guestId, input.guestAccessToken || '');
      if (!invitado) return { success: false, error: 'Tu enlace de invitado no corresponde a esta fiesta.' };
    }

    const pedidoId = input.clientRequestId
      ? `bar_${String(input.clientRequestId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`
      : '';
    if (pedidoId) {
      const yaEsta = await findBarOrder(fiesta, pedidoId);
      if (yaEsta) {
        // Auditoría 72 (BARRA72-3): el reintento devuelve el pedido sólo a quien lo hizo. Antes
        // volvía antes de mirar el enlace, y con el número de un pedido ajeno se leía el suyo.
        if (yaEsta.fiestaId !== input.fiestaId || !esElMismoQuePidio(yaEsta, invitado)) return { success: false, error: 'Pedido invalido.' };
        return { success: true, order: yaEsta };
      }
    }

    const drinks = await getBarDrinks(fiesta);
    const drink = drinks.find((item) => item.id === input.drinkId);
    if (!drink) return { success: false, error: 'Ese trago no esta disponible.' };
    if ((drink.stockDisponible ?? 1) <= 0) return { success: false, error: 'Ese trago figura sin stock disponible.' };

    const isMinor = Boolean(invitado && invitado.categoria && invitado.categoria !== 'Adulto');
    const hasSinAlcohol = Boolean(drink.recetaIngredientesSinAlcohol && drink.recetaIngredientesSinAlcohol.length > 0);

    let version: 'con_alcohol' | 'sin_alcohol';
    if (input.version) {
      version = input.version;
    } else if (isMinor || hasSinAlcohol) {
      version = 'sin_alcohol';
    } else {
      version = 'con_alcohol';
    }

    if (isMinor && version === 'con_alcohol') {
      return { success: false, error: 'Este trago con alcohol es sólo para mayores de 18. Elegí la versión sin alcohol.' };
    }


    const guestName = invitado ? sanitizeText(invitado.nombre, 'Invitado') : sanitizeText(input.guestName, 'Invitado');
    if (stored.settings.requireGuestName && guestName === 'Invitado') {
      return { success: false, error: 'Ingresa tu nombre para pedir el trago.' };
    }

    const now = new Date().toISOString();
    const drinkName = (version === 'sin_alcohol' && drink.nombreSinAlcohol)
      ? drink.nombreSinAlcohol
      : drink.nombre;

    const order: BarDrinkOrder = {
      id: pedidoId || `bar_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      fiestaId: input.fiestaId,
      drinkId: drink.id,
      drinkName,
      version,
      guestName,
      guestId: invitado?.id,
      tableNumber: sanitizeText(input.tableNumber),
      note: sanitizeText(input.note),
      status: 'nuevo',
      createdAt: now,
      updatedAt: now,
      source: 'touchscreen',
    };

    let hechoEnUnaOperacion = false;
    const dbDelPedido = await getDb();
    if (dbDelPedido) {
      try {
        const r = await descontarYGuardarEnUnaOperacion(dbDelPedido, drink, order, version);
        if (r.yaEstaba) {
          if (r.yaEstaba.fiestaId !== input.fiestaId || !esElMismoQuePidio(r.yaEstaba, invitado)) return { success: false, error: 'Pedido invalido.' };
          return { success: true, order: r.yaEstaba };
        }
        if (r.sinStock) return { success: false, error: 'Se terminó un ingrediente de ese trago. Probá con otro o avisale al barman.' };
        order.stockMovements = r.movimientos;
        hechoEnUnaOperacion = true;
      } catch (error) {
        // La operacion no paso entera: no se desconto ni se guardo nada. Se sigue por el
        // camino de respaldo de siempre.
        logger.warn('[barra-tecnologica] no se pudo descontar y guardar en una operacion, se usa el respaldo:', error);
      }
    }

    if (!hechoEnUnaOperacion) {
      const yaEstaba = await rebuscarPedidoYaGuardado(input.fiestaId, order.id);
      if (yaEstaba) {
        logger.warn('[barra-tecnologica] el pedido ya estaba guardado, no se descuenta de nuevo');
        if (yaEstaba.fiestaId !== input.fiestaId || !esElMismoQuePidio(yaEstaba, invitado)) {
          return { success: false, error: 'Pedido invalido.' };
        }
        return { success: true, order: yaEstaba };
      }

      order.stockMovements = version
        ? await descontarStock(drink, { exigirCompleto: true, version })
        : await descontarStock(drink, { exigirCompleto: true });

    // **El pedido se guarda, Y SE MIRA SI SE GUARDO.**
    //
    // Antes pasaban dos cosas, las dos reportadas por Codex el 22 de setiembre de 2026:
    //
    // 1. El guardado de respaldo **devuelve** el error en vez de tirarlo, y nadie lo miraba:
    //    si fallaba, se seguia de largo y se contestaba "pedido enviado". El invitado veia su
    //    trago confirmado y **al barman no le llegaba nada**.
    // 2. Las botellas ya estaban descontadas. O sea que ademas quedaba el stock bajado por un
    //    pedido que no existe: la barra se quedaba sin bebida con el sistema diciendo que
    //    habia de sobra.
    //
    // Ahora, si no se pudo guardar en ningun lado, **se devuelven las botellas** y se contesta
    // que no se pudo. Un invitado que vuelve a tocar es barato; un trago que nadie prepara y
    // un stock que miente, no.
    const db = await getDb();
    let seGuardo = false;
    // El respaldo puede **devolver** el error o **tirarlo**: las dos cosas significan lo
    // mismo —el pedido no quedo guardado— y antes solo se miraba la primera. Lo marco Codex
    // el 22 de setiembre de 2026.
    const guardarEnElRespaldo = async () => {
      try {
        const respaldo = await saveFallbackOrders(input.fiestaId, conElPedidoNuevo(order));
        return respaldo?.success !== false;
      } catch (error) {
        logger.warn('[barra-tecnologica] el guardado de respaldo tiro error:', error);
        return false;
      }
    };

    if (db) {
      try {
        await db.collection(BAR_ORDERS_COLLECTION).doc(order.id).set(order);
        seGuardo = true;
      } catch (error) {
        logger.warn('[barra-tecnologica] firestore order write failed, using fallback:', error);
        seGuardo = await guardarEnElRespaldo();
      }
    } else {
      seGuardo = await guardarEnElRespaldo();
    }

    if (!seGuardo) {
      // Se devuelven las botellas. Si **tampoco se pueden devolver**, queda escrito con el
      // detalle de cuanto de que: sin eso, el stock queda bajo por un pedido que no existe y
      // nadie se entera nunca. Igual se contesta que no se pudo, que es lo cierto para el
      // invitado.
      try {
        await reponerStock(order.stockMovements || []);
      } catch (error) {
        logger.error(
          '[barra-tecnologica] no se pudieron devolver las botellas de un pedido que no se guardo. '
          + 'Queda anotado para reintentar solo:',
          { pedido: order.id, trago: order.drinkName, movimientos: order.stockMovements, error },
        );
        await anotarDevolucionPendiente(order.id, order.stockMovements || []).catch((errorAlAnotar) => {
          logger.error('[barra-tecnologica] tampoco se pudo anotar la devolucion. Corregir a mano:', {
            pedido: order.id, movimientos: order.stockMovements, errorAlAnotar,
          });
        });
      }
      return { success: false, error: 'No se pudo registrar el pedido. Proba de nuevo en un momento.' };
    }
    }

    // El pedido del invitado tambien consume botellas. Solo descontaba el que
    // cargaba el barman a mano, asi que durante toda la fiesta el stock quedaba
    // igual por mas tragos que se pidieran desde la pantalla: el aviso de "sin
    // stock" nunca saltaba y la barra se quedaba sin bebida con el sistema
    // marcando que habia de sobra.
    const currentOrders = await getFirestoreOrders(input.fiestaId).catch(() => null);
    const mergedOrders = pedidosDeLaFiesta(fiesta, currentOrders);
    const allOrders = mergedOrders.some((o) => o.id === order.id) ? mergedOrders : [order, ...mergedOrders];
    const queuePosition = allOrders.filter(
      (item) => item.status === 'nuevo' || item.status === 'preparando',
    ).length;

    return { success: true, order: { ...order, queuePosition } };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo crear el pedido.' };
  }
}

export async function createBarmanManualOrder(input: CreateBarDrinkOrderInput): Promise<{ success: boolean; order?: BarDrinkOrder; error?: string }> {
  try {
    await requireEventPermission(input.fiestaId, PERMISO_DE_LA_BARRA);
    const fiesta = await getFiestaById(input.fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');

    let invitado: any = null;
    if (input.guestId) {
      invitado = (fiesta.invitados || []).find((g) => g.id === input.guestId);
    }

    const drinks = await getBarDrinks(fiesta);
    const drink = drinks.find((item) => item.id === input.drinkId);
    if (!drink) return { success: false, error: 'Ese trago no esta disponible.' };

    const isMinor = Boolean(invitado && invitado.categoria && invitado.categoria !== 'Adulto');
    const hasSinAlcohol = Boolean(drink.recetaIngredientesSinAlcohol && drink.recetaIngredientesSinAlcohol.length > 0);

    let version: 'con_alcohol' | 'sin_alcohol';
    if (input.version) {
      version = input.version;
    } else if (isMinor) {
      version = 'sin_alcohol';
    } else if (hasSinAlcohol && input.guestId) {
      version = 'sin_alcohol';
    } else {
      version = 'con_alcohol';
    }

    if (isMinor && version === 'con_alcohol') {
      return { success: false, error: 'Este trago con alcohol es sólo para mayores de 18. Elegí la versión sin alcohol.' };
    }

    const pedidoId = input.clientRequestId
      ? `bar_manual_${String(input.clientRequestId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`
      : '';
    const ejecutarManual = async (): Promise<{ success: boolean; order?: BarDrinkOrder; error?: string }> => {
      if (pedidoId) {
        const fiestaActual = await getFiestaById(input.fiestaId, LECTURA_COMPLETA);
        const yaEsta = await findBarOrder(fiestaActual || fiesta, pedidoId);
        if (yaEsta) {
          if (yaEsta.fiestaId !== input.fiestaId) return { success: false, error: 'Pedido invalido.' };
          return { success: true, order: yaEsta };
        }
      }

      const drinkName = (version === 'sin_alcohol' && drink.nombreSinAlcohol)
        ? drink.nombreSinAlcohol
        : drink.nombre;

      const now = new Date().toISOString();
      const order: BarDrinkOrder = {
        id: pedidoId || `bar_manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        fiestaId: input.fiestaId,
        drinkId: drink.id,
        drinkName,
        version,
        guestName: 'Barman',
        status: 'entregado',
        createdAt: now,
        updatedAt: now,
        source: 'staff',
      };

      const db = await getDb();
      let hechoEnUnaOperacion = false;
      if (db) {
        try {
          const r = await descontarYGuardarEnUnaOperacion(db, drink, order, version);
          if (r.yaEstaba) {
            if (r.yaEstaba.fiestaId !== input.fiestaId) return { success: false, error: 'Pedido invalido.' };
            return { success: true, order: r.yaEstaba };
          }
          if (!r.sinStock) {
            order.stockMovements = r.movimientos;
            hechoEnUnaOperacion = true;
          }
        } catch (error) {
          logger.warn('[barra-tecnologica] fallo descontarYGuardarEnUnaOperacion manual, usando respaldo:', error);
        }
      }

      if (!hechoEnUnaOperacion) {
        const yaEstaba = await rebuscarPedidoYaGuardado(input.fiestaId, order.id);
        if (yaEstaba) {
          logger.warn('[barra-tecnologica] el pedido ya estaba guardado, no se descuenta de nuevo');
          if (yaEstaba.fiestaId !== input.fiestaId) return { success: false, error: 'Pedido invalido.' };
          return { success: true, order: yaEstaba };
        }

        order.stockMovements = await descontarStock(drink, { version });

        let errorAlGuardar: string | null = null;
        if (db) {
          try {
            await db.collection(BAR_ORDERS_COLLECTION).doc(order.id).set(order);
          } catch {
            const respaldo = await saveFallbackOrders(input.fiestaId, conElPedidoNuevo(order));
            if (!respaldo.success) errorAlGuardar = respaldo.error || 'No se pudo guardar el pedido manual.';
          }
        } else {
          const respaldo = await saveFallbackOrders(input.fiestaId, conElPedidoNuevo(order));
          if (!respaldo.success) errorAlGuardar = respaldo.error || 'No se pudo guardar el pedido manual.';
        }

        // El pedido no quedó guardado en ningún lado: las botellas vuelven (Codex, auditoría 66).
        if (errorAlGuardar) {
          try {
            await reponerStock(order.stockMovements || []);
          } catch (errorAlReponer) {
            logger.error('[barra-tecnologica] no se pudieron devolver las botellas del pedido manual:', errorAlReponer);
            await anotarDevolucionPendiente(order.id, order.stockMovements || []).catch((errorAlAnotar) => {
              logger.error('[barra-tecnologica] tampoco se pudo anotar la devolucion pendiente:', errorAlAnotar);
            });
          }
          return { success: false, error: errorAlGuardar };
        }
      }

      return { success: true, order };
    };

    if (pedidoId) {
      return await getManualOrderMutex(`${input.fiestaId}:${pedidoId}`).runExclusive(ejecutarManual);
    }
    return await ejecutarManual();
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo crear el pedido manual.' };
  }
}

export async function getGuestBarOrders(
  fiestaId: string,
  guestId: string,
  guestAccessToken: string,
): Promise<{ success: boolean; orders?: BarDrinkOrder[]; error?: string }> {
  try {
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');
    const guest = findAuthorizedGuest(fiesta, guestId, guestAccessToken);
    if (!guest) return { success: false, error: 'Acceso de invitado no autorizado.' };
    const firestoreOrders = await getFirestoreOrders(fiestaId).catch(() => null);
    const orders = pedidosDeLaFiesta(fiesta, firestoreOrders);
    return { success: true, orders: orders.filter((order) => orderBelongsToGuest(order, guest, fiesta.invitados)) };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudieron cargar tus pedidos.' };
  }
}

export async function cancelBarDrinkOrder(
  fiestaId: string,
  orderId: string,
  guestId: string,
  guestAccessToken: string,
): Promise<{ success: boolean; error?: string }> {
  const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
  if (!fiesta) return { success: false, error: 'Fiesta no encontrada.' };
  const guest = findAuthorizedGuest(fiesta, guestId, guestAccessToken);
  if (!guest) return { success: false, error: 'Acceso de invitado no autorizado.' };
  const order = await findBarOrder(fiesta, orderId);
  if (!order || !orderBelongsToGuest(order, guest, fiesta.invitados)) return { success: false, error: 'Pedido no encontrado.' };
  if (order.status !== 'nuevo') return { success: false, error: 'El pedido ya esta en preparacion y no se puede cancelar.' };
  return updateBarDrinkOrderStatusInternal(fiestaId, orderId, 'cancelado');
}

export async function changeBarDrinkOrder(
  fiestaId: string,
  orderId: string,
  newDrinkId: string,
  guestId: string,
  guestAccessToken: string,
  version?: 'con_alcohol' | 'sin_alcohol',
  clientRequestId?: string,
): Promise<{ success: boolean; order?: BarDrinkOrder; error?: string }> {
  try {
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');
    const guest = findAuthorizedGuest(fiesta, guestId, guestAccessToken);
    if (!guest) return { success: false, error: 'Acceso de invitado no autorizado.' };
    const existing = await findBarOrder(fiesta, orderId);
    if (!existing || !orderBelongsToGuest(existing, guest, fiesta.invitados)) {
      return { success: false, error: 'Pedido no encontrado.' };
    }
    if (existing.status !== 'nuevo') {
      return { success: false, error: 'El pedido ya esta en preparacion y no se puede cambiar.' };
    }

    const drinks = await getBarDrinks(fiesta);
    const newDrink = drinks.find((item) => item.id === newDrinkId);
    const isMinor = Boolean(guest.categoria && guest.categoria !== 'Adulto');
    const hasSinAlcohol = Boolean(newDrink?.recetaIngredientesSinAlcohol && newDrink.recetaIngredientesSinAlcohol.length > 0);

    let targetVersion: 'con_alcohol' | 'sin_alcohol';
    if (version) {
      targetVersion = version;
    } else if (isMinor || hasSinAlcohol) {
      targetVersion = 'sin_alcohol';
    } else {
      targetVersion = 'con_alcohol';
    }

    if (isMinor && targetVersion === 'con_alcohol') {
      return { success: false, error: 'Este trago con alcohol es sólo para mayores de 18. Elegí la versión sin alcohol.' };
    }

    if (existing.drinkId === newDrinkId && (existing.version || 'sin_alcohol') === targetVersion) {
      return { success: true, order: existing };
    }

    // **Primero se consigue el trago nuevo, y recien despues se cancela el viejo.**
    //
    // Antes era al reves: se cancelaba y despues se pedia. Si el trago nuevo no salia —sin
    // stock, la barra pausada, fuera de horario, o el guardado fallado— el invitado se
    // quedaba **sin nada**: el viejo cancelado y el nuevo sin existir. Lo encontro Codex el
    // 22 de setiembre de 2026.
    //
    // Y si lo que falla es la cancelacion del viejo, **se cancela el nuevo**, que devuelve
    // sus botellas al stock. Asi el invitado se queda con el trago que ya tenia y se le dice
    // que el cambio no salio. Nunca con dos, que le costaria dos tragos a la barra, ni con
    // cero.
    // El pedido nuevo va con el enlace del invitado, ya comprobado arriba (auditoría 72,
    // BARRA72-1): sin él, la validación de abajo lo rechazaba y el cambio nunca salía.
    const nuevo = await createBarDrinkOrder({
      fiestaId,
      drinkId: newDrinkId,
      guestName: existing.guestName,
      guestId: guest.id,
      guestAccessToken,
      clientRequestId,
      tableNumber: existing.tableNumber,
      note: existing.note,
      version: targetVersion,
    });
    if (!nuevo.success || !nuevo.order) return nuevo;

    const cancellation = await updateBarDrinkOrderStatusInternal(fiestaId, orderId, 'cancelado');
    if (!cancellation.success) {
      // Se deshace el pedido nuevo, y **se mira si se pudo deshacer**. Si tampoco se pudo,
      // el invitado queda con dos pedidos y eso le cuesta dos tragos a la barra: tiene que
      // quedar escrito con los dos numeros para arreglarlo a mano.
      const deshacer = await updateBarDrinkOrderStatusInternal(fiestaId, nuevo.order.id, 'cancelado')
        .catch((error) => ({ success: false, error: String(error) }));
      if (!deshacer.success) {
        logger.error(
          '[barra-tecnologica] no se pudo cancelar el pedido nuevo despues de fallar la cancelacion '
          + 'del anterior. El invitado quedo con DOS pedidos; hay que cancelar uno a mano:',
          { anterior: orderId, nuevo: nuevo.order.id, motivo: deshacer.error },
        );
      }
      return { success: false, error: cancellation.error || 'No se pudo cambiar el pedido. El anterior sigue en pie.' };
    }

    return nuevo;
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo cambiar el pedido.' };
  }
}

async function updateBarDrinkOrderStatusInternal(
  fiestaId: string,
  orderId: string,
  status: BarDrinkOrderStatus
): Promise<{ success: boolean; order?: BarDrinkOrder; error?: string }> {
  try {
    const allowed: BarDrinkOrderStatus[] = ['nuevo', 'preparando', 'listo', 'entregado', 'cancelado'];
    if (!allowed.includes(status)) return { success: false, error: 'Estado no valido.' };

    const db = await getDb();
    const updatedAt = new Date().toISOString();
    if (db) {
      try {
        const ref = db.collection(BAR_ORDERS_COLLECTION).doc(orderId);
        const transactionResult = await db.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists) throw new Error('Pedido no encontrado.');

          const currentOrder = snapshot.data() as BarDrinkOrder;
          if (currentOrder.fiestaId !== fiestaId) throw new Error('El pedido no pertenece a esta fiesta.');
          if (!isValidBarOrderTransition(currentOrder.status, status)) {
            return { error: 'Ese cambio de estado no corresponde al paso actual del pedido.' };
          }

          const shouldReplenishStock = status === 'cancelado'
            && currentOrder.status !== 'cancelado'
            && !currentOrder.stockRestoredAt
            && Boolean(currentOrder.stockMovements?.length);
          if (shouldReplenishStock) {
            const movements = currentOrder.stockMovements || [];
            const stockRefs = movements.map(item => db.collection('insumos').doc(item.insumoId));
            const stockSnapshots = await transaction.getAll(...stockRefs);
            stockSnapshots.forEach((stockSnapshot, index) => {
              if (!stockSnapshot.exists) {
                throw new Error(`No se encontro el insumo ${movements[index].insumoId} para reponer stock.`);
              }
              const available = Number(stockSnapshot.data()?.cantidadDisponible);
              if (!Number.isFinite(available)) {
                throw new Error(`El stock del insumo ${movements[index].insumoId} no es valido.`);
              }
              transaction.update(stockSnapshot.ref, {
                cantidadDisponible: available + movements[index].cantidad,
              });
            });
          }
          const stockRestoredAt = shouldReplenishStock ? updatedAt : currentOrder.stockRestoredAt;
          const order = { ...currentOrder, status, updatedAt, stockRestoredAt };
          transaction.update(ref, { status, updatedAt, ...(stockRestoredAt ? { stockRestoredAt } : {}) });
          return { order };
        });

        if (transactionResult.error) {
          return { success: false, error: transactionResult.error };
        }
        const updatedOrder = transactionResult.order;
        if (!updatedOrder) throw new Error('No se pudo recuperar el pedido actualizado.');

        if (updatedOrder.stockRestoredAt === updatedAt) limpiarCacheInsumos();

        return { success: true, order: updatedOrder };
      } catch (error) {
        logger.warn('[barra-tecnologica] firestore status update failed, using fallback:', error);
      }
    }

    let debeReponer = false;
    let movimientosAReponer: BarStockMovement[] = [];
    let updatedOrder: BarDrinkOrder | undefined;
    let errorDeValidacion: string | null = null;

    const respaldo = await saveFallbackOrders(fiestaId, (actuales) => {
      debeReponer = false;
      movimientosAReponer = [];
      updatedOrder = undefined;
      errorDeValidacion = null;

      const currentOrder = actuales.find((order) => order.id === orderId);
      if (!currentOrder) {
        errorDeValidacion = 'Pedido no encontrado.';
        return actuales;
      }
      if (currentOrder.fiestaId !== fiestaId) {
        errorDeValidacion = 'El pedido no pertenece a esta fiesta.';
        return actuales;
      }
      if (!isValidBarOrderTransition(currentOrder.status, status)) {
        errorDeValidacion = 'Ese cambio de estado no corresponde al paso actual del pedido.';
        return actuales;
      }

      const shouldReplenishStock = status === 'cancelado'
        && currentOrder.status !== 'cancelado'
        && !currentOrder.stockRestoredAt
        && Boolean(currentOrder.stockMovements?.length);
      if (shouldReplenishStock) {
        debeReponer = true;
        movimientosAReponer = currentOrder.stockMovements || [];
      }
      const stockRestoredAt = shouldReplenishStock ? updatedAt : currentOrder.stockRestoredAt;
      updatedOrder = {
        ...currentOrder,
        status,
        updatedAt,
        ...(stockRestoredAt !== undefined ? { stockRestoredAt } : {}),
      };
      return actuales.map((order) => (order.id === orderId ? updatedOrder! : order));
    });
    if (!respaldo.success) return { success: false, error: respaldo.error || 'No se pudo actualizar el pedido.' };
    if (errorDeValidacion) return { success: false, error: errorDeValidacion };

    if (debeReponer) {
      try {
        await reponerStock(movimientosAReponer);
      } catch (errorAlReponer) {
        logger.error('[barra-tecnologica] no se pudieron reponer las botellas al cancelar el pedido:', errorAlReponer);
        await anotarDevolucionPendiente(orderId, movimientosAReponer).catch((errorAlAnotar) => {
          logger.error('[barra-tecnologica] tampoco se pudo anotar la devolucion pendiente:', errorAlAnotar);
        });
      }
    }

    return { success: true, order: updatedOrder };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo actualizar el pedido.' };
  }
}

export async function updateBarDrinkOrderStatus(
  fiestaId: string,
  orderId: string,
  status: BarDrinkOrderStatus,
): Promise<{ success: boolean; order?: BarDrinkOrder; error?: string }> {
  try {
    await requireEventPermission(fiestaId, PERMISO_DE_LA_BARRA);
    return updateBarDrinkOrderStatusInternal(fiestaId, orderId, status);
  } catch (error: any) {
    return { success: false, error: error.message || 'Sesion no autorizada.' };
  }
}

export async function uploadBarMagicPhoto(formData: FormData): Promise<{ success: boolean; url?: string; shareText?: string; error?: string; publicacion?: 'publicada' | 'pendiente_aprobacion' | 'sin_publicar' }> {
  const fiestaId = String(formData.get('fiestaId') || '');
  const authorName = sanitizeText(String(formData.get('authorName') || ''), 'Invitado barra AK');
  const caption = sanitizeText(String(formData.get('caption') || ''));
  const followConfirmed = isTruthyFollowConfirmation(formData.get('followConfirmed'));
  const file = formData.get('file') as File | null;
  const drinkId = formData.get('drinkId') ? String(formData.get('drinkId')) : undefined;
  const drinkName = formData.get('drinkName') ? String(formData.get('drinkName')) : undefined;

  if (!fiestaId || !file) return { success: false, error: 'Faltan datos para subir la foto.' };

  try {
    await enforcePublicRateLimit({
      scope: 'bar-media-upload',
      identity: fiestaId,
      limit: 10,
      windowMs: 60_000,
    });
  } catch (error: any) {
    return { success: false, error: error.message || 'Espera un momento antes de volver a subir.' };
  }

  const isVideo = file.type.startsWith('video/');
  if (!file.type.startsWith('image/') && !isVideo) {
    return { success: false, error: 'Solo se aceptan fotos o videos.' };
  }

  const maxSize = isVideo ? MAX_BAR_VIDEO_SIZE : MAX_BAR_IMAGE_SIZE;
  if (file.size > maxSize) {
    return {
      success: false,
      error: isVideo ? 'El video no puede superar los 60MB.' : 'La imagen no puede superar los 10MB.',
    };
  }

  try {
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');
    const settings = getStoredBarData(fiesta).settings;
    if (!settings.allowPhotoCapture) return { success: false, error: 'La captura de fotos esta pausada.' };
    if (settings.requireSocialFollowForPhotos && !followConfirmed) {
      return { success: false, error: 'Para subir el archivo primero confirma que seguis las redes de AK Producciones.' };
    }

    const defaultExt = isVideo ? '.webm' : '.jpg';
    const extension = path.extname(file.name || '') || defaultExt;
    const mediaId = `bar_photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = `bar-tech/${fiestaId}/${mediaId}${extension}`;
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    // Tres estados, no dos: segura / riesgosa / sin revisar. Antes esta subida no revisaba nada y el
    // muro tomaba "sin revisar" como contenido adulto: con la publicacion automatica prendida, la
    // foto se rechazaba siempre. Ahora el riesgo real se rechaza, y lo que no se pudo revisar (un
    // video, o el proveedor caido) queda pendiente de aprobacion manual.
    let revisionImagen: ResultadoRevisionImagen = 'sin_revisar';
    if (!isVideo) {
      const seguridad = await checkImageSafety(buffer);
      if (!seguridad.safe) {
        return { success: false, error: 'La foto fue bloqueada por riesgo de contenido inapropiado.' };
      }
      revisionImagen = seguridad.reason === 'error' ? 'sin_revisar' : 'segura';
    }
    const url = await uploadToStorage(buffer, storagePath, file.type || (isVideo ? 'video/webm' : 'image/jpeg'), true);

    const defaultCaption = isVideo ? 'Grabando un saludo en la barra interactiva' : 'Mi foto en la barra tecnologica AK';
    const baseCaption = drinkName
      ? `Disfrutando de un ${drinkName} en la barra interactiva`
      : (caption || defaultCaption);
    const shareText = `${baseCaption} ${settings.hashtag} ${settings.instagramHandle}`.trim();

    let publicacion: 'publicada' | 'pendiente_aprobacion' | 'sin_publicar' = 'sin_publicar';
    if (settings.autoPublishPhotos) {
      const socialResult = await createSocialMediaPostFromUrlForStation({
        fiestaId,
        mediaUrl: url,
        mediaType: isVideo ? 'video' : 'image',
        authorName,
        caption: shareText,
        source: 'bar-tech',
        sourceModule: 'totems',
        momentTag: 'Barra de tragos',
        drinkId,
        drinkName,
        revisionImagen,
      }, createEntertainmentAccessToken(fiestaId, 'totems', 'guest'));
      if (!socialResult.success) {
        throw new Error(socialResult.error || 'No se pudo publicar la foto de la barra en el muro.');
      }
      publicacion = socialResult.post?.moderationStatus === 'approved' ? 'publicada' : 'pendiente_aprobacion';
    }

    return { success: true, url, shareText, publicacion };
  } catch (error: any) {
    logger.error('[barra-tecnologica] upload file failed', error);
    return { success: false, error: error.message || 'No se pudo subir el archivo.' };
  }
}

/**
 * CIERRE DE BARRA (28/09/2026): las botellas que el sistema cree que quedan, lo que
 * descontaron los pedidos de esta fiesta, y el último cierre guardado. Ver
 * `src/lib/barra/cierre-de-barra.ts`.
 */
export async function getCierreDeBarra(fiestaId: string): Promise<{
  success: boolean;
  filas?: FilaDelCierre[];
  ultimoCierre?: CierreDeBarraGuardado;
  error?: string;
}> {
  try {
    await requireEventPermission(fiestaId, PERMISO_DE_LA_BARRA);
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');
    const [drinks, firestoreOrders] = await Promise.all([
      getBarDrinks(fiesta),
      getFirestoreOrders(fiestaId).catch(() => null),
    ]);
    const orders = pedidosDeLaFiesta(fiesta, firestoreOrders);
    const ids = insumosDeLaBarra(drinks);
    const stock = await leerStockDeInsumos(ids);
    const consumo = consumoPorPedidos(orders);
    const filas: FilaDelCierre[] = ids
      .filter((id) => stock.has(id))
      .map((id) => {
        const insumo = stock.get(id)!;
        return {
          insumoId: id,
          nombre: insumo.nombre,
          unidad: insumo.unidad,
          enSistema: insumo.cantidad,
          consumidoPorPedidos: consumo.get(id) || 0,
        };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return { success: true, filas, ultimoCierre: getStoredBarData(fiesta).cierre };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo armar el cierre de barra.' };
  }
}

async function leerStockDeInsumos(ids: string[]): Promise<Map<string, { nombre: string; unidad: string; cantidad: number }>> {
  const resultado = new Map<string, { nombre: string; unidad: string; cantidad: number }>();
  if (ids.length === 0) return resultado;
  const db = await getDb();
  const anotar = (id: string, dato: Partial<ServicioEmpresa> | undefined) => {
    const cantidad = Number(dato?.cantidadDisponible);
    // Un insumo sin stock cargado no se puede cerrar: no hay contra qué comparar.
    if (!dato || !Number.isFinite(cantidad)) return;
    resultado.set(id, { nombre: String(dato.nombre || id), unidad: String(dato.unidad || ''), cantidad });
  };
  if (db) {
    const snapshots = await db.getAll(...ids.map((id) => db.collection('insumos').doc(id)));
    snapshots.forEach((snapshot, index) => anotar(ids[index], snapshot.exists ? snapshot.data() as ServicioEmpresa : undefined));
    return resultado;
  }
  const inventario = await readData<ServicioEmpresa[]>(INSUMOS_FILE, []);
  for (const id of ids) anotar(id, inventario.find((item) => item.id === id));
  return resultado;
}

/**
 * Guarda el conteo del cierre. Con `ajustarDeposito`, deja el depósito en lo contado:
 * se mueve por la DIFERENCIA con lo que se mostró, no se pisa el número, así un pedido
 * que entró mientras se contaba no se pierde.
 */
const turnosCierreDeBarra = new Map<string, Promise<unknown>>();

async function conTurnoDeCierre<T>(fiestaId: string, fn: () => Promise<T>): Promise<T> {
  const previa = turnosCierreDeBarra.get(fiestaId) ?? Promise.resolve();
  const actual = previa.catch(() => undefined).then(fn);
  turnosCierreDeBarra.set(fiestaId, actual);
  try {
    return await actual;
  } finally {
    if (turnosCierreDeBarra.get(fiestaId) === actual) {
      turnosCierreDeBarra.delete(fiestaId);
    }
  }
}

export async function guardarCierreDeBarra(
  fiestaId: string,
  conteo: Record<string, number | undefined>,
  ajustarDeposito: boolean,
): Promise<{ success: boolean; cierre?: CierreDeBarraGuardado; error?: string }> {
  return conTurnoDeCierre(fiestaId, async () => {
  try {
    await requireEventPermission(fiestaId, PERMISO_DE_LA_BARRA);
    const armado = await getCierreDeBarra(fiestaId);
    if (!armado.success || !armado.filas) throw new Error(armado.error || 'No se pudo armar el cierre.');
    const filas = compararConElConteo(armado.filas, conteo);
    if (!filas.some((fila) => fila.contado !== undefined)) {
      throw new Error('Anotá lo que contaste en al menos una botella.');
    }

    const ajustes = ajustarDeposito ? ajustesAlConteo(filas) : [];
    // Huella de lo que se va a mover. Si el mismo ajuste ya se reservo hace un rato, es un doble
    // toque (o un reintento): no se vuelve a mover el deposito.
    const clave = JSON.stringify(ajustes.map((a) => [a.insumoId, a.ajuste]).sort());
    const cierre: CierreDeBarraGuardado = {
      at: new Date().toISOString(),
      filas: filas.map((fila) => ({ ...fila })),
      depositoAjustado: ajustarDeposito,
      ...(ajustes.length > 0 ? { ajusteClave: clave, ajustePendiente: true } : {}),
    };

    // 1) Se reserva el cierre en la fiesta de ESE momento (solo cambia `cierre`, los pedidos
    //    nuevos no se pisan). Si ya hay uno igual reservado, se devuelve ese.
    let duplicado: CierreDeBarraGuardado | undefined;
    let previo: CierreDeBarraGuardado | undefined;
    const reserva = await actualizarFiesta(fiestaId, (fresca) => {
      duplicado = undefined;
      const stored = getStoredBarData(fresca);
      const ultimo = stored.cierre;
      if (
        ajustes.length > 0 && ultimo?.depositoAjustado && ultimo.depositoMovidoEn && ultimo.ajusteClave === clave &&
        Date.now() - new Date(ultimo.at).getTime() < VENTANA_DOBLE_TOQUE_MS
      ) {
        duplicado = ultimo;
        return fresca;
      }
      previo = ultimo;
      return {
        ...fresca,
        others: { ...(fresca.others || {}), barraTecnologica: { ...stored, cierre } },
      };
    });
    if (!reserva.success) throw new Error(reserva.error || 'No se pudo guardar el cierre.');
    if (duplicado) return { success: true, cierre: duplicado };

    // 2) Recien ahora se mueve el deposito. Si falla, el cierre reservado se deshace.
    if (ajustes.length > 0) {
      try {
        await moverStock(ajustes);
      } catch (e) {
        await actualizarFiesta(fiestaId, (fresca) => {
          const stored = getStoredBarData(fresca);
          const { cierre: _descartado, ...resto } = stored;
          return {
            ...fresca,
            others: { ...(fresca.others || {}), barraTecnologica: previo ? { ...resto, cierre: previo } : resto },
          };
        }).catch(() => undefined);
        throw e;
      }
      // 3) Se marca terminado con la fecha en que se movió el depósito.
      const { ajustePendiente: _pendiente, ...cierreSinPendiente } = cierre;
      const cierreListo: CierreDeBarraGuardado = {
        ...cierreSinPendiente,
        depositoMovidoEn: new Date().toISOString(),
      };
      const final = await actualizarFiesta(fiestaId, (fresca) => {
        const stored = getStoredBarData(fresca);
        if (stored.cierre?.at !== cierre.at) return fresca;
        return { ...fresca, others: { ...(fresca.others || {}), barraTecnologica: { ...stored, cierre: cierreListo } } };
      });
      if (!final.success) {
        throw new Error(`El depósito ya quedó ajustado, pero no se pudo guardar el registro del cierre: ${final.error || 'error al guardar'}.`);
      }
      return { success: true, cierre: cierreListo };
    }
    return { success: true, cierre };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudo guardar el cierre de barra.' };
  }
  });
}

const VENTANA_DOBLE_TOQUE_MS = 5 * 60 * 1000;

async function moverStock(ajustes: Array<{ insumoId: string; ajuste: number }>) {
  const db = await getDb();
  if (db) {
    await db.runTransaction(async (transaction) => {
      const refs = ajustes.map((item) => db.collection('insumos').doc(item.insumoId));
      const snapshots = await transaction.getAll(...refs);
      snapshots.forEach((snapshot, index) => {
        if (!snapshot.exists) return;
        const available = Number(snapshot.data()?.cantidadDisponible);
        if (!Number.isFinite(available)) return;
        transaction.update(snapshot.ref, { cantidadDisponible: Math.max(0, available + ajustes[index].ajuste) });
      });
    });
    limpiarCacheInsumos();
    return;
  }
  await enLaColaDeStock(async () => {
    const inventory = await readData<ServicioEmpresa[]>(INSUMOS_FILE, []);
    for (const item of ajustes) {
      const supply = inventory.find((candidate) => candidate.id === item.insumoId);
      if (supply && supply.cantidadDisponible !== undefined) {
        supply.cantidadDisponible = Math.max(0, supply.cantidadDisponible + item.ajuste);
      }
    }
    await writeData(INSUMOS_FILE, inventory);
    limpiarCacheInsumos();
  });
}

export async function getBarPedidosListos(fiestaId: string): Promise<{
  success: boolean;
  eventName?: string;
  orders?: BarDrinkOrder[];
  error?: string;
}> {
  try {
    const fiesta = await getFiestaById(fiestaId, LECTURA_COMPLETA);
    if (!fiesta) throw new Error('Fiesta no encontrada.');
    const firestoreOrders = await getFirestoreOrders(fiestaId).catch(() => null);
    const orders = pedidosDeLaFiesta(fiesta, firestoreOrders);
    const listos = orders
      .filter((o) => o.status === 'listo')
      .map(({ id, fiestaId: fId, drinkId, drinkName, guestName, tableNumber, status, createdAt, updatedAt, source, version }) => ({
        id,
        fiestaId: fId,
        drinkId,
        drinkName,
        guestName,
        ...(tableNumber ? { tableNumber } : {}),
        status,
        createdAt,
        updatedAt,
        source,
        ...(version ? { version } : {}),
      }));
    return {
      success: true,
      eventName: fiesta.configuracion?.nombreEvento || 'Evento AK',
      orders: listos,
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'No se pudieron cargar los pedidos listos.' };
  }
}

export async function guardarAperturaDeBarraAction(
  fiestaId: string,
  botellasRecibidas: Record<string, number>,
): Promise<{ success: boolean; apertura?: AperturaDeBarraGuardada; error?: string }> {
  try {
    await requireEventPermission(fiestaId, PERMISO_DE_LA_BARRA);
    const apertura: AperturaDeBarraGuardada = {
      at: new Date().toISOString(),
      botellasRecibidas,
    };
    // Solo cambia `apertura`, sobre lo que hay en ese momento (sin pisar pedidos nuevos).
    const result = await actualizarFiesta(fiestaId, (fresca) => ({
      ...fresca,
      others: {
        ...(fresca.others || {}),
        barraTecnologica: { ...getStoredBarData(fresca), apertura },
      },
    }));
    if (!result.success) throw new Error(result.error || 'No se pudo guardar la apertura.');
    return { success: true, apertura };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al guardar la apertura.' };
  }
}

