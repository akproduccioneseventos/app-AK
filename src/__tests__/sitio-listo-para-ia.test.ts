/** @jest-environment node */
import fs from 'node:fs';
import path from 'node:path';
import { ARCHIVOS_QUE_GOOGLE_LEE, PAGINAS_PARA_GOOGLE } from '@/lib/seo/paginas-publicas';
import { GET } from '@/app/llms.txt/route';

describe('sitio listo para asistentes de IA (llms.txt)', () => {
  const llmsPath = path.join(process.cwd(), 'public', 'llms.txt');

  async function leerLlms(): Promise<string> {
    return await (await GET()).text();
  }

  it('la ruta /llms.txt responde contenido válido y no queda archivo estático viejo en public/', async () => {
    expect(fs.existsSync(llmsPath)).toBe(false);
    const content = await leerLlms();
    expect(content.trim().length).toBeGreaterThan(100);
    expect(content).toContain('Desde agosto de 2018');
    expect(content).not.toContain('2019');
  });

  it('describe el negocio, la ciudad y la modalidad sin inventar local a la calle', async () => {
    const content = await leerLlms();
    expect(content).toContain('AK Producciones Eventos');
    expect(content).toContain('Salto, Uruguay');
    expect(content).toContain('Uruguay 754');
    expect(content).toMatch(/no cuenta con local de atención al público a la calle/i);
  });

  it('no declara precios de lista fijos ni paquetes en dólares', async () => {
    const content = await leerLlms();
    expect(content).not.toMatch(/USD|\$1000|1000 USD|1\.000/);
    expect(content).toMatch(/no utiliza precios de lista fijos/i);
    expect(content).toMatch(/pesos uruguayos/i);
  });

  it('todos los enlaces públicos mencionados en llms.txt corresponden a rutas reales', async () => {
    const content = await leerLlms();
    const urlMatches = content.match(/https:\/\/akproducciones\.uy(\/[a-zA-Z0-9\-_/]*)/g) || [];
    expect(urlMatches.length).toBeGreaterThan(5);

    for (const fullUrl of urlMatches) {
      const pathname = fullUrl.replace('https://akproducciones.uy', '') || '/';
      const estaEnPaginas = (PAGINAS_PARA_GOOGLE as readonly string[]).includes(pathname);
      expect(estaEnPaginas).toBe(true);
    }
  });

  it('llms.txt está incluido en ARCHIVOS_QUE_GOOGLE_LEE', () => {
    expect((ARCHIVOS_QUE_GOOGLE_LEE as readonly string[]).includes('/llms.txt')).toBe(true);
  });
});
