/**
 * Qué páginas puede mostrar Google y cuáles no.
 *
 * La aplicación tiene tres mundos mezclados en el mismo dominio:
 *
 * 1. Las páginas de venta (portada, bodas, quince, cumpleaños, catálogo, blog,
 *    simulador). Estas SÍ tienen que aparecer en Google: son las que traen
 *    clientes.
 * 2. Las pantallas internas del equipo (contabilidad, fiestas, empresa, ajustes).
 *    Nunca.
 * 3. Las pantallas con datos de una persona concreta: el portal del cliente, las
 *    invitaciones con la lista de invitados, la opinión post evento, los accesos
 *    del personal. Estas son las más delicadas: si Google las indexa, la fiesta de
 *    un cliente aparece en una búsqueda.
 */

import { blogPosts } from '@/data/blog-posts';

export const SITE_URL = 'https://akproducciones.uy';

/** Páginas de venta canónicas que Google debe mostrar. */
export const PAGINAS_PARA_GOOGLE = [
  '/enlaces',
  '/',
  '/bodas',
  '/quinceaneras',
  '/cumpleanos',
  '/fiestas',
  '/fiestas-empresariales',
  '/fiestas-infantiles',
  '/club-uruguay',
  '/catalogo',
  '/experiencia-ak',
  '/simulador-de-presupuesto',
  '/privacidad',
  '/blog',
  ...blogPosts.map((post) => `/blog/${post.slug}` as const),
  // Nuevas 7 páginas de Salto agregadas (Orden 379/380)
  '/fotocabina-salto',
  '/plataforma-360-salto',
  '/dj-e-iluminacion-salto',
  '/barra-de-tragos-salto',
  '/catering-salto',
  '/decoracion-salto',
  '/salon-de-fiestas-salto',
] as const;

/**
 * Archivos que Google tiene que poder leer, pero que **no son paginas**.
 *
 * Van aparte de `PAGINAS_PARA_GOOGLE` porque esa lista alimenta dos cosas: el permiso
 * para robots **y el mapa del sitio**. Si el mapa se ofreciera a si mismo, o al archivo
 * de verificacion, le estariamos ofreciendo a Google paginas que no existen.
 *
 * **Por que hizo falta:** el permiso esta cerrado por defecto (`disallow: '/'`) y se abre
 * uno por uno. El mapa no estaba, asi que **Google tenia prohibido leerlo**: el dueno lo
 * intento dar de alta en Search Console y le dio error. El archivo de verificacion es lo
 * mismo: si Google no lo puede leer, no puede confirmar que el sitio es suyo.
 */
export const ARCHIVOS_QUE_GOOGLE_LEE = [
  '/sitemap.xml',
  '/robots.txt',
  '/google610ed09144764a8c.html',
  '/llms.txt',
] as const;

/**
 * Cada cuánto conviene que Google vuelva a mirar, y qué peso tiene cada página.
 * La portada y las páginas de tipo de evento son las que venden.
 */
const PRIORIDAD: Record<string, number> = {
  '/': 1,
  '/bodas': 0.9,
  '/quinceaneras': 0.9,
  '/cumpleanos': 0.9,
  '/fiestas': 0.9,
  '/fiestas-empresariales': 0.9,
  '/fiestas-infantiles': 0.9,
  '/catalogo': 0.8,
  '/club-uruguay': 0.8,
  '/simulador-de-presupuesto': 0.8,
  '/experiencia-ak': 0.7,
  // 7 páginas de Salto con prioridad 0.85
  '/fotocabina-salto': 0.85,
  '/plataforma-360-salto': 0.85,
  '/dj-e-iluminacion-salto': 0.85,
  '/barra-de-tragos-salto': 0.85,
  '/catering-salto': 0.85,
  '/decoracion-salto': 0.85,
  '/salon-de-fiestas-salto': 0.85,
  '/blog': 0.7,
  // Tiene que existir y que Google la vea, pero no compite con las que venden.
  '/privacidad': 0.3,
};

export function prioridadDePagina(ruta: string): number {
  if (ruta.startsWith('/blog/')) return 0.6;
  return PRIORIDAD[ruta] ?? 0.5;
}
