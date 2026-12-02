const mockStore: Record<string, any> = {};

jest.mock('@/lib/generic-json-store', () => ({
  mutarDocumentoConTransaccion: jest.fn(async (file: string, def: any, cambiar: (a: any) => any) => {
    const actual = mockStore[file] ?? JSON.parse(JSON.stringify(def));
    const nuevo = await cambiar(JSON.parse(JSON.stringify(actual)));
    if (nuevo === null) return null;
    mockStore[file] = JSON.parse(JSON.stringify(nuevo));
    return mockStore[file];
  }),
}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async (file: string, def: any) => {
    return file in mockStore ? JSON.parse(JSON.stringify(mockStore[file])) : JSON.parse(JSON.stringify(def));
  }),
}));

jest.mock('@/lib/medicion-segura', () => ({
  sePuedeMedir: jest.fn(() => true),
}));

import { sePuedeMedir } from '@/lib/medicion-segura';
import { sumarMomentoSimulador, obtenerMedicionMesSimulador, mesActualUruguay } from '@/lib/marketing/medicion-simulador';

describe('El simulador mide cuánto vende', () => {
  beforeEach(() => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    (sePuedeMedir as jest.Mock).mockReset().mockReturnValue(true);
  });

  it('un recorrido completo suma 1 en empezó, terminó y coordinó reunión cuando sePuedeMedir es true', async () => {
    await sumarMomentoSimulador('empezo');
    await sumarMomentoSimulador('termino');
    await sumarMomentoSimulador('coordinoReunion');
    const conteo = await obtenerMedicionMesSimulador();
    expect(conteo.mes).toBe(mesActualUruguay());
    expect(conteo.empezo).toBe(1);
    expect(conteo.termino).toBe(1);
    expect(conteo.coordinoReunion).toBe(1);
    expect(conteo.venta).toBe(0);
  });

  it('si sePuedeMedir devuelve false, los pasos públicos devuelven null y no suman', async () => {
    (sePuedeMedir as jest.Mock).mockReturnValue(false);
    expect(await sumarMomentoSimulador('empezo')).toBeNull();
    expect(await sumarMomentoSimulador('termino')).toBeNull();
    expect(await sumarMomentoSimulador('coordinoReunion')).toBeNull();
    const conteo = await obtenerMedicionMesSimulador();
    expect(conteo).toEqual({ mes: mesActualUruguay(), empezo: 0, termino: 0, coordinoReunion: 0, venta: 0 });
  });

  it('venta suma sin depender de sePuedeMedir y reiniciar por mes devuelve ceros', async () => {
    (sePuedeMedir as jest.Mock).mockReturnValue(false);
    await sumarMomentoSimulador('venta');
    expect((await obtenerMedicionMesSimulador()).venta).toBe(1);
    expect(await obtenerMedicionMesSimulador('2020-01')).toEqual({
      mes: '2020-01',
      empezo: 0,
      termino: 0,
      coordinoReunion: 0,
      venta: 0,
    });
  });
});
