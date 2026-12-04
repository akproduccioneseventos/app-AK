/** @jest-environment node */

const copia = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const mockPosts = [
  {
    id: 'post_borrado_1',
    platform: 'Facebook',
    isGeneralCampaign: true,
    publishDate: '2026-12-01T15:00:00.000Z',
    text: 'Mirá nuestra nota en https://akproducciones.uy/public/blog/fiestas-salto',
    status: 'Programado',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
];

const mockConnections = [
  {
    platform: 'Facebook',
    isConnected: true,
    pageId: 'fb_page_1',
    pageAccessToken: 'tok_fb_1',
  },
];

const mockWriteData = jest.fn(async () => true);
const mockMutateDataItem = jest.fn(async () => null);
const mockPublishToFacebook = jest.fn(async () => ({ success: true }));

jest.mock('@/lib/auth/solo-lectura', () => ({
  exigirQueNoSalgaAfuera: jest.fn(async () => undefined),
}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async (file: string, fallback: any) => {
    if (file === 'social-posts.json') return copia(mockPosts);
    if (file === 'social-connections.json') return copia(mockConnections);
    return copia(fallback);
  }),
  writeData: (...args: any[]) => mockWriteData(...args),
  createDataItem: jest.fn(),
  mutateDataItem: (...args: any[]) => mockMutateDataItem(...args),
}));

jest.mock('@/lib/social-media/meta-publisher', () => ({
  publishToFacebookPage: (...args: any[]) => mockPublishToFacebook(...args),
  publishToInstagramBusiness: jest.fn(async () => ({ success: false })),
}));

for (const m of [
  'tiktok-publisher',
  'youtube-publisher',
  'google-business-publisher',
  'pinterest-publisher',
  'threads-publisher',
  'x-publisher',
  'unified-gateway-publisher',
]) {
  jest.mock(`@/lib/social-media/${m}`, () => new Proxy({}, { get: () => jest.fn() }));
}

jest.mock('@/lib/presencia-digital/mejor-horario', () => ({
  mejorHorario: jest.fn(),
}));

jest.mock('@/lib/asistente/comercial-borrador', () => ({
  fotosPromocionalesDeFiesta: jest.fn(async () => []),
  validarFotosPromocionalesAlEnviar: jest.fn(async () => ({ allowed: true })),
}));

import { publishPostInternal } from '@/lib/presencia-digital/publicador';

describe('Orden 384 B2 y 383 B11 — posteo borrado no resucita y enlaces /public/blog/ se corrigen', () => {
  const prevLocal = process.env.AK_USE_LOCAL_JSON_ONLY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AK_USE_LOCAL_JSON_ONLY = 'false';
  });

  afterAll(() => {
    process.env.AK_USE_LOCAL_JSON_ONLY = prevLocal;
  });

  it('cuando mutarPosteo devuelve null porque el posteo fue borrado, NO llama a writeData y corrige /public/blog/ -> /blog/', async () => {
    // 1er mutarPosteo: reclamarParaPublicarAhora -> gana el reclamo
    // 2do mutarPosteo: posteo fue borrado mientras se publicaba -> null
    // 3er mutarPosteo: soltarReclamo -> null
    mockMutateDataItem
      .mockResolvedValueOnce({ ...mockPosts[0], publicandoDesde: '2026-12-01T15:00:00.000Z' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await publishPostInternal('post_borrado_1');

    expect(res.success).toBe(true);
    expect(mockPublishToFacebook).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Mirá nuestra nota en https://akproducciones.uy/blog/fiestas-salto',
      }),
    );
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(
      warnSpy.mock.calls.some((args) => args.join(' ').includes('el posteo se borró mientras se publicaba')),
    ).toBe(true);

    warnSpy.mockRestore();
  });
});
