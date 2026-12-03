/** @jest-environment node */

const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

const barOrders: Record<string, any> = {};
const insumosMap: Record<string, any> = {};
const almacen: Record<string, any> = {};

const mockLoggerWarn = jest.fn();
const mockLoggerError = jest.fn();
const mockLoggerInfo = jest.fn();

let lanzarErrorDespuesDeGuardar = false;
let descuentosDeStock = 0;

const mockDb = {
  collection: jest.fn((name: string) => ({
    doc: jest.fn((id: string) => ({
      id,
      _collection: name,
      get: jest.fn(async () => {
        if (name === 'bar_drink_orders') {
          const item = barOrders[id];
          return item ? { exists: true, data: () => copia(item) } : { exists: false, data: () => undefined };
        }
        if (name === 'insumos') {
          const item = insumosMap[id];
          return item ? { exists: true, data: () => copia(item), ref: { id } } : { exists: false, data: () => undefined, ref: { id } };
        }
        return { exists: false, data: () => undefined };
      }),
      set: jest.fn(async (data: any) => {
        if (name === 'bar_drink_orders') barOrders[id] = copia(data);
      }),
    })),
    where: jest.fn(() => ({
      get: jest.fn(async () => ({
        docs: Object.values(barOrders).map((o) => ({ data: () => copia(o) })),
      })),
    })),
  })),
  runTransaction: jest.fn(async (fn: (tx: any) => Promise<any>) => {
    const pendingWrites: Array<() => void> = [];
    const tx = {
      get: jest.fn(async (ref: any) => ref.get()),
      getAll: jest.fn(async (...refs: any[]) => Promise.all(refs.map((r) => r.get()))),
      update: jest.fn((ref: any, patch: any) => {
        pendingWrites.push(() => {
          if (insumosMap[ref.id]) {
            descuentosDeStock += 1;
            insumosMap[ref.id] = { ...insumosMap[ref.id], ...copia(patch) };
          }
        });
      }),
      set: jest.fn((ref: any, data: any) => {
        pendingWrites.push(() => {
          barOrders[ref.id] = copia(data);
        });
      }),
    };
    const res = await fn(tx);
    for (const write of pendingWrites) write();
    if (lanzarErrorDespuesDeGuardar && pendingWrites.length > 0) {
      throw new Error('Corte de red despues de confirmar la transaccion');
    }
    return res;
  }),
};

jest.mock('server-only', () => ({}));
jest.mock('@/lib/firebase/server', () => ({
  get dbAdmin() {
    return mockDb;
  },
  authAdmin: null,
}));
jest.mock('@/lib/firebase/modo-local', () => ({
  sinBaseDisponible: jest.fn(() => false),
}));
jest.mock('@/lib/auth/event-access', () => ({
  requireEventPermission: jest.fn(async () => undefined),
}));
jest.mock('@/lib/commercial/public-rate-limit', () => ({
  enforcePublicRateLimit: jest.fn(async () => undefined),
}));
jest.mock('@/lib/carta-tragos/leer-carta-master', () => ({
  leerCartaTragosMaster: jest.fn(async () => []),
}));
jest.mock('@/lib/insumos/leer-insumos', () => ({
  leerInsumosCrudos: jest.fn(async () => Object.values(insumosMap).map(copia)),
  limpiarCacheInsumos: jest.fn(),
}));
jest.mock('@/lib/logger', () => ({
  info: (...args: unknown[]) => mockLoggerInfo(...args),
  warn: (...args: unknown[]) => mockLoggerWarn(...args),
  error: (...args: unknown[]) => mockLoggerError(...args),
}));
jest.mock('@/lib/data-service', () => {
  const real = jest.requireActual('@/lib/data-service');
  return {
    ...real,
    readData: jest.fn(async (archivo: string, porDefecto: any) =>
      almacen[archivo] === undefined ? copia(porDefecto) : copia(almacen[archivo])),
    readDataConDetalle: jest.fn(async (archivo: string, porDefecto: any) => ({
      valor: almacen[archivo] === undefined ? copia(porDefecto) : copia(almacen[archivo]),
      huboFalla: false,
    })),
    writeData: jest.fn(async (archivo: string, datos: any) => {
      almacen[archivo] = copia(datos);
    }),
  };
});

