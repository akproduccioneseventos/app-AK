import type { MetadataRoute } from 'next';
import {
  PAGINAS_PARA_GOOGLE,
  SITE_URL,
  prioridadDePagina,
} from '@/lib/seo/paginas-publicas';
import { getBlogPosts } from '@/app/actions/blog';
import { blogPosts as staticBlogPosts } from '@/data/blog-posts';
import { hoyEnUruguay } from '@/lib/utils';

export const dynamic = 'force-dynamic';

function esNotaPublicableEnSitemap(
  nota: { status?: string; publishedAt?: string },
  hoy: string,
): boolean {
  const estado = String(nota.status || 'published').trim().toLowerCase();
  if (estado === 'draft' || estado === 'borrador' || estado === 'archived' || estado === 'archivado') {
    return false;
  }
  const fecha = String(nota.publishedAt || '').slice(0, 10);
  if (estado === 'scheduled' && (!fecha || fecha > hoy)) {
    return false;
  }
  return !fecha || fecha <= hoy;
}

/**
 * El listado de páginas que se le entrega a Google con fechas reales y estables.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hoy = hoyEnUruguay();

  // Mapa de fechas reales por página según Orden 379 B3
  const FECHA_POR_PAGINA: Record<string, string> = {
    '/': '2026-11-30T00:00:00.000Z',
    '/bodas': '2026-11-30T00:00:00.000Z',
    '/catalogo': '2026-11-30T00:00:00.000Z',
    '/enlaces': '2026-11-30T00:00:00.000Z',
    '/fotocabina-salto': '2026-11-30T00:00:00.000Z',
    '/plataforma-360-salto': '2026-11-30T00:00:00.000Z',
    '/dj-e-iluminacion-salto': '2026-11-30T00:00:00.000Z',
    '/barra-de-tragos-salto': '2026-11-30T00:00:00.000Z',
    '/catering-salto': '2026-11-30T00:00:00.000Z',
    '/decoracion-salto': '2026-11-30T00:00:00.000Z',
    '/salon-de-fiestas-salto': '2026-11-30T00:00:00.000Z',

    '/quinceaneras': '2026-11-27T00:00:00.000Z',
    '/cumpleanos': '2026-11-27T00:00:00.000Z',
    '/club-uruguay': '2026-11-27T00:00:00.000Z',
    '/fiestas': '2026-11-27T00:00:00.000Z',

    '/fiestas-empresariales': '2026-11-25T00:00:00.000Z',
    '/fiestas-infantiles': '2026-11-25T00:00:00.000Z',

    '/privacidad': '2026-10-15T00:00:00.000Z',
    '/experiencia-ak': '2026-10-15T00:00:00.000Z',
    '/simulador-de-presupuesto': '2026-10-15T00:00:00.000Z',
  };

  const FECHA_SITIO_ESTABLE = new Date('2026-08-26T00:00:00.000Z');

  // Mapa de fechas reales para notas del blog
  const fechasBlog = new Map<string, Date>();
  for (const post of staticBlogPosts) {
    const fechaRaw = (post as any).updatedAt || post.publishedAt || (post as any).createdAt;
    if (post.slug && fechaRaw && esNotaPublicableEnSitemap(post, hoy)) {
      const fecha = new Date(fechaRaw);
      if (!Number.isNaN(fecha.getTime())) {
        fechasBlog.set(post.slug, fecha);
      }
    }
  }

  const notasDeLaBase = await getBlogPosts().catch(() => []);
  const slugsNoPublicables = new Set<string>();
  const notasPublicadas = [];
  for (const nota of notasDeLaBase) {
    if (!nota?.slug) continue;
    if (!esNotaPublicableEnSitemap(nota, hoy)) {
      slugsNoPublicables.add(nota.slug);
      continue;
    }
    notasPublicadas.push(nota);
    const fechaRaw = (nota as any).updatedAt || nota.publishedAt || (nota as any).createdAt;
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
    return !slugsNoPublicables.has(slug);
  });

  const rutasDeNotas = notasPublicadas.map((nota) => `/blog/${nota.slug}`);
  let rutas = Array.from(new Set<string>([...paginasBase, ...rutasDeNotas]));

  // Deduplicación de slugs casi idénticos de tendencias (Orden 379 B3 b)
  // Dejando una sola URL canónica (la más reciente o la limpia si hay variantes)
  const tendenciasMap = new Map<string, string>(); // base -> slug completo
  const rutasFiltradas: string[] = [];

  for (const ruta of rutas) {
    if (ruta.includes('tendencias-mundiales')) {
      // Normalizar quitando sufijos de fecha o variantes para agrupar
      // e.g. tendencias-mundiales-bodas-quince-adaptadas-...
      const partes = ruta.split('-');
      // Tomar una clave base representativa
      const baseKey = partes.slice(0, 4).join('-');
      if (!tendenciasMap.has(baseKey)) {
        tendenciasMap.set(baseKey, ruta);
        rutasFiltradas.push(ruta);
      } else {
        // Conservar la más reciente o con fecha más alta si aplica
        const existente = tendenciasMap.get(baseKey)!;
        if (ruta.length > existente.length) {
          // reemplazar con la más específica o reciente
          const index = rutasFiltradas.indexOf(existente);
          if (index !== -1) rutasFiltradas[index] = ruta;
          tendenciasMap.set(baseKey, ruta);
        }
      }
    } else {
      rutasFiltradas.push(ruta);
    }
  }
  rutas = rutasFiltradas;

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
