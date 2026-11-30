/**
 * Orden 380 (entrega 1504): para que una dirección inexistente dé 404, la puerta pasó a dejar
 * entrar todo lo que no estuviera en una lista de pantallas del equipo. Esa lista se olvidó de
 * /personal, /recepcion, /mantenimiento, /signup y de /evento/[id]: quedaban sin pedir ingreso.
 * Este control recorre TODAS las carpetas de pantallas y exige que cada una sea pública a
 * propósito o del equipo. Una carpeta nueva que no esté en ninguna de las dos frena acá.
 */
import fs from 'fs';
import path from 'path';
import { PUBLIC_EXACT_PATHS, isPublicPathPrefix, esRutaPrivadaDelEquipo } from '@/lib/auth/public-paths';

const APP = path.join(process.cwd(), 'src/app');
const NO_SON_PANTALLAS = new Set(['actions', 'ai', 'fonts', 'api']);

function carpetas(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !NO_SON_PANTALLAS.has(e.name) && !e.name.startsWith('('))
    .map((e) => e.name);
}

describe('ninguna pantalla interna queda abierta sin ingreso', () => {
  const rutas = [...carpetas(APP), ...carpetas(path.join(APP, '(app)'))].map((c) => `/${c}`);
  const eventos = carpetas(path.join(APP, 'evento')).map((c) => `/evento/${c.startsWith('[') ? 'x1' : c}`);

  it.each([...rutas, ...eventos])('%s es pública a propósito o pide ingreso', (ruta) => {
    for (const p of [ruta, `${ruta}/x1`]) {
      const publica = PUBLIC_EXACT_PATHS.has(p) || isPublicPathPrefix(p);
      expect({ ruta: p, cubierta: publica || esRutaPrivadaDelEquipo(p) }).toEqual({ ruta: p, cubierta: true });
    }
  });

  it('las pantallas del personal y de recepción piden ingreso', () => {
    expect(esRutaPrivadaDelEquipo('/personal/emp1')).toBe(true);
    expect(esRutaPrivadaDelEquipo('/recepcion/f1')).toBe(true);
    expect(esRutaPrivadaDelEquipo('/evento/f1')).toBe(true);
  });

  it('una dirección inexistente no pide ingreso (da 404)', () => {
    expect(esRutaPrivadaDelEquipo('/no-existe-xyz')).toBe(false);
  });
});

describe('la seña se anota con el día elegido', () => {
  it('usa la fecha del formulario en hora de Uruguay, no la de hoy', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/app/actions/invoices.ts'), 'utf8');
    expect(src).toContain('const paymentDay = hoyEnUruguay(new Date(data.date));');
  });
});
