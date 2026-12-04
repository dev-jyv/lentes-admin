// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders } from '../../pedidos-mock';

test.describe('Lista y filtro', () => {
  test('Lista vacia con filtro', async ({ page }) => {
    const mock = await mockOrders(page, {
      list: () => ({ status: 200, body: { items: [], next_cursor: null } }),
    });

    // 1. Precondicion: simular GET -> 200 {items:[], next_cursor:null}. Ir a /pedidos y pulsar el chip 'Expirado'.
    await page.goto('/pedidos');
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();

    const filtro = page.getByRole('group', { name: 'Filtrar por estado' });
    const expirado = filtro.getByRole('button', { name: 'Expirado', exact: true });
    await expirado.click();
    await expect(expirado).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => mock.lists().some((c) => c.url.searchParams.get('status') === 'expired')).toBe(true);
    await expect(page).toHaveURL(/\/pedidos\?estado=expired/);

    const tabla = page.getByRole('table');
    await expect(tabla.getByText('No hay pedidos con ese filtro.')).toBeVisible();
    await expect(tabla.locator('tbody tr')).toHaveCount(1);
    await expect(tabla.getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cargar más' })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
