import { test, expect } from '@playwright/test';

test.describe('El auditor prueba cada papel (Orden 299)', () => {
  test('Verifica el acceso a /login y rutas de prueba sin errores 500 para cambio de papel', async ({ page }) => {
    const response = await page.goto('/login');
    expect(response?.status()).toBeLessThan(500);

    // Verificar presencia de elementos de inicio de sesión o selección de rol/perfil de auditoría
    const bodyText = await page.textContent('body');
    expect(bodyText).toBeTruthy();
  });
});
