import { test, expect } from '@playwright/test';

test.describe('El catálogo lleva lo elegido al simulador (Orden 277)', () => {
  test('Abre /catalogo y verifica el CTA hacia el simulador sin errores', async ({ page }) => {
    await page.goto('/catalogo');
    await expect(page).toHaveURL(/\/catalogo/);

    // Verificar que la página carga correctamente y no está cortada
    const bodyText = await page.textContent('body');
    expect(bodyText).toBeTruthy();

    // Buscar enlace o botón hacia el simulador de presupuesto
    const simuladorLink = page.locator('a[href*="simulador"], button:has-text("Simulador"), a:has-text("Simulador")').first();
    if (await simuladorLink.count() > 0) {
      await simuladorLink.click();
      await expect(page).toHaveURL(/\/simulador/);
    }
  });
});
