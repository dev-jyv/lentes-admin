// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, summary } from '../../pedidos-mock';

const pedido = (n: number) => ({
  ...P.P2,
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  number: n,
});
const rango = (desde: number, hasta: number) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => summary(pedido(desde + i)));

test.describe('Lista y filtro', () => {
  test("Paginacion con 'Cargar más'", async ({ page }) => {
    const mock = await mockOrders(page, {
      list: (params) => {
        if (params.get('cursor') === 'c2') {
          return { status: 200, body: { items: rango(251, 260), next_cursor: null } };
        }
        if (params.get('status') === 'paid') {
          return { status: 200, body: { items: [summary(P.P2), summary(P.P9)], next_cursor: null } };
        }
        return { status: 200, body: { items: rango(201, 250), next_cursor: 'c2' } };
      },
    });

    // 1. Precondicion: simular GET sin cursor -> 50 pedidos y next_cursor 'c2'; con cursor=c2 -> 10 pedidos y null. Ir a /pedidos.
    await page.goto('/pedidos');
    const filas = page.getByRole('table').locator('tbody tr');
    await expect(filas).toHaveCount(50);
    const cargarMas = page.getByRole('button', { name: 'Cargar más' });
    await expect(cargarMas).toBeVisible();
    await expect(filas.first()).toContainText(folio(pedido(201)));
    await expect(filas.last()).toContainText(folio(pedido(250)));

    // 2. Pulsar 'Cargar más'.
    await cargarMas.click();
    await expect(filas).toHaveCount(60);
    const conCursor = mock.lists().filter((c) => c.url.searchParams.get('cursor') === 'c2');
    expect(conCursor).toHaveLength(1);
    expect(conCursor[0].url.searchParams.get('limit')).toBe('50');
    expect(conCursor[0].url.searchParams.has('status')).toBe(false);

    // Se anexan sin duplicados ni reiniciar la lista.
    await expect(filas.first()).toContainText(folio(pedido(201)));
    await expect(filas.nth(50)).toContainText(folio(pedido(251)));
    await expect(filas.last()).toContainText(folio(pedido(260)));
    const folios = (await filas.locator('td:first-child').allTextContents()).map((s) => s.trim());
    expect(new Set(folios).size).toBe(60);
    await expect(cargarMas).toHaveCount(0);

    // 3. Con la lista cargada, cambiar de filtro a 'Pagado'.
    await page.getByRole('group', { name: 'Filtrar por estado' }).getByRole('button', { name: 'Pagado', exact: true }).click();
    await expect(filas).toHaveCount(2);
    await expect(filas.nth(0)).toContainText(folio(P.P2));
    await expect(filas.nth(1)).toContainText(folio(P.P9));
    const pagado = mock.lists().filter((c) => c.url.searchParams.get('status') === 'paid');
    expect(pagado.length).toBeGreaterThan(0);
    expect(pagado.every((c) => !c.url.searchParams.has('cursor'))).toBe(true);
    await expect(cargarMas).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
