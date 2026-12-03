/** @jest-environment node */

let store: Record<string, any> = {};
let mockArmadoConfig: any = {
  mostrarPrecios: false,
  paquetes: [{ id: 'p1', nombre: 'Plata', descripcion: 'Básico' }],
  menus: [{ id: 'm1', nombre: 'Clásico', descripcion: 'Entrada y plato' }],
  clubUruguayConfig: {
    activo: true,
    precio: 35000,
    prestaciones: ['Salón céntrico en Salto'],
  },
};

const mockPedirTexto = jest.fn(async () => ({
  ok: true,
  texto: 'Los precios los ves en el presupuesto y en la reunión con el equipo.',
}));

jest.mock('server-only', () => ({}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async (file: string, fallback: any) =>
    file in store ? JSON.parse(JSON.stringify(store[file])) : JSON.parse(JSON.stringify(fallback)),
  ),
  writeData: jest.fn(async (file: string, data: any) => {
    store[file] = JSON.parse(JSON.stringify(data));
    return true;
  }),
  mutateDataItem: jest.fn(async () => null),
}));

jest.mock('@/app/actions/armado-rapido', () => ({
  getArmadoRapidoConfig: jest.fn(async () => mockArmadoConfig),
}));

jest.mock('@/app/actions/servicios-empresa', () => ({
  getServiciosEmpresaPublicos: jest.fn(async () => [
    {
      id: 'srv_1',
      nombre: 'Barra de Tragos Premium',
      categoria: 'Barra',
      tipoItem: 'Servicio',
      precioVenta: 45000,
      calculationMethod: 'fijo',
    },
  ]),
}));

jest.mock('@/app/actions/salones', () => ({
  getSalonesPublicos: jest.fn(async () => [
    { id: 'sal_1', nombre: 'Salón Prado', capacidad: 180, direccion: 'Salto' },
  ]),
}));

jest.mock('@/app/actions/simulador-v2', () => ({
  checkDateAvailability: jest.fn(async () => ({ isOccupied: false, suggestions: [] })),
}));

jest.mock('@/ai/genkit', () => ({
  geminiCommercialModel: 'googleai/gemini-flash-latest',
}));

jest.mock('@/ai/cerebro', () => ({
  pedirTexto: (...args: any[]) => (mockPedirTexto as any)(...args),
}));

import { atenderProspectoUnificado } from '@/lib/whatsapp/asistente-de-prospectos';

describe('Orden 385 B6 — el asistente respeta el interruptor mostrarPrecios', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    store = {
      'asistente-prospectos-estados.json': {},
      'crm-leads.json': [],
    };
  });

  it('con mostrarPrecios: false, el prompt enviado a la IA NO contiene "$"', async () => {
    mockArmadoConfig.mostrarPrecios = false;

    await atenderProspectoUnificado({
      canal: 'whatsapp',
      remitenteId: '59899123456',
      texto: '¿Tienen barra de tragos y qué incluye Club Uruguay?',
      bienvenidaYaMostrada: true,
    });

    expect(mockPedirTexto).toHaveBeenCalledTimes(1);
    const promptArgs = (mockPedirTexto.mock.calls as any[][])[0]?.[0];
    const systemPrompt: string = promptArgs?.system || '';

    expect(systemPrompt).toContain('Barra de Tragos Premium');
    expect(systemPrompt).toContain('Club Uruguay');
    expect(systemPrompt).not.toContain('$');
    expect(systemPrompt).not.toContain('45.000');
    expect(systemPrompt).not.toContain('35.000');
    expect(systemPrompt).toContain('en el presupuesto');
    expect(systemPrompt).toContain('reunión');
  });

  it('con mostrarPrecios: true, mantiene los precios de lista en el contexto para la IA', async () => {
    mockArmadoConfig.mostrarPrecios = true;

    await atenderProspectoUnificado({
      canal: 'whatsapp',
      remitenteId: '59899654321',
      texto: '¿Tienen barra de tragos y qué incluye Club Uruguay?',
      bienvenidaYaMostrada: true,
    });

    expect(mockPedirTexto).toHaveBeenCalledTimes(1);
    const promptArgs = (mockPedirTexto.mock.calls as any[][])[0]?.[0];
    const systemPrompt: string = promptArgs?.system || '';

    expect(systemPrompt).toContain('Precio de lista: $45.000 UYU');
    expect(systemPrompt).toContain('$35.000 UYU');
  });
});
