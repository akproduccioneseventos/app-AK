import {
  SUFIJO_TITULO_LAYOUT,
  recortarDescripcionSeo,
  recortarTituloSeo,
} from '@/lib/seo/recortar';
import { createEventLandingMetadata } from '@/lib/seo/event-landing';
import { metadata as bodasMetadata } from '@/app/bodas/page';
import { metadata as quinceMetadata } from '@/app/quinceaneras/page';
import { metadata as cumpleMetadata } from '@/app/cumpleanos/page';
import { metadata as fiestasMetadata } from '@/app/fiestas/page';
import { metadata as empresarialesMetadata } from '@/app/fiestas-empresariales/page';
import { metadata as infantilesMetadata } from '@/app/fiestas-infantiles/page';
import { metadata as clubMetadata } from '@/app/club-uruguay/page';
import { metadata as catalogoLayoutMetadata } from '@/app/catalogo/layout';
import { metadata as catalogoPageMetadata } from '@/app/catalogo/page';
import { metadata as experienciaMetadata } from '@/app/experiencia-ak/page';
import { metadata as simuladorMetadata } from '@/app/simulador-de-presupuesto/layout';
import { metadata as privacidadMetadata } from '@/app/privacidad/page';
import { metadata as blogMetadata } from '@/app/blog/page';
import { metadata as enlacesMetadata } from '@/app/enlaces/page';
import { metadata as fotocabinaMetadata } from '@/app/fotocabina-salto/page';
import { metadata as plataforma360Metadata } from '@/app/plataforma-360-salto/page';
import { metadata as djMetadata } from '@/app/dj-e-iluminacion-salto/page';
import { metadata as barraMetadata } from '@/app/barra-de-tragos-salto/page';
import { metadata as cateringMetadata } from '@/app/catering-salto/page';
import { metadata as decoracionMetadata } from '@/app/decoracion-salto/page';
import { metadata as salonMetadata } from '@/app/salon-de-fiestas-salto/page';
import { generateMetadata as generateCatalogoTipoMetadata } from '@/app/catalogo/[tipo]/layout';
import { generateMetadata as generateLandingMetadata } from '@/app/landing/[slug]/page';

function tituloFinalDePestana(title: unknown): string {
  if (typeof title === 'string') {
    return `${title}${SUFIJO_TITULO_LAYOUT}`;
  }
  if (title && typeof title === 'object' && 'absolute' in title) {
    return String((title as { absolute: string }).absolute);
  }
  return '';
}

