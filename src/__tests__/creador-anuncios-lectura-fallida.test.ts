/** @jest-environment node */

const mockReadData = jest.fn();
const mockWriteData = jest.fn(async () => undefined);
const mockRequirePermiso = jest.fn();
const mockGetPublicWhatsAppNumber = jest.fn();
const mockLoadMetaCommercialMetrics = jest.fn();
const mockGetMetaAdsSummary = jest.fn();

jest.mock('@/lib/auth/require-session', () => ({
  requirePermiso: (...args: any[]) => mockRequirePermiso(...args),
}));

jest.mock('@/app/actions/whatsapp', () => ({
  getPublicWhatsAppNumber: (...args: any[]) => mockGetPublicWhatsAppNumber(...args),
}));

jest.mock('@/lib/data-service', () => ({
  readData: (...args: any[]) => mockReadData(...args),
  writeData: (...args: any[]) => mockWriteData(...args),
}));

jest.mock('@/lib/marketing/meta-commercial-metrics', () => ({
  loadMetaCommercialMetrics: (...args: any[]) => mockLoadMetaCommercialMetrics(...args),
}));

jest.mock('@/lib/marketing/meta-ads', () => ({
  getMetaAdsSummary: (...args: any[]) => mockGetMetaAdsSummary(...args),
}));

import { generarNuevoAnuncio } from '@/app/actions/creador-anuncios';

describe('Creador de anuncios: lectura fallida no devuelve éxito', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequirePermiso.mockResolvedValue({
      ok: true,
      user: { userId: 'u-crm-1', email: 'equipo@akproducciones.uy' },
    });
    mockGetPublicWhatsAppNumber.mockResolvedValue('099123456');
    mockLoadMetaCommercialMetrics.mockResolvedValue(null);
    mockGetMetaAdsSummary.mockResolvedValue(null);
  });

  it('cuando readData para catalogo-fotos.json falla, devuelve { success: false, error: "Base caída" }', async () => {
    mockReadData.mockImplementation(async (file: string, fallback: unknown) => {
      if (file === 'catalogo-fotos.json') {
        throw new Error('Base caída');
      }
      return fallback;
    });

    const res = await generarNuevoAnuncio({
      tipoEvento: '15_anos',
      objetivo: 'whatsapp',
      tono: 'emocional_familiar',
    });

    expect(res).toEqual({
      success: false,
      error: 'Base caída',
    });
  });

  it('cuando readData devuelve datos válidos, genera el anuncio con sus textos principales', async () => {
    mockReadData.mockImplementation(async (file: string, fallback: unknown) => {
      if (file === 'catalogo-fotos.json') {
        return [{ url: 'https://akproducciones.uy/foto-15.jpg', titulo: 'Pista LED 15 años' }];
      }
      if (file === 'testimonials.json') {
        return [{ clientName: 'Laura', testimonialText: 'La fiesta fue inolvidable para todos.', fiestaNombre: '15 de Sofía' }];
      }
      if (file === 'servicios-empresa.json') {
        return [{ nombre: 'Barra de tragos', precioVenta: 25000 }];
      }
      return fallback;
    });

    const res = await generarNuevoAnuncio({
      tipoEvento: '15_anos',
      objetivo: 'whatsapp',
      tono: 'emocional_familiar',
      beneficioDestacado: 'Pista LED incluida',
    });

    expect(res.success).toBe(true);
    expect(res.error).toBeUndefined();
    expect(res.anuncio).toBeDefined();
    expect(res.anuncio?.tipoEvento).toBe('15_anos');
    expect(res.anuncio?.objetivo).toBe('whatsapp');
    expect(res.anuncio?.tono).toBe('emocional_familiar');
    expect(res.anuncio?.tituloGancho.length).toBeGreaterThan(10);
    expect(res.anuncio?.textoPrincipal).toContain('Pista LED incluida');
    expect(res.anuncio?.textoPrincipal).toContain('La fiesta fue inolvidable para todos.');
    expect(res.anuncio?.llamadoAccion.length).toBeGreaterThan(3);
    expect(res.anuncio?.enlaceDestino).toContain('https://wa.me/099123456');
  });
});
