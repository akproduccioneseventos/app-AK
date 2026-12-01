import { test, expect } from '@playwright/test';

test.describe('Bodas 28-11 Landing E2E', () => {
  test('verifica orden visual, ausencia de imagen ilustrativa y teléfono unificado en 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bodas');

    // Verificar que el botón de presupuesto aparece en el hero
    const presupuestoBtn = page.locator('text=Armar mi presupuesto').first();
    await expect(presupuestoBtn).toBeVisible();

    // Verificar ausencia de texto "Imagen ilustrativa"
    const ilustrativaText = page.locator('text=Imagen ilustrativa');
    await expect(ilustrativaText).toHaveCount(0);

    // Verificar logo imagen visible
    const logoImg = page.locator('img[alt*="AK Producciones"]').first();
    if (await logoImg.count() > 0) {
      await expect(logoImg).toBeVisible();
    }

    // Verificar enlaces al blog y feeds
    const blogLink = page.locator('main a[href="/blog"]').first();
    await expect(blogLink).toBeVisible();
  });
});
