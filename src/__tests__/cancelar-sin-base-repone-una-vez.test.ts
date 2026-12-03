/** @jest-environment node */

const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const almacen: Record<string, any> = {};
let fallarEscrituraFiesta = false;
let escriturasInsumos = 0;

jest.mock('server-only', () => ({}));
jest.mock('@/lib/firebase/server', () => ({ dbAdmin: null, authAdmin: null }));
jest.mock('@/lib/firebase/modo-local', () => ({ sinBaseDisponible: jest.fn(() => true) }));
jest.mock('@/lib/auth/session-token', () => ({ verifySession: jest.fn(async () => ({ success: false })) }));
jest.mock('@/lib/auth/event-access', () => ({ requireEventPermission: jest.fn(async () => undefined) }));
jest.mock('@/lib/commercial/public-rate-limit', () => ({ enforcePublicRateLimit: jest.fn(async () => undefined) }));
jest.mock('@/lib/carta-tragos/leer-carta-master', () => ({ leerCartaTragosMaster: jest.fn(async () => []) }));
jest.mock('@/lib/insumos/leer-insumos', () => ({
  leerInsumosCrudos: jest.fn(async () => copia(almacen['insumos.json'] || [])),
  limpiarCacheInsumos: jest.fn(),
}));
jest.mock('@/app/actions/fiesta/fiesta.actions', () => ({
  getFiestaById: jest.fn(async (id: string) => (almacen[`fiestas/${id}.json`] ? copia(almacen[`fiestas/${id}.json`]) : null)),
  requireFiestaWriteAccess: jest.fn(async () => undefined),
  saveFiesta: jest.fn(async () => ({ success: true })),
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
      if (archivo.startsWith('fiestas/') && fallarEscrituraFiesta) {
        throw new Error('Error simulado al guardar fiesta');
      }
      if (archivo === 'insumos.json') {
        escriturasInsumos += 1;
      }
      almacen[archivo] = copia(datos);
    }),
  };
});

import { cancelBarDrinkOrder, changeBarDrinkOrder } from '@/app/actions/fiesta/barra-tecnologica.actions';

function crearFiestaInicial() {
  return {
    id: 'f_cancel',
    configuracion: { nombreEvento: 'Fiesta Cancelacion' },
    modulosContratados: { barraTecnologica: true },
    cartaTragos: {
      items: [
        { id: 'gin-tonic', nombre: 'Gin Tonic', recetaIngredientes: [{ insumoId: 'ins-gin', nombre: 'Gin', cantidad: 1, unidad: 'Botella' }] },
        { id: 'negroni', nombre: 'Negroni', recetaIngredientes: [{ insumoId: 'ins-gin', nombre: 'Gin', cantidad: 1, unidad: 'Botella' }] },
      ],
    },
    invitados: [
      { id: 'g1', nombre: 'Lucía', tableNumber: '1', guestAccessToken: 'tok-lucia' },
    ],
    others: {
      barraTecnologica: {
        settings: { enabled: true, openingTime: '', closingTime: '' },
        orders: [
          {
            id: 'ord_1',
            fiestaId: 'f_cancel',
            drinkId: 'gin-tonic',
            drinkName: 'Gin Tonic',
            version: 'con_alcohol',
            guestName: 'Lucía',
            guestId: 'g1',
            status: 'nuevo',
            stockMovements: [{ insumoId: 'ins-gin', cantidad: 2 }],
            createdAt: '2026-12-03T00:00:00.000Z',
            updatedAt: '2026-12-03T00:00:00.000Z',
            source: 'touchscreen',
          },
        ],
      },
    },
  };
}

describe('Orden 385 B4 — Cancelar pedido sin base repone botellas una sola vez', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(almacen)) delete almacen[k];
    fallarEscrituraFiesta = false;
    escriturasInsumos = 0;
    almacen['fiestas/f_cancel.json'] = crearFiestaInicial();
    almacen['insumos.json'] = [{ id: 'ins-gin', nombre: 'Gin', cantidadDisponible: 8, unidad: 'Botella' }];
  });

  it('dos cancelaciones simultáneas sobre copia reponen el stock una sola vez', async () => {
    const [r1, r2] = await Promise.all([
      cancelBarDrinkOrder('f_cancel', 'ord_1', 'g1', 'tok-lucia'),
      cancelBarDrinkOrder('f_cancel', 'ord_1', 'g1', 'tok-lucia'),
    ]);

    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(escriturasInsumos).toBe(1);
    expect(almacen['insumos.json'][0].cantidadDisponible).toBe(10);
    const pedido = almacen['fiestas/f_cancel.json'].others.barraTecnologica.orders[0];
    expect(pedido.status).toBe('cancelado');
    expect(pedido.stockRestoredAt).toBeTruthy();
  });

  it('si el guardado del respaldo falla, reponerStock no se llama (0 veces)', async () => {
    fallarEscrituraFiesta = true;

    const res = await cancelBarDrinkOrder('f_cancel', 'ord_1', 'g1', 'tok-lucia');

    expect(res.success).toBe(false);
    expect(escriturasInsumos).toBe(0);
    expect(almacen['insumos.json'][0].cantidadDisponible).toBe(8);
  });

  it('dos cambios simultáneos sobre el mismo pedido viejo no devuelven sus botellas dos veces', async () => {
    const [c1, c2] = await Promise.all([
      changeBarDrinkOrder('f_cancel', 'ord_1', 'negroni', 'g1', 'tok-lucia', 'con_alcohol', 'chg-1'),
      changeBarDrinkOrder('f_cancel', 'ord_1', 'negroni', 'g1', 'tok-lucia', 'con_alcohol', 'chg-2'),
    ]);

    expect(c1.success).toBe(true);
    expect(c2.success).toBe(true);
    // Stock inicial 8: descontó los 2 pedidos nuevos (-2 -> 6) y repuso el pedido viejo ord_1 UNA sola vez (+2 -> 8).
    // Sin el candado atómico sobre stockRestoredAt adentro de saveFallbackOrders, quedaría en 10 (+4).
    expect(almacen['insumos.json'][0].cantidadDisponible).toBe(8);
    const viejo = almacen['fiestas/f_cancel.json'].others.barraTecnologica.orders.find((o: any) => o.id === 'ord_1');
    expect(viejo.status).toBe('cancelado');
    expect(viejo.stockRestoredAt).toBeTruthy();
  });
});
