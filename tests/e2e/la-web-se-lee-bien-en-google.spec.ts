import { expect, test } from '@playwright/test';

function extraerEtiquetasImg(html: string): string[] {
  return html.match(/<img\b[^>]*>/gi) || [];
}

test.describe('Orden 383 — La web se lee bien en Google (HTML sin JS)', () => {
  test('/simulador-de-presupuesto trae exactamente un <h1> en el HTML del servidor', async ({
    request,
  }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Prueba de HTML del servidor.');

    const res = await request.get('/simulador-de-presupuesto', { timeout: 150_000 });
    expect(res.status()).toBe(200);
    const html = await res.text();
    const h1Matches = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) || [];
    expect(h1Matches).toHaveLength(1);
  });

  test('/llms.txt dice "Desde agosto de 2018" y no dice "2019"', async ({
    request,
  }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Prueba de ruta de texto.');

    const res = await request.get('/llms.txt', { timeout: 150_000 });
    expect(res.status()).toBe(200);
    const texto = await res.text();
    expect(texto).toContain('Desde agosto de 2018');
    expect(texto).not.toContain('2019');
  });

  test('en /, /bodas y /blog toda <img> del HTML tiene atributo alt', async ({
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Prueba de HTML del servidor.');

    for (const ruta of ['/', '/bodas', '/blog']) {
      const res = await request.get(ruta, { timeout: 150_000 });
      expect(res.status()).toBe(200);
      const html = await res.text();
      const imgs = extraerEtiquetasImg(html);
      expect(imgs.length).toBeGreaterThan(0);

      for (const imgTag of imgs) {
        expect(imgTag, `Imagen sin atributo alt en ${ruta}: ${imgTag}`).toMatch(/\balt=/i);
      }
    }
  });

  test('una nota del blog trae "@type":"BlogPosting" y "BreadcrumbList" en el HTML', async ({
    request,
  }, testInfo) => {
    test.setTimeout(180_000);
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Prueba de HTML del servidor.');

    const blogRes = await request.get('/blog', { timeout: 150_000 });
    expect(blogRes.status()).toBe(200);
    const blogHtml = await blogRes.text();
    const matchHref = blogHtml.match(/href="(\/blog\/[a-z0-9-]+)"/i);
    expect(matchHref).toBeTruthy();

    const notaRuta = matchHref![1];
    const notaRes = await request.get(notaRuta, { timeout: 150_000 });
    expect(notaRes.status()).toBe(200);
    const notaHtml = await notaRes.text();

    expect(notaHtml).toContain('"@type":"BlogPosting"');
    expect(notaHtml).toContain('"BreadcrumbList"');
    expect(notaHtml).toContain('"name":"AK Producciones"');
  });
});
