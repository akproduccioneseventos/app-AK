/** Sufijo exacto agregado por `template: '%s | AK Producciones'` en `src/app/layout.tsx`. */
export const SUFIJO_TITULO_LAYOUT = ' | AK Producciones';

const CONECTORES_SUELTOS = new Set([
  'de',
  'y',
  'o',
  'con',
  'para',
  'versus',
  'en',
  'a',
]);

const PUNTUACION_FINAL_TITULO = /[:\-—,|;]+$/;
const PUNTUACION_FINAL_DESC = /[,:;\-—]+$/;

function limpiarColaConectores(texto: string, puntuacion: RegExp): string {
  let actual = texto.trim();
  let anterior = '';
  while (actual !== anterior) {
    anterior = actual;
    actual = actual.replace(puntuacion, '').trim();
    const partes = actual.split(/\s+/);
    const ultima = partes[partes.length - 1]?.toLowerCase() ?? '';
    if (partes.length > 1 && CONECTORES_SUELTOS.has(ultima)) {
      partes.pop();
      actual = partes.join(' ').trim();
    }
  }
  return actual;
}

/**
 * Recorta un título SEO en el último espacio sin puntos suspensivos ni conectores sueltos,
 * reservando lugar para el sufijo de `src/app/layout.tsx` (` | AK Producciones`) salvo `sinSufijo`.
 */
export function recortarTituloSeo(
  titulo: string,
  max = 60,
  opciones?: { sinSufijo?: boolean },
): string {
  const limpioBase = String(titulo || '')
    .replace(/(?:\.\.\.|…)+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpioBase) return '';

  const sinSufijo = opciones?.sinSufijo === true;
  const sinMarca = sinSufijo
    ? limpioBase
    : limpioBase.replace(/\s*(?:\||—|-)\s*AK Producciones(?:\s+Eventos)?$/i, '').trim();

  const limite = sinSufijo
    ? Math.max(1, max)
    : Math.max(1, max - SUFIJO_TITULO_LAYOUT.length);

  if (sinMarca.length <= limite) {
    return sinMarca;
  }

  const recorte = sinMarca.slice(0, limite + 1);
  const ultimoEspacio = recorte.lastIndexOf(' ');
  let baseCortada =
    ultimoEspacio > 0 ? sinMarca.slice(0, ultimoEspacio) : sinMarca.slice(0, limite);

  // Si había un separador ` | ` y la segunda parte quedó cortada a medias, quitar el fragmento incompleto.
  const idxPipe = baseCortada.lastIndexOf(' | ');
  if (idxPipe > 0 && idxPipe < sinMarca.lastIndexOf(' | ') + 1) {
    baseCortada = baseCortada.slice(0, idxPipe);
  }

  const limpio = limpiarColaConectores(baseCortada, PUNTUACION_FINAL_TITULO);
  return limpio || baseCortada.trim();
}

/**
 * Recorta una meta descripción SEO en el final de una oración o palabra sin superar `max` (155).
 */
export function recortarDescripcionSeo(texto: string, max = 155): string {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  if (limpio.length <= max) return limpio;

  const ventana = limpio.slice(0, max);
  const minimoOracion = Math.floor(max * 0.55);

  // Buscar el último fin de oración (., !, ?) seguido de espacio o fin de ventana.
  let finOracion = -1;
  const regexFin = /[.!?](?=\s|$)/g;
  let match: RegExpExecArray | null;
  while ((match = regexFin.exec(ventana)) !== null) {
    finOracion = match.index + 1;
  }
  if (finOracion >= minimoOracion) {
    return limpio.slice(0, finOracion).trim();
  }

  const ventanaEspacio = limpio.slice(0, max + 1);
  const ultimoEspacio = ventanaEspacio.lastIndexOf(' ');
  const baseCortada =
    ultimoEspacio > 0 ? limpio.slice(0, ultimoEspacio).trim() : ventana.trim();

  const sinConectores = limpiarColaConectores(baseCortada, PUNTUACION_FINAL_DESC);
  return sinConectores || baseCortada;
}
