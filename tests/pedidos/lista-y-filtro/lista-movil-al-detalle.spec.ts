// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, summary } from '../../pedidos-mock';

// En teléfono la lista de pedidos no es una tabla: cada pedido es una fila tocable completa (ver pedidos.ts).
// Las pruebas de la tabla son de escritorio; esta cubre la vista móvil (proyecto mobile-safari).
test.describe('Lista y filtro', () => {
  test('Teléfono: la fila tocable de un pedido lleva a su detalle y "← Pedidos" regresa', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Vista de teléfono; en escritorio la cubren las pruebas de la tabla.');
    const mock = await mockOrders(page, {
      list: () => ({ status: 200, body: { items: [summary(P.P2), summary(P.P4)], next_cursor: null } }),
    });

    // 1. Lista: sin tabla visible, una fila tocable por pedido con folio, cliente y estado.
    await page.goto('/pedidos');
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();
    const fila = page.getByRole('listitem').getByRole('link', { name: new RegExp(folio(P.P2)) });
    await expect(fila).toBeVisible();
    await expect(fila).toContainText(P.P2.customer_email);
    await expect(fila).toContainText('Pagado');
    await expect(page.getByRole('listitem').getByRole('link', { name: new RegExp(folio(P.P4)) })).toBeVisible();

    // 2. Tocar la fila abre el detalle.
    await fila.tap();
    await expect(page).toHaveURL(new RegExp(`/pedidos/${P.P2.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` })).toBeVisible();

    // 3. "← Pedidos" regresa a la lista.
    await page.getByRole('link', { name: '← Pedidos' }).tap();
    await expect(page).toHaveURL(/\/pedidos$/);
    await expect(page.getByRole('listitem').getByRole('link', { name: new RegExp(folio(P.P2)) })).toBeVisible();

    expect(mock.unexpected).toEqual([]);
  });
});
