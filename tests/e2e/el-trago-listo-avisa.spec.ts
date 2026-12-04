import { test, expect } from '@playwright/test';
import { crearFiestaDeEstaNoche, guardarFiesta, borrarFiesta } from './helpers/fiesta-de-prueba';

test('Orden 384 B5: cuando el trago pasa a "listo", el quiosco muestra el aviso grande en pantalla', async ({ page }) => {
  test.setTimeout(180_000);
  const fiesta = crearFiestaDeEstaNoche({ id: `e2e_trago_listo_${Date.now()}` });
  if (fiesta.modulosContratados) fiesta.modulosContratados.barraTecnologica = true;
  const invitado = fiesta.invitados![0];
  const ahora = new Date().toISOString();
  const orderId = `bar_listo_${Date.now()}`;

  fiesta.others = {
    ...fiesta.others,
    barraTecnologica: {
      settings: { enabled: true, openingTime: '', closingTime: '' },
      orders: [
        {
          id: orderId,
          fiestaId: fiesta.id,
          drinkId: 'daiquiri-durazno',
          drinkName: 'Daiquiri de durazno',
          guestName: invitado.nombre,
          guestId: invitado.id,
          tableNumber: '1',
          note: '',
          status: 'preparando',
          createdAt: ahora,
          updatedAt: ahora,
          source: 'touchscreen',
        },
      ],
    },
  } as any;

  guardarFiesta(fiesta);

  try {
    await page.goto(`/invitacion/${fiesta.id}/invitado/${invitado.id}?token=${invitado.guestAccessToken}`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.getByText(/Estamos preparando tu información/i)).toBeHidden({ timeout: 60_000 });
    await page.getByRole('button', { name: /carta de tragos/i }).first().click();
    await expect(page.getByText(/Estamos preparando el quiosco de tragos/i)).toBeHidden({ timeout: 60_000 });
    await expect(page.getByText('Mi pedido actual')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/En preparacion/i)).toBeVisible();

    // El barman marca el trago como listo en la base
    (fiesta.others as any).barraTecnologica.orders[0].status = 'listo';
    (fiesta.others as any).barraTecnologica.orders[0].updatedAt = new Date().toISOString();
    guardarFiesta(fiesta);

    // En la próxima consulta (cada 5 s), aparece el aviso visible en pantalla
    const alerta = page.getByRole('alert').filter({ hasText: 'está listo' });
    await expect(alerta).toBeVisible({ timeout: 25_000 });
    await expect(alerta).toContainText('¡Tu Daiquiri de durazno está listo! Retiralo en la barra');
  } finally {
    borrarFiesta(fiesta.id);
  }
});