describe('Orden 383 Bloque 3 y P260 — Títulos sin "…" y descripciones <= 155', () => {
  it('recorta el título real "Menú formal versus islas de finger food: …" sin puntos suspensivos ni conector suelto', () => {
    const tituloReal =
      'Menú formal versus islas de finger food: ventajas del catering moderno';
    const recortado = recortarTituloSeo(tituloReal);

    expect(recortado).not.toContain('…');
    expect(recortado).not.toContain('...');
    expect(recortado).not.toMatch(/[:\-—,]$/);
    expect(recortado).not.toMatch(/\b(de|y|o|con|para|versus|en|a)$/i);
    expect(`${recortado}${SUFIJO_TITULO_LAYOUT}`.length).toBeLessThanOrEqual(60);
    expect(recortado).toBe('Menú formal versus islas de finger food');
  });

  it('quita conectores sueltos al final cuando el corte cae justo después de uno', () => {
    const casos = [
      'Guía práctica de salones y música para tu fiesta de',
      'Organización integral de eventos con catering y',
      'Menú formal versus islas de finger food en Salto:',
    ];

    for (const c of casos) {
      const res = recortarTituloSeo(c);
      expect(res).not.toContain('…');
      expect(res).not.toMatch(/\b(de|y|o|con|para|versus|en|a)$/i);
      expect(res).not.toMatch(/[:\-—,]$/);
      expect(`${res}${SUFIJO_TITULO_LAYOUT}`.length).toBeLessThanOrEqual(60);
    }
  });

  it('recortarDescripcionSeo nunca supera 155 caracteres ni corta palabras a la mitad', () => {
    const larga =
      'Wedding planner y organizador de bodas en Salto, Uruguay. Organizamos tu casamiento de principio a fin: salón, ambientación, música, iluminación y coordinación del día. Presupuesto sin compromiso.';
    const res = recortarDescripcionSeo(larga);

    expect(res.length).toBeLessThanOrEqual(155);
    expect(res).not.toContain('…');
    // Debe coincidir con un prefijo terminado en límite de palabra u oración
    expect(larga.startsWith(res)).toBe(true);
    const caracterSiguiente = larga.slice(res.length, res.length + 1);
    expect(['', ' ', ',', '.', ':', ';', '!', '?']).toContain(caracterSiguiente);
  });

  it('ninguna página pública estática supera 60 caracteres con sufijo ni 155 de descripción', () => {
    const paginas = [
      { ruta: '/bodas', meta: bodasMetadata },
      { ruta: '/quinceaneras', meta: quinceMetadata },
      { ruta: '/cumpleanos', meta: cumpleMetadata },
      { ruta: '/fiestas', meta: fiestasMetadata },
      { ruta: '/fiestas-empresariales', meta: empresarialesMetadata },
      { ruta: '/fiestas-infantiles', meta: infantilesMetadata },
      { ruta: '/club-uruguay', meta: clubMetadata },
      { ruta: '/catalogo(layout)', meta: catalogoLayoutMetadata },
      { ruta: '/catalogo(page)', meta: catalogoPageMetadata },
      { ruta: '/experiencia-ak', meta: experienciaMetadata },
      { ruta: '/simulador-de-presupuesto', meta: simuladorMetadata },
      { ruta: '/privacidad', meta: privacidadMetadata },
      { ruta: '/blog', meta: blogMetadata },
      { ruta: '/enlaces', meta: enlacesMetadata },
      { ruta: '/fotocabina-salto', meta: fotocabinaMetadata },
      { ruta: '/plataforma-360-salto', meta: plataforma360Metadata },
      { ruta: '/dj-e-iluminacion-salto', meta: djMetadata },
      { ruta: '/barra-de-tragos-salto', meta: barraMetadata },
      { ruta: '/catering-salto', meta: cateringMetadata },
      { ruta: '/decoracion-salto', meta: decoracionMetadata },
      { ruta: '/salon-de-fiestas-salto', meta: salonMetadata },
    ];

    for (const { meta } of paginas) {
      const finalTitle = tituloFinalDePestana(meta.title);
      expect(finalTitle.length).toBeGreaterThan(0);
      expect(finalTitle.length).toBeLessThanOrEqual(60);
      expect(finalTitle).not.toContain('…');

      const desc = String(meta.description || '');
      expect(desc.length).toBeGreaterThan(0);
      expect(desc.length).toBeLessThanOrEqual(155);
    }
  });

  it('createEventLandingMetadata, catalogo/[tipo] y landing/[slug] respetan los límites', async () => {
    const eventMeta = createEventLandingMetadata({
      slug: 'bodas',
      title: 'Wedding planner y organizador de bodas en Salto y alrededores',
      description: 'Descripción muy larga '.repeat(12),
      image: '/media/catalogo-servicios/decoracion-boda-mesa-01.jpeg',
      imageAlt: 'Boda',
    });
    expect(tituloFinalDePestana(eventMeta.title).length).toBeLessThanOrEqual(60);
    expect(String(eventMeta.description).length).toBeLessThanOrEqual(155);

    const catMeta = await generateCatalogoTipoMetadata({
      params: Promise.resolve({ tipo: 'corporativos' }),
    });
    expect(tituloFinalDePestana(catMeta.title).length).toBeLessThanOrEqual(60);
    expect(String(catMeta.description).length).toBeLessThanOrEqual(155);

    const landingMeta = await generateLandingMetadata({
      params: Promise.resolve({ slug: 'paquete-bodas-2026' }),
    });
    expect(tituloFinalDePestana(landingMeta.title).length).toBeLessThanOrEqual(60);
    expect(String(landingMeta.description).length).toBeLessThanOrEqual(155);

    const landingNotFound = await generateLandingMetadata({
      params: Promise.resolve({ slug: 'no-existe-promo' }),
    });
    expect(tituloFinalDePestana(landingNotFound.title).length).toBeLessThanOrEqual(60);
  });
});
