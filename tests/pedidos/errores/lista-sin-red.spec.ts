// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, summary } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('Lista: sin red', async ({ page }) => {
    // Solo falla la petición de la página (sin status); la del menú (?status=paid) responde normal.
    const mock = await mockOrders(page, {
      list: (params) =>
        params.has('status') ? { status: 200, body: { items: [P.P2].map(summary), next_cursor: null } } : 'abort',
    });

    // 1. Precondicion: abortar GET /v1/admin/orders (sin red). Ir a /pedidos.
    await page.goto('/pedidos');
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();

    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo conectar con la API.' })).toBeVisible();
    // Sin pedidos (la tabla muestra solo la fila de "No hay pedidos con ese filtro.").
    await expect(page.getByRole('link', { name: /^Ver LC-/ })).toHaveCount(0);

    expect(mock.lists().some((c) => !c.url.searchParams.has('status'))).toBe(true);
    expect(mock.unexpected).toEqual([]);
  });
});
