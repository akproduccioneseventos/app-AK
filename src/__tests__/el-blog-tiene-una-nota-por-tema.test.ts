import type { BlogPost } from '@/types/blog';

const mockReadData = jest.fn();
const mockWriteData = jest.fn();
const mockMutateGenericJsonArray = jest.fn();
const mockRequirePermisoAlguno = jest.fn(async () => ({ ok: true }));
const mockPermanentRedirect = jest.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockNotFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('next/navigation', () => ({
  permanentRedirect: (url: string) => mockPermanentRedirect(url),
  notFound: () => mockNotFound(),
}));
jest.mock('@/lib/data-service', () => ({
  readData: (...args: unknown[]) => mockReadData(...args),
  writeData: (...args: unknown[]) => mockWriteData(...args),
}));
jest.mock('@/lib/generic-json-store', () => ({
  mutateGenericJsonArray: (...args: unknown[]) => mockMutateGenericJsonArray(...args),
}));
jest.mock('@/lib/auth/require-session', () => ({
  requirePermisoAlguno: (...args: unknown[]) => mockRequirePermisoAlguno(...args),
}));
jest.mock('@/lib/utils', () => {
  const actual = jest.requireActual('@/lib/utils');
  return {
    ...actual,
    hoyEnUruguay: jest.fn(() => '2026-12-02'),
  };
});
jest.mock('@/data/blog-posts', () => ({
  blogPosts: [],
  getPostImage: jest.fn(() => '/media/catalogo-servicios/salon-discoteca-ak-01.jpeg'),
}));
jest.mock('@/ai/genkit', () => ({
  geminiProModel: 'googleai/test-model',
  getEffectiveGeminiModelForAgent: jest.fn(async () => 'googleai/test-model'),
}));
jest.mock('@/ai/cerebro', () => ({
  pedirTexto: jest.fn(),
}));
jest.mock('@/lib/firebase/storage', () => ({
  uploadToStorage: jest.fn(),
}));
jest.mock('@/lib/automatico/tareas-automaticas', () => ({
  marcarFallo: jest.fn(async () => undefined),
}));

import { claveDeTema, notaPrincipalDelTema } from '@/lib/blog/nota-principal';
import sitemap from '@/app/sitemap';
import BlogPostPage from '@/app/blog/[slug]/page';
import { saveBlogPost } from '@/app/actions/blog';
import { generarNotaDeConsejo } from '@/lib/blog-ai-generator';
import { pedirTexto } from '@/ai/cerebro';

function crearNota(overrides: Partial<BlogPost> & { slug: string }): BlogPost {
  return {
    title: overrides.title || `Título ${overrides.slug}`,
    excerpt: 'Resumen breve para probar redirecciones y sitemap.',
    category: 'Tendencias' as BlogPost['category'],
    readTime: '4 min',
    publishedAt: '2026-11-23',
    accent: 'from-red-700 to-slate-950',
    icon: 'Sparkles',
    takeaway: 'Idea clave de prueba.',
    sections: [{ heading: 'Sección', body: ['Contenido de prueba.'] }],
    status: 'published',
    ...overrides,
  };
}

