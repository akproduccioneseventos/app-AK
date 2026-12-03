/** @jest-environment node */

const mockFiestas: any[] = [];
const mockPropuestas: any[] = [];
const mockMensajes: any[] = [];

jest.mock('@/lib/auth/require-session', () => ({
  requireAppSession: jest.fn(async () => ({ userId: 'u_duenio', role: 'admin', perfil: 'dueno' })),
  requirePermiso: jest.fn(async () => ({ ok: true, user: { perfil: 'dueno', role: 'admin' } })),
}));

jest.mock('@/app/actions/fiesta/fiesta.actions', () => ({
  getAllFiestas: jest.fn(async () => mockFiestas),
  getFiestaById: jest.fn(async () => null),
  saveFiesta: jest.fn(async () => ({ success: true })),
}));

jest.mock('@/app/actions/activos-fijos', () => ({
  getActivosFijos: jest.fn(async () => []),
}));

jest.mock('@/lib/asistente/propuestas-service', () => ({
  getPropuestas: jest.fn(async () => mockPropuestas),
  aceptarPropuesta: jest.fn(),
  aprobarPlanMultipaso: jest.fn(),
  descartarNoAvisarMas: jest.fn(),
  agregarPropuestasDeduplicadas: jest.fn(),
}));

jest.mock('@/app/actions/scheduled-messages', () => ({
  getScheduledMessages: jest.fn(async () => mockMensajes),
  markMessageAsSent: jest.fn(),
  cancelScheduledMessage: jest.fn(),
  updateScheduledMessageText: jest.fn(),
}));

jest.mock('@/app/actions/blog', () => ({
  getBlogPosts: jest.fn(async () => []),
}));

jest.mock('@/lib/ia/reglas-de-la-ia', () => ({
  getReglasDeLaIA: jest.fn(async () => []),
  guardarReglaIA: jest.fn(),
  getReglaParaTarea: jest.fn(),
  registrarAccionSola: jest.fn(),
  getRegistroAccionesSolas: jest.fn(async () => []),
  registrarDecisionDuenio: jest.fn(),
  getResumenMensualAprendizaje: jest.fn(async () => ''),
}));

jest.mock('@/lib/agentes/motor-agentes', () => ({
  getHistorialEjecuciones: jest.fn(async () => []),
  ejecutarPerseguidorPresupuestos: jest.fn(),
}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async (file: string, fallback: any) => {
    if (file === 'fiestas.json') return mockFiestas;
    return fallback;
  }),
  readDataConDetalle: jest.fn(async (_file: string, fallback: any) => ({ valor: fallback, huboFalla: false })),
  writeData: jest.fn(async () => undefined),
  mutateDataItem: jest.fn(),
}));

import { esFiestaDePrueba } from '@/lib/events/event-ordering';
import { getAlertasGlobales, getAlertasPorFiesta } from '@/app/actions/alertas.actions';
import { getCentroDeControlDatos } from '@/app/actions/centro-de-control';

