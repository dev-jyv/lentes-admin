// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, problem } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('Lista: 500 con problem+json', async ({ page }) => {
    // El menú también pide ?status=paid; solo la petición de la página (sin status) falla.
    const mock = await mockOrders(page, {
      list: (params) =>
        params.has('status')
          ? { status: 200, body: { items: [], next_cursor: null } }
          : problem(500, 'Error interno', 'Fallo simulado'),
    });

    // 1. Precondicion: GET /v1/admin/orders -> 500 problem+json {title:'Error interno', detail:'Fallo simulado'}. Ir a /pedidos.
    await page.goto('/pedidos');
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();

    // Alerta con el detail del problem+json.
    await expect(page.getByRole('alert').filter({ hasText: 'Fallo simulado' })).toBeVisible();

    // Tabla vacia sin datos reales; sin 'Cargar más'.
    await expect(page.getByRole('table').locator('tbody tr').filter({ hasText: /LC-\d+/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Ver LC-/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cargar más' })).toHaveCount(0);

    expect(mock.lists().some((c) => !c.url.searchParams.has('status'))).toBe(true);
    expect(mock.unexpected).toEqual([]);
  });
});
