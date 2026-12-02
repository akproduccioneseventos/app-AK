import { test, expect } from '@playwright/test';

// Orden 277: el botón del catálogo lleva al simulador con el paquete elegido.
// (Revisión 1510: la versión anterior sólo hacía clic "si existía" el enlace, y en el celular
// esperaba a que el simulador cargara entero: no comprobaba nada y se colgaba.)
test.describe('El catálogo lleva lo elegido al simulador (Orden 277)', () => {
  test('el botón del catálogo se ve y lleva al simulador con el paquete', async ({ page }) => {
    await page.goto('/catalogo');
    const enlace = page.locator('a[href="/simulador-de-presupuesto?paquete=completo"]').first();
    await expect(enlace).toBeVisible();
    await enlace.scrollIntoViewIfNeeded();
    await Promise.all([
      page.waitForURL(/\/simulador-de-presupuesto\?paquete=completo/, { waitUntil: 'commit' }),
      enlace.click(),
    ]);
    expect(new URL(page.url()).searchParams.get('paquete')).toBe('completo');
  });
});
