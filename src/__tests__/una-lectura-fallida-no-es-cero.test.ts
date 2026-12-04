/** @jest-environment node */

import { marcarLecturaFallida } from '@/lib/marca-de-lectura';

describe('Orden 383 Bloque 9 y 10: una lectura fallida no es cero', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('con readData devolviendo lectura fallida, getEstadoConexiones trae lecturaIncompleta: true', async () => {
    jest.doMock('@/lib/auth/require-session', () => ({
      requireAppSession: jest.fn(async () => ({ userId: 'u_admin', role: 'admin' })),
    }));
    jest.doMock('@/lib/data-service', () => ({
      readData: jest.fn(async (file: string, fallback: any) => {
        if (file === 'social-connections.json') {
          return marcarLecturaFallida([], 'timeout leyendo social-connections');
        }
        return fallback;
      }),
    }));

    const { getEstadoConexiones } = await import('@/app/actions/conexiones-estado.actions');
    const conexiones = await getEstadoConexiones();

    expect(Array.isArray(conexiones)).toBe(true);
    expect(conexiones.length).toBeGreaterThan(5);
    expect((conexiones as any).lecturaIncompleta).toBe(true);
    expect(conexiones[0]?.lecturaIncompleta).toBe(true);
  });

  it('el vigilante reintenta una vez y reporta qué lectura falló y si fue por tiempo', async () => {
    const mockReadDataConDetalle = jest.fn(async (file: string) => {
      if (file === 'fiestas.json') {
        return { valor: [], huboFalla: false };
      }
      if (file === 'insumos.json') {
        return {
          valor: [],
          huboFalla: true,
          motivo: 'La base no contesto a tiempo leyendo insumos.json.',
        };
      }
      return { valor: [], huboFalla: false };
    });

    jest.doMock('@/lib/data-service', () => ({
      readData: jest.fn(async (_file: string, fallback: any) => fallback),
      readDataConDetalle: mockReadDataConDetalle,
      writeData: jest.fn(async () => undefined),
    }));
    jest.doMock('@/lib/generic-json-store', () => ({
      mutarDocumento: jest.fn(async (_f: string, _d: any, cb: any) => cb([])),
      mutateGenericJsonArray: jest.fn(async () => []),
    }));

    const { ejecutarVigilanteNoche } = await import('@/lib/agentes/motor-agentes');
    const registro = await ejecutarVigilanteNoche(new Date('2026-12-02T23:00:00-03:00'));

    expect(registro.estado).toBe('error');
    const llamadasInsumos = mockReadDataConDetalle.mock.calls.filter(([f]) => f === 'insumos.json');
    const llamadasFiestas = mockReadDataConDetalle.mock.calls.filter(([f]) => f === 'fiestas.json');
    expect(llamadasFiestas).toHaveLength(1);
    expect(llamadasInsumos).toHaveLength(2);

    const textoHallazgo = registro.hallazgos.join(' ');
    expect(textoHallazgo).toContain('inventario');
    expect(textoHallazgo).not.toContain('fiestas:');
    expect(textoHallazgo).toMatch(/timeout|tiempo/i);
    expect(textoHallazgo).toContain('La base no contesto a tiempo leyendo insumos.json.');
  });

  it('si el reintento del vigilante sale bien, no devuelve estado de error', async () => {
    let intentosFiestas = 0;
    const mockReadDataConDetalle = jest.fn(async (file: string) => {
      if (file === 'fiestas.json') {
        intentosFiestas += 1;
        if (intentosFiestas === 1) {
          return { valor: [], huboFalla: true, motivo: 'timeout temporal' };
        }
        return { valor: [], huboFalla: false };
      }
      return { valor: [], huboFalla: false };
    });

    jest.doMock('@/lib/data-service', () => ({
      readData: jest.fn(async (_file: string, fallback: any) => fallback),
      readDataConDetalle: mockReadDataConDetalle,
      writeData: jest.fn(async () => undefined),
    }));
    jest.doMock('@/lib/generic-json-store', () => ({
      mutarDocumento: jest.fn(async (_f: string, _d: any, cb: any) => cb([])),
      mutateGenericJsonArray: jest.fn(async () => []),
    }));

    const { ejecutarVigilanteNoche } = await import('@/lib/agentes/motor-agentes');
    const registro = await ejecutarVigilanteNoche(new Date('2026-12-02T23:00:00-03:00'));

    expect(intentosFiestas).toBe(2);
    expect(registro.estado).not.toBe('error');
  });

  it('readDataConDetalle registra lecturas > 3000 ms en lecturas-lentas.json y nunca sobre sí mismo', async () => {
    jest.dontMock('@/lib/data-service');
    const mockMutateArray = jest.fn(async (_file: string, cb: (lista: any[]) => any[]) => cb([]));
    const nowSpy = jest.spyOn(Date, 'now');
    nowSpy
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(1000)
      .mockReturnValueOnce(4500);

    jest.doMock('server-only', () => ({}));
    jest.doMock('@/lib/firebase-sync', () => ({
      readFromFirestore: jest.fn(async () => []),
      syncToFirestore: jest.fn(),
    }));
    jest.doMock('@/lib/generic-json-store', () => ({
      readGenericJsonFile: jest.fn(async () => null),
      syncGenericJsonFile: jest.fn(),
      leerGenericJsonParaGuardarEncima: jest.fn(),
      mutateGenericJsonArray: mockMutateArray,
    }));
    jest.doMock('@/lib/logger', () => ({
      isBuildTime: () => false,
      isDefaultCredentialError: () => false,
      warn: jest.fn(),
      error: jest.fn(),
      compactError: (e: any) => String(e),
    }));

    const prevLocalOnly = process.env.AK_USE_LOCAL_JSON_ONLY;
    delete process.env.AK_USE_LOCAL_JSON_ONLY;

    try {
      const { readDataConDetalle } = await import('@/lib/data-service');
      await readDataConDetalle('fiestas.json', []);
      await new Promise((r) => setTimeout(r, 0));

      expect(mockMutateArray).toHaveBeenCalledTimes(1);
      expect(mockMutateArray.mock.calls[0][0]).toBe('lecturas-lentas.json');
      const guardada = await mockMutateArray.mock.results[0].value;
      expect(guardada[0].archivo).toBe('fiestas.json');
      expect(guardada[0].duracionMs).toBeGreaterThan(3000);

      // Si lee lecturas-lentas.json aunque demore, no vuelve a registrar
      mockMutateArray.mockClear();
      nowSpy.mockReturnValueOnce(10000).mockReturnValueOnce(10000).mockReturnValueOnce(15000);
      await readDataConDetalle('lecturas-lentas.json', []);
      await new Promise((r) => setTimeout(r, 0));
      expect(mockMutateArray).not.toHaveBeenCalled();
    } finally {
      nowSpy.mockRestore();
      if (prevLocalOnly !== undefined) process.env.AK_USE_LOCAL_JSON_ONLY = prevLocalOnly;
    }
  });

  it('/api/health detecta lectura fallida con esLecturaFallida y devuelve lecturasLentas recientes', async () => {
    jest.doMock('@/lib/firebase/firestore', () => ({
      checkFirestoreConnection: jest.fn(async () => true),
    }));
    jest.doMock('@/lib/data-service', () => ({
      readData: jest.fn(async (file: string, fallback: any) => {
        if (file === 'google-workspace.json') {
          return marcarLecturaFallida({}, 'timeout');
        }
        if (file === 'lecturas-lentas.json') {
          return [{ archivo: 'fiestas.json', duracionMs: 4200, hora: '2026-12-02T20:00:00.000Z' }];
        }
        return fallback;
      }),
    }));

    const { GET } = await import('@/app/api/health/route');
    const body = await (await GET()).json();

    expect(body.lecturaIncompleta).toBe(true);
    expect(body.lecturasLentas).toHaveLength(1);
    expect(body.lecturasLentas[0].archivo).toBe('fiestas.json');
  });
});
