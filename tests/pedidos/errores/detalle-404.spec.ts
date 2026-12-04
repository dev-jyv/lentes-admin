// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, problem } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('Detalle: 404', async ({ page }) => {
    const id = '00000000-0000-4000-8000-0000000000ff';
    const mock = await mockOrders(page, {
      detail: () => problem(404, 'No encontrado', 'Pedido no encontrado'),
    });

    // 1. Precondicion: GET detalle -> 404 problem+json. Ir a esa URL.
    await page.goto(`/pedidos/${id}`);
    const alerta = page.getByRole('alert');
    await expect(alerta).toHaveCount(1);
    await expect(alerta).toHaveText(/Pedido no encontrado|No se pudo cargar el pedido\./);
    const volver = page.getByRole('link', { name: '← Pedidos' });
    await expect(volver).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Artículos' })).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Cambiar estado' })).toHaveCount(0);

    // 2. Pulsar '← Pedidos'.
    await volver.click();
    await expect(page).toHaveURL(/\/pedidos$/);

    expect(mock.unexpected).toEqual([]);
  });
});
