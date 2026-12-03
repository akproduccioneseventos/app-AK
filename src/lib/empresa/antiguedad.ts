import { aniosDeAK } from '@/lib/marketing/cifras-de-ak';
import { hoyEnUruguay } from '@/lib/utils';

export const FECHA_INICIO_AK = '2018-08-08' as const;

/**
 * Años cumplidos de AK Producciones desde el 8 de agosto de 2018.
 */
export function aniosDeAk(hoy: Date | string = hoyEnUruguay()): number {
  return aniosDeAK(hoy);
}
