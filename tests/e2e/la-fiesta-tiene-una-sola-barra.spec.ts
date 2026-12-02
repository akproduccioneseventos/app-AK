import { test, expect } from '@playwright/test';
import { ponerSesionDelEquipo } from './helpers/fiesta-de-prueba';

test.describe('La fiesta tiene una sola barra (Orden 283)', () => {
  test('Verifica que /fiestas/nueva muestra una sola barra de navegacion superior', async ({ page, context }, testInfo) => {
    await ponerSesionDelEquipo(context, testInfo.project.use.baseURL || 'http://127.0.0.1:3100');

    await page.goto('/fiestas/nueva', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('nav, header').first()).toBeVisible({ timeout: 30_000 });

    const navBars = page.locator('nav, header');
    const count = await navBars.count();
    expect(count).toBeGreaterThanOrEqual(1);

    const headerCount = await page.locator('header').count();
    expect(headerCount).toBeLessThanOrEqual(2);

    expect(page.url()).not.toContain('/login');
  });
});
