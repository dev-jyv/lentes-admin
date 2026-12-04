// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, problem, summary } from '../../pedidos-mock';

const pedido = (n: number) => ({
  ...P.P2,
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  number: n,
});
const rango = (desde: number, hasta: number) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => summary(pedido(desde + i)));

test.describe('Errores', () => {
  test("Lista: error al 'Cargar más' conserva lo cargado", async ({ page }) => {
    const mock = await mockOrders(page, {
      list: (params) => {
        if (params.get('cursor') === 'c2') {
          return problem(500, 'Error interno', 'Fallo simulado al cargar más');
        }
        if (params.get('status') === 'paid') {
          return { status: 200, body: { items: [summary(P.P2)], next_cursor: null } };
        }
        return { status: 200, body: { items: rango(201, 250), next_cursor: 'c2' } };
      },
    });

    // 1. Precondicion: primera pagina -> 200 (50 items, next_cursor 'c2'); con cursor=c2 -> 500. Pulsar 'Cargar más'.
    await page.goto('/pedidos');
    const filas = page.getByRole('table').locator('tbody tr');
    await expect(filas).toHaveCount(50);
    const cargarMas = page.getByRole('button', { name: 'Cargar más' });
    await expect(cargarMas).toBeVisible();
    await cargarMas.click();

    await expect
      .poll(() => mock.lists().filter((c) => c.url.searchParams.get('cursor') === 'c2').length)
      .toBeGreaterThan(0);
    await expect(page.getByRole('alert').filter({ hasText: 'Fallo simulado al cargar más' })).toBeVisible();
    await expect(filas).toHaveCount(50);
    await expect(filas.first()).toContainText(folio(pedido(201)));
    await expect(filas.last()).toContainText(folio(pedido(250)));
    await expect(cargarMas).toBeVisible();
    await expect(cargarMas).toBeEnabled();

    expect(mock.unexpected).toEqual([]);
  });
});
