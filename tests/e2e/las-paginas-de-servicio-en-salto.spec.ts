import { test, expect } from '@playwright/test';

const RUTAS_SALTO = [
  '/fotocabina-salto',
  '/plataforma-360-salto',
  '/dj-e-iluminacion-salto',
  '/barra-de-tragos-salto',
  '/catering-salto',
  '/decoracion-salto',
  '/salon-de-fiestas-salto',
];

test.describe('Páginas de servicio en Salto E2E', () => {
  for (const ruta of RUTAS_SALTO) {
    test(`ruta ${ruta} abre correctamente en 390px sin desborde`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const response = await page.goto(ruta);
      expect(response?.status()).toBeLessThan(400);

      // Verificar H1 contiene Salto
      const h1 = page.locator('h1').first();
      await expect(h1).toContainText('Salto');

      // Verificar sin desborde horizontal comprobando scrollWidth <= 395
      const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
      expect(bodyWidth).toBeLessThanOrEqual(395);
    });
  }
});