import { createBarDrinkOrder, createBarmanManualOrder } from '@/app/actions/fiesta/barra-tecnologica.actions';
import { getFiestaById } from '@/app/actions/fiesta/fiesta.actions';

jest.mock('@/app/actions/fiesta/fiesta.actions', () => ({
  getFiestaById: jest.fn(),
  saveFiesta: jest.fn(async () => ({ success: true })),
}));

const FIESTA = {
  id: 'f_barra_doble',
  configuracion: { nombreEvento: 'Fiesta Respaldo' },
  modulosContratados: { barraTecnologica: true },
  cartaTragos: {
    items: [
      {
        id: 'fernet',
        nombre: 'Fernet con Coca',
        recetaIngredientes: [{ insumoId: 'ins-fernet', nombre: 'Fernet', cantidad: 1, unidad: 'Botella' }],
      },
    ],
  },
  others: {
    barraTecnologica: {
      settings: { enabled: true, openingTime: '', closingTime: '' },
      orders: [],
    },
  },
  invitados: [
    { id: 'g1', nombre: 'Sofía', tableNumber: '1', guestAccessToken: 'tok-sofia' },
  ],
};

describe('Orden 384 B3 — El respaldo de la barra no descuenta dos veces', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(barOrders)) delete barOrders[k];
    for (const k of Object.keys(insumosMap)) delete insumosMap[k];
    for (const k of Object.keys(almacen)) delete almacen[k];
    insumosMap['ins-fernet'] = { id: 'ins-fernet', nombre: 'Fernet', cantidadDisponible: 10, unidad: 'Botella' };
    almacen['fiestas/f_barra_doble.json'] = copia(FIESTA);
    almacen['insumos.json'] = [{ id: 'ins-fernet', nombre: 'Fernet', cantidadDisponible: 10, unidad: 'Botella' }];
    (getFiestaById as jest.Mock).mockImplementation(async () => copia(almacen['fiestas/f_barra_doble.json']));
    lanzarErrorDespuesDeGuardar = true;
    descuentosDeStock = 0;
  });

  it('si descontarYGuardarEnUnaOperacion guarda el pedido y luego tira error, devuelve el pedido guardado sin descontar de nuevo', async () => {
    const res = await createBarDrinkOrder({
      fiestaId: 'f_barra_doble',
      drinkId: 'fernet',
      guestName: 'Sofía',
      guestId: 'g1',
      guestAccessToken: 'tok-sofia',
      clientRequestId: 'req-corte-1',
      version: 'con_alcohol',
    });

    expect(res.success).toBe(true);
    expect(res.order?.id).toBe('bar_req-corte-1');
    // Sólo se ejecutó el descuento de la transacción original; el respaldo NO volvió a descontar.
    expect(descuentosDeStock).toBe(1);
    expect(insumosMap['ins-fernet'].cantidadDisponible).toBe(9);
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      '[barra-tecnologica] el pedido ya estaba guardado, no se descuenta de nuevo',
    );
  });

  it('en el pedido manual del barman tampoco descuenta dos veces si el pedido ya quedó guardado', async () => {
    const res = await createBarmanManualOrder({
      fiestaId: 'f_barra_doble',
      drinkId: 'fernet',
      guestName: 'Barman',
      clientRequestId: 'manual-corte-1',
      version: 'con_alcohol',
    });

    expect(res.success).toBe(true);
    expect(res.order?.id).toBe('bar_manual_manual-corte-1');
    expect(descuentosDeStock).toBe(1);
    expect(insumosMap['ins-fernet'].cantidadDisponible).toBe(9);
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      '[barra-tecnologica] el pedido ya estaba guardado, no se descuenta de nuevo',
    );
  });
});
