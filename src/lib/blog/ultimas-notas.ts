export const BLOG_EXTERNO_BLOGGER = 'https://akproduccionessalto.blogspot.com/';
export const BLOG_EXTERNO_WORDPRESS = 'https://akproduccionessalto.wordpress.com/';

export interface NotaExternaBlog {
  id: string;
  titulo: string;
  url: string;
  imagen: string | null;
  fecha: string;
  fuente: 'Blogger' | 'WordPress';
}

export const BLOGGER_FEED_URL = BLOG_EXTERNO_BLOGGER;
export const WORDPRESS_FEED_URL = BLOG_EXTERNO_WORDPRESS;

export function parseBloggerAtomFeed(_xml: string): NotaExternaBlog[] {
  return [];
}

export function parseWordPressRssFeed(_xml: string): NotaExternaBlog[] {
  return [];
}

export async function getUltimasNotasExternas(
  _limite = 3,
  _fetchImpl?: typeof fetch,
): Promise<NotaExternaBlog[]> {
  return [];
}
