import type { MetadataRoute } from 'next';
import {
  PAGINAS_PARA_GOOGLE,
  SITE_URL,
  prioridadDePagina,
} from '@/lib/seo/paginas-publicas';
import { getBlogPosts } from '@/app/actions/blog';
import { blogPosts as staticBlogPosts } from '@/data/blog-posts';
import { hoyEnUruguay } from '@/lib/utils';
import { esNotaPublicableEnSitemap, notaPrincipalDelTema } from '@/lib/blog/nota-principal';
import type { BlogPost } from '@/types/blog';

export const dynamic = 'force-dynamic';

/**
 * El listado de páginas que se le entrega a Google con fechas reales y estables.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hoy = hoyEnUruguay();

  // Mapa de fechas reales por página según Orden 379 B3 y Orden 383
  const FECHA_POR_PAGINA: Record<string, string> = {
    '/': '2026-12-02T00:00:00.000Z',
    '/bodas': '2026-12-02T00:00:00.000Z',
    '/catalogo': '2026-12-02T00:00:00.000Z',
    '/enlaces': '2026-12-02T00:00:00.000Z',
    '/fotocabina-salto': '2026-12-02T00:00:00.000Z',
    '/plataforma-360-salto': '2026-12-02T00:00:00.000Z',
    '/dj-e-iluminacion-salto': '2026-12-02T00:00:00.000Z',
    '/barra-de-tragos-salto': '2026-12-02T00:00:00.000Z',
    '/catering-salto': '2026-12-02T00:00:00.000Z',
    '/decoracion-salto': '2026-12-02T00:00:00.000Z',
    '/salon-de-fiestas-salto': '2026-12-02T00:00:00.000Z',

    '/quinceaneras': '2026-12-02T00:00:00.000Z',
    '/cumpleanos': '2026-12-02T00:00:00.000Z',
    '/club-uruguay': '2026-12-02T00:00:00.000Z',
    '/fiestas': '2026-12-02T00:00:00.000Z',

    '/fiestas-empresariales': '2026-12-02T00:00:00.000Z',
    '/fiestas-infantiles': '2026-12-02T00:00:00.000Z',

    '/privacidad': '2026-12-02T00:00:00.000Z',
    '/experiencia-ak': '2026-12-02T00:00:00.000Z',
    '/simulador-de-presupuesto': '2026-12-02T00:00:00.000Z',
  };

  const FECHA_SITIO_ESTABLE = new Date('2026-08-26T00:00:00.000Z');

  // Mapa de fechas reales para notas del blog y unificación de notas publicables
  const fechasBlog = new Map<string, Date>();
  const notasPorSlug = new Map<string, BlogPost>();

  for (const post of staticBlogPosts) {
    if (!post?.slug || !esNotaPublicableEnSitemap(post, hoy)) continue;
    notasPorSlug.set(post.slug, post);
    const fechaRaw = (post as { updatedAt?: string }).updatedAt || post.publishedAt || (post as { createdAt?: string }).createdAt;
    if (fechaRaw) {
      const fecha = new Date(fechaRaw);
      if (!Number.isNaN(fecha.getTime())) {
        fechasBlog.set(post.slug, fecha);
      }
    }
  }

  const notasDeLaBase = await getBlogPosts().catch(() => []);
  const slugsNoPublicables = new Set<string>();
  for (const nota of notasDeLaBase) {
    if (!nota?.slug) continue;
    if (!esNotaPublicableEnSitemap(nota, hoy)) {
      slugsNoPublicables.add(nota.slug);
      notasPorSlug.delete(nota.slug);
      continue;
    }
    notasPorSlug.set(nota.slug, nota);
    const fechaRaw = (nota as { updatedAt?: string }).updatedAt || nota.publishedAt || (nota as { createdAt?: string }).createdAt;
    if (fechaRaw) {
      const fecha = new Date(fechaRaw);
      if (!Number.isNaN(fecha.getTime())) {
        fechasBlog.set(nota.slug, fecha);
      }
    }
  }

  const paginasBase = PAGINAS_PARA_GOOGLE.filter((ruta) => {
    if (!ruta.startsWith('/blog/')) return true;
    const slug = ruta.replace('/blog/', '');
    return !slugsNoPublicables.has(slug) && notasPorSlug.has(slug);
  }).filter((ruta) => !ruta.startsWith('/blog/'));

  const notasPublicables = Array.from(notasPorSlug.values());
  const rutasDeNotasPrincipales = new Set<string>();
  for (const nota of notasPublicables) {
    const principal = notaPrincipalDelTema(notasPublicables, nota.slug, hoy);
    if (principal) {
      rutasDeNotasPrincipales.add(`/blog/${principal.slug}`);
    }
  }

  const rutas = Array.from(new Set<string>([...paginasBase, ...rutasDeNotasPrincipales]));

  let fechaMasRecienteBlog: Date | null = null;
  for (const ruta of rutas) {
    if (!ruta.startsWith('/blog/')) continue;
    const slug = ruta.replace('/blog/', '');
    const fechaNota = fechasBlog.get(slug);
    if (fechaNota && (!fechaMasRecienteBlog || fechaNota.getTime() > fechaMasRecienteBlog.getTime())) {
      fechaMasRecienteBlog = fechaNota;
    }
  }

  return rutas.map((ruta) => {
    let lastModified = FECHA_SITIO_ESTABLE;
    if (ruta === '/blog' && fechaMasRecienteBlog) {
      lastModified = fechaMasRecienteBlog;
    } else if (ruta.startsWith('/blog/')) {
      const slug = ruta.replace('/blog/', '');
      const fechaNota = fechasBlog.get(slug);
      if (fechaNota) lastModified = fechaNota;
    } else if (FECHA_POR_PAGINA[ruta]) {
      const f = new Date(FECHA_POR_PAGINA[ruta]);
      if (!Number.isNaN(f.getTime())) {
        lastModified = f;
      }
    }

    return {
      url: new URL(ruta, SITE_URL).toString(),
      lastModified,
      changeFrequency: (ruta === '/' ? 'daily' : ruta.startsWith('/blog') ? 'monthly' : 'weekly') as 'daily' | 'weekly' | 'monthly',
      priority: prioridadDePagina(ruta),
    };
  });
}
