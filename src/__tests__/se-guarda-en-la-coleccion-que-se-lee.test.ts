/**
 * Error 18 otra vez (2/12/2026): la entrega 1510 y el asistente de WhatsApp guardaban los prospectos
 * en la colección 'crm_leads', y el CRM lee 'prospectos'. El cambio decía "guardado" y nadie lo veía.
 * Este control recorre toda la app: cada guardado de a un registro con un archivo y una colección
 * escritos a mano tiene que usar la colección que le corresponde en FILE_TO_COLLECTION.
 */
import fs from 'fs';
import path from 'path';

const raiz = path.join(__dirname, '..');

function mapa(): Record<string, string> {
  const texto = fs.readFileSync(path.join(raiz, 'lib/firebase-sync.ts'), 'utf8');
  const bloque = texto.slice(texto.indexOf('const FILE_TO_COLLECTION'));
  const fin = bloque.indexOf('};');
  const pares: Record<string, string> = {};
  for (const m of bloque.slice(0, fin).matchAll(/'([^']+\.json)':\s*'([^']+)'/g)) pares[m[1]] = m[2];
  return pares;
}

function archivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : archivos(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

export function paresEquivocados(textos: Array<[string, string]>, pares: Record<string, string>): string[] {
  const malos: string[] = [];
  const forma = /(?:mutateDataItem|createDataItem|deleteDataItem)\s*(?:<[^>]*>)?\(\s*'([^']+\.json)'\s*,\s*'([^']+)'/g;
  for (const [nombre, texto] of textos) {
    for (const m of texto.matchAll(forma)) {
      const esperada = pares[m[1]];
      if (esperada && esperada !== m[2]) malos.push(`${nombre}: ${m[1]} va a '${esperada}', no a '${m[2]}'`);
    }
  }
  return malos;
}

it('cada guardado de a un registro usa la colección que lee la app', () => {
  const textos = archivos(raiz).map((f) => [path.relative(raiz, f), fs.readFileSync(f, 'utf8')] as [string, string]);
  expect(paresEquivocados(textos, mapa())).toEqual([]);
});

it('el control frena el caso que pasó', () => {
  const caso: Array<[string, string]> = [['x.ts', "mutateDataItem('crm-leads.json', 'crm_leads', id, fn)"]];
  expect(paresEquivocados(caso, { 'crm-leads.json': 'prospectos' })).toHaveLength(1);
});
