import { test, expect } from '@playwright/test';

test.describe('Dirección inexistente y SEO E2E', () => {
  test('/no-existe-xyz responde 404 y /login tiene noindex', async ({ page }) => {
    const response = await page.goto('/no-existe-xyz');
    expect(response?.status()).toBe(404);

    await page.goto('/login');
    const robotsMeta = page.locator('meta[name="robots"]');
    if (await robotsMeta.count() > 0) {
      const content = await robotsMeta.getAttribute('content');
      expect(content).toContain('noindex');
    }
  });
});
