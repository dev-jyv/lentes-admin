// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, summary } from '../../pedidos-mock';

test.describe('Lista y filtro', () => {
  test('Navegar de la lista al detalle', async ({ page }) => {
    const mock = await mockOrders(page, {
      list: () => ({ status: 200, body: { items: [summary(P.P2)], next_cursor: null } }),
    });

    // 1. Precondicion: simular lista [P2] y GET /v1/admin/orders/<id P2> -> 200 P2. Ir a /pedidos y pulsar 'Ver' de LC-000102.
    await page.goto('/pedidos');
    const ver = page.getByRole('table').getByRole('link', { name: `Ver ${folio(P.P2)}` });
    await expect(ver).toBeVisible();
    await ver.click();

    await expect(page).toHaveURL(new RegExp(`/pedidos/${P.P2.id}$`));
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();
    expect(mock.calls.some((c) => c.method === 'GET' && c.url.pathname.endsWith(`/v1/admin/orders/${P.P2.id}`))).toBe(true);

    // 2. Pulsar '← Pedidos'.
    await page.getByRole('link', { name: '← Pedidos' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
    await expect(page.getByRole('table').getByRole('link', { name: `Ver ${folio(P.P2)}` })).toBeVisible();

    expect(mock.unexpected).toEqual([]);
  });
});