describe('Orden 383 Bloques 1 y 2 — El blog tiene una nota por tema y conserva redirecciones', () => {
  const notaVieja = crearNota({
    slug: 'tendencias-mundiales-bodas-quince-salto-uruguay',
    publishedAt: '2026-11-23',
  });
  const notaMedia = crearNota({
    slug: 'tendencias-mundiales-bodas-quince-adaptadas-salto-2026',
    publishedAt: '2026-11-25',
  });
  const notaNueva = crearNota({
    slug: 'tendencias-mundiales-bodas-quince-edicion-noviembre-salto',
    publishedAt: '2026-11-27',
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockReadData.mockImplementation(async (file: string, fallback: unknown) => {
      if (file === 'blog-posts.json') {
        return [notaNueva, notaMedia, notaVieja];
      }
      return fallback;
    });
  });

  it('claveDeTema toma las primeras 4 palabras normalizadas y notaPrincipalDelTema elige la más vieja', () => {
    expect(claveDeTema(notaVieja.slug)).toBe('tendencias-mundiales-bodas-quince');
    expect(claveDeTema(notaMedia.slug)).toBe('tendencias-mundiales-bodas-quince');
    expect(claveDeTema(notaNueva.slug)).toBe('tendencias-mundiales-bodas-quince');

    const principal = notaPrincipalDelTema(
      [notaNueva, notaMedia, notaVieja],
      notaNueva.slug,
      '2026-12-02',
    );
    expect(principal?.slug).toBe(notaVieja.slug);
  });

  it('con tres notas del mismo tema, el sitemap lista sólo la más vieja', async () => {
    const entries = await sitemap();
    const urlsBlog = entries
      .map((e) => e.url)
      .filter((u) => u.includes('/blog/tendencias-mundiales-bodas-quince'));

    expect(urlsBlog).toEqual([
      `https://akproducciones.uy/blog/${notaVieja.slug}`,
    ]);
  });

  it('las notas secundarias del mismo tema redirigen permanentemente a la más vieja', async () => {
    await expect(
      BlogPostPage({ params: Promise.resolve({ slug: notaMedia.slug }) }),
    ).rejects.toThrow(`NEXT_REDIRECT:/blog/${notaVieja.slug}`);
    expect(mockPermanentRedirect).toHaveBeenCalledWith(`/blog/${notaVieja.slug}`);

    mockPermanentRedirect.mockClear();

    await expect(
      BlogPostPage({ params: Promise.resolve({ slug: notaNueva.slug }) }),
    ).rejects.toThrow(`NEXT_REDIRECT:/blog/${notaVieja.slug}`);
    expect(mockPermanentRedirect).toHaveBeenCalledWith(`/blog/${notaVieja.slug}`);
  });

  it('saveBlogPost guarda el slug anterior en slugsAnteriores y la página vieja redirige a la actual', async () => {
    let almacen = [
      crearNota({
        slug: 'guia-original-bodas-salto',
        publishedAt: '2026-11-10',
      }),
    ];

    mockMutateGenericJsonArray.mockImplementation(
      async (_file: string, fn: (posts: BlogPost[]) => BlogPost[] | null) => {
        const next = fn(almacen);
        if (next) almacen = next;
      },
    );

    const res = await saveBlogPost(
      {
        ...almacen[0],
        slug: 'guia-actualizada-bodas-salto',
      },
      'guia-original-bodas-salto',
    );

    expect(res.success).toBe(true);
    expect(almacen[0].slug).toBe('guia-actualizada-bodas-salto');
    expect(almacen[0].slugsAnteriores).toEqual(['guia-original-bodas-salto']);

    mockReadData.mockImplementation(async (file: string, fallback: unknown) => {
      if (file === 'blog-posts.json') return almacen;
      return fallback;
    });

    await expect(
      BlogPostPage({ params: Promise.resolve({ slug: 'guia-original-bodas-salto' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/blog/guia-actualizada-bodas-salto');
    expect(mockPermanentRedirect).toHaveBeenCalledWith('/blog/guia-actualizada-bodas-salto');
  });

  it('devuelve notFound si el slug no existe ni en actuales ni en slugsAnteriores', async () => {
    await expect(
      BlogPostPage({ params: Promise.resolve({ slug: 'slug-totalmente-inexistente' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it('el generador de blog no crea una nota nueva si ya existe una publicable del mismo tema', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    (pedirTexto as jest.Mock)
      .mockResolvedValueOnce({ ok: true, texto: 'Investigación de prueba' })
      .mockResolvedValueOnce({
        ok: true,
        output: {
          slug: 'tendencias-mundiales-bodas-quince-otra-variante',
          title: 'Tendencias mundiales en bodas y quince',
          excerpt: 'Resumen de prueba.',
          category: 'Bodas',
          readTime: '4 min',
          accent: 'from-red-700 to-slate-950',
          icon: 'Sparkles',
          takeaway: 'Idea clave.',
          ctaLabel: 'Simular',
          ctaMessage: 'Mensaje corto.',
          sections: [{ heading: 'Uno', body: ['Texto sin promesas.'] }],
          checklist: ['Paso 1'],
          imagePrompt: 'Salón de fiestas en Salto',
          imageAlt: 'Salón preparado para evento',
        },
      });

    const res = await generarNotaDeConsejo({ fecha: new Date('2026-12-02T12:00:00Z') });

    expect(mockWriteData).not.toHaveBeenCalled();
    expect(res).toMatchObject({
      skipped: true,
      reason: 'ya existe una nota de ese tema',
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('ya existe una nota de ese tema'),
      expect.anything(),
    );
    warnSpy.mockRestore();
  });
});
