import { hoyEnUruguay } from '@/lib/utils';

export interface NotaPublicableBasica {
  slug: string;
  status?: string;
  publishedAt?: string;
  createdAt?: string;
}

/**
 * Determina si una nota del blog está habilitada para figurar en el sitemap
 * y mostrarse al público según su estado y fecha de publicación.
 */
export function esNotaPublicableEnSitemap(
  nota: { status?: string; publishedAt?: string },
  hoy: string,
): boolean {
  const estado = String(nota.status || 'published').trim().toLowerCase();
  if (
    estado === 'draft' ||
    estado === 'borrador' ||
    estado === 'archived' ||
    estado === 'archivado'
  ) {
    return false;
  }
  const fecha = String(nota.publishedAt || '').slice(0, 10);
  if (estado === 'scheduled' && (!fecha || fecha > hoy)) {
    return false;
  }
  return !fecha || fecha <= hoy;
}

/**
 * Devuelve la clave de tema tomando las primeras 4 palabras del slug normalizado.
 */
export function claveDeTema(slug: string): string {
  const normalizado = String(slug || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/^blog\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  if (!normalizado) return '';
  return normalizado.split('-').filter(Boolean).slice(0, 4).join('-');
}

function fechaOrdenMs(nota: { publishedAt?: string; createdAt?: string }): number {
  const raw = nota.publishedAt || nota.createdAt;
  if (!raw) return Number.POSITIVE_INFINITY;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

function createdOrdenMs(nota: { createdAt?: string }): number {
  if (!nota.createdAt) return Number.POSITIVE_INFINITY;
  const ms = new Date(nota.createdAt).getTime();
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

function compararNotasPorAntiguedad(a: NotaPublicableBasica, b: NotaPublicableBasica): number {
  const fa = fechaOrdenMs(a);
  const fb = fechaOrdenMs(b);
  if (fa !== fb) return fa < fb ? -1 : 1;
  const ca = createdOrdenMs(a);
  const cb = createdOrdenMs(b);
  if (ca !== cb) return ca < cb ? -1 : 1;
  return a.slug.localeCompare(b.slug);
}

/**
 * Entre las notas publicables que comparten el mismo tema (`claveDeTema`),
 * devuelve la nota principal (la más vieja según `publishedAt || createdAt`).
 */
export function notaPrincipalDelTema<T extends NotaPublicableBasica>(
  notas: T[],
  slug: string,
  hoy: string = hoyEnUruguay(),
): T | null {
  const clave = claveDeTema(slug);
  if (!clave || !Array.isArray(notas)) return null;

  const candidatas = notas.filter(
    (nota) =>
      Boolean(nota?.slug) &&
      esNotaPublicableEnSitemap(nota, hoy) &&
      claveDeTema(nota.slug) === clave,
  );
  if (candidatas.length === 0) return null;

  return [...candidatas].sort(compararNotasPorAntiguedad)[0];
}