describe('Orden 383 Bloque 8 y Pregunta 259: las alertas no cuentan pruebas ni pasadas', () => {
  beforeEach(() => {
    mockFiestas.length = 0;
    mockPropuestas.length = 0;
    mockMensajes.length = 0;
  });

  it('esFiestaDePrueba detecta ids e2e_/prueba_ y palabra entera "prueba" sin falsos positivos', () => {
    expect(esFiestaDePrueba({ id: 'e2e_fiesta_1' })).toBe(true);
    expect(esFiestaDePrueba({ id: 'PRUEBA_123' })).toBe(true);
    expect(esFiestaDePrueba({ configuracion: { nombreEvento: 'Evento de PRUEBA FUNCIONAL 28NOV' } as any })).toBe(true);
    expect(esFiestaDePrueba({ nombre: 'Boda de prueba' })).toBe(true);
    expect(esFiestaDePrueba({ clientName: 'Prueba Cliente' })).toBe(true);
    expect(esFiestaDePrueba({ id: 'f_real', configuracion: { nombreEvento: 'Comprobante Boda Ana' } as any })).toBe(false);
  });

  it('fiesta de mayo (pasada) sin seña no da alerta; fiesta de mayo con saldo pendiente sí da alerta; "Evento de PRUEBA FUNCIONAL" no da alertas', async () => {
    mockFiestas.push(
      {
        id: 'fiesta_mayo_sin_sena',
        estado: 'Confirmada',
        configuracion: {
          nombreEvento: 'Fiesta de Mayo sin seña',
          fechaEvento: '2025-05-10',
        },
        planDePagos: { cuotas: [] },
        tareas: [{ id: 't1', texto: 'Confirmar menú', completada: false, fechaLimite: '2025-05-01' }],
      },
      {
        id: 'fiesta_mayo_con_saldo',
        estado: 'Confirmada',
        configuracion: {
          nombreEvento: 'Fiesta de Mayo con saldo',
          fechaEvento: '2025-05-20',
        },
        planDePagos: {
          cuotas: [
            { id: 'c1', monto: 10000, estado: 'pendiente', fechaVencimiento: '2025-04-01' },
            { id: 'c2', monto: 25000, estado: 'vencido', fechaVencimiento: '2025-05-15' },
          ],
        },
        tareas: [{ id: 't2', texto: 'Armado', completada: false, fechaLimite: '2025-05-18' }],
      },
      {
        id: 'e2e_funcional_28nov',
        estado: 'Confirmada',
        configuracion: {
          nombreEvento: 'Evento de PRUEBA FUNCIONAL 28NOV',
          fechaEvento: '2099-12-01',
        },
        planDePagos: {
          cuotas: [{ id: 'c3', monto: 15000, estado: 'vencido', fechaVencimiento: '2025-01-01' }],
        },
      },
      {
        id: 'fiesta_real_prueba_nombre',
        estado: 'Confirmada',
        configuracion: {
          nombreEvento: 'Evento de PRUEBA FUNCIONAL',
          fechaEvento: '2099-12-15',
        },
        planDePagos: { cuotas: [] },
      },
    );

    const globales = await getAlertasGlobales();

    expect(globales.some((a) => a.fiestaId === 'fiesta_mayo_sin_sena')).toBe(false);
    expect(globales.some((a) => a.fiestaId === 'e2e_funcional_28nov')).toBe(false);
    expect(globales.some((a) => a.fiestaId === 'fiesta_real_prueba_nombre')).toBe(false);

    const alertasMayoSaldo = globales.filter((a) => a.fiestaId === 'fiesta_mayo_con_saldo');
    expect(alertasMayoSaldo).toHaveLength(1);
    expect(alertasMayoSaldo[0].id).toBe('cuota-vencida_fiesta_mayo_con_saldo');

    expect(await getAlertasPorFiesta('fiesta_mayo_sin_sena')).toEqual([]);
    expect(await getAlertasPorFiesta('e2e_funcional_28nov')).toEqual([]);
    expect(await getAlertasPorFiesta('fiesta_real_prueba_nombre')).toEqual([]);

    const porFiestaSaldo = await getAlertasPorFiesta('fiesta_mayo_con_saldo');
    expect(porFiestaSaldo).toHaveLength(1);
    expect(porFiestaSaldo[0].id).toBe('cuota-vencida_fiesta_mayo_con_saldo');
  });

  it('fiesta sin fecha mantiene sus alertas como hoy y paraTuOk excluye pruebas y no-cobros pasados', async () => {
    mockFiestas.push(
      {
        id: 'fiesta_sin_fecha',
        estado: 'Confirmada',
        configuracion: { nombreEvento: 'Cumple sin fecha' },
        planDePagos: { cuotas: [] },
      },
      {
        id: 'fiesta_mayo_pasada',
        estado: 'Confirmada',
        configuracion: { nombreEvento: 'Boda Mayo', fechaEvento: '2025-05-05' },
      },
      {
        id: 'prueba_funcional_1',
        estado: 'Confirmada',
        configuracion: { nombreEvento: 'Evento de PRUEBA FUNCIONAL', fechaEvento: '2099-05-05' },
      },
    );

    const globales = await getAlertasGlobales();
    expect(globales.some((a) => a.fiestaId === 'fiesta_sin_fecha' && a.id.startsWith('falta-sena_'))).toBe(true);

    mockPropuestas.push(
      {
        id: 'prop_prueba',
        estado: 'pendiente',
        area: 'cobros',
        fiestaId: 'prueba_funcional_1',
        clienteNombre: 'Evento de PRUEBA FUNCIONAL',
        titulo: 'Cobrar cuota',
        quePropone: 'Enviar recordatorio',
      },
      {
        id: 'prop_pasada_prep',
        estado: 'pendiente',
        area: 'fiestas',
        fiestaId: 'fiesta_mayo_pasada',
        tipoPropuesta: 'cronograma',
        titulo: 'Armar cronograma',
        quePropone: 'Revisar horarios',
      },
      {
        id: 'prop_pasada_cobro',
        estado: 'pendiente',
        area: 'cobros',
        fiestaId: 'fiesta_mayo_pasada',
        tipoPropuesta: 'cuota_vencida',
        titulo: 'Cobrar saldo pendiente',
        quePropone: 'Enviar recordatorio de saldo',
      },
    );

    mockMensajes.push(
      {
        id: 'msg_pasada_bienvenida',
        status: 'pendiente',
        targetType: 'cliente',
        targetId: 'fiesta_mayo_pasada',
        fiestaId: 'fiesta_mayo_pasada',
        targetName: 'Boda Mayo',
        templateType: 'bienvenida',
        messageText: 'Hola!',
        scheduledAt: '2025-05-01T10:00:00Z',
      },
      {
        id: 'msg_pasada_pago',
        status: 'pendiente',
        targetType: 'cliente',
        targetId: 'fiesta_mayo_pasada',
        fiestaId: 'fiesta_mayo_pasada',
        targetName: 'Boda Mayo',
        templateType: 'pago_vencido',
        messageText: 'Tenés un saldo pendiente',
        scheduledAt: '2025-05-25T10:00:00Z',
      },
    );

    const centro = await getCentroDeControlDatos();
    const idsOk = centro.paraTuOk.map((item) => item.id);
    expect(idsOk).not.toContain('prop_prueba');
    expect(idsOk).not.toContain('prop_pasada_prep');
    expect(idsOk).not.toContain('msg_pasada_bienvenida');
    expect(idsOk).toContain('prop_pasada_cobro');
    expect(idsOk).toContain('msg_pasada_pago');
  });
});
