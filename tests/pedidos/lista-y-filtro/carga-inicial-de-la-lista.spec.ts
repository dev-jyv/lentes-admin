// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, summary } from '../../pedidos-mock';

test.describe('Lista y filtro', () => {
  test('Carga inicial de la lista', async ({ page }) => {
    const mock = await mockOrders(page, {
      list: () => ({
        status: 200,
        body: { items: [P.P2, P.P4, P.P6].map(summary), next_cursor: null },
      }),
    });

    // 1. Precondicion: simular GET /v1/admin/orders -> 200 {items:[P2,P4,P6], next_cursor:null}. Ir a /pedidos.
    await page.goto('/pedidos');
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();

    const filtro = page.getByRole('group', { name: 'Filtrar por estado' });
    await expect(filtro).toBeVisible();
    const chips = ['Todos', 'Pago pendiente', 'Pagado', 'Preparando', 'Enviado', 'Entregado', 'Cancelado', 'Reembolsado', 'Expirado'];
    for (const nombre of chips) {
      await expect(filtro.getByRole('button', { name: nombre, exact: true })).toBeVisible();
    }
    await expect(filtro.getByRole('button')).toHaveCount(chips.length);
    await expect(filtro.getByRole('button', { name: 'Todos', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // La página pide la lista sin filtro; el menú hace aparte su GET ?status=paid (ver pedidos-mock.ts).
    const sinFiltro = mock.lists().filter((c) => !c.url.searchParams.has('status'));
    expect(sinFiltro).toHaveLength(1);
    expect(sinFiltro[0].url.searchParams.get('limit')).toBe('50');

    // 2. Revisar columnas y filas de la tabla (vista escritorio).
    const tabla = page.getByRole('table');
    for (const col of ['Folio', 'Cliente', 'Estado', 'Total', 'Creado']) {
      await expect(tabla.getByRole('columnheader', { name: col, exact: true })).toBeVisible();
    }
    await expect(tabla.getByRole('columnheader')).toHaveCount(6);

    const filas = tabla.locator('tbody tr');
    await expect(filas).toHaveCount(3);
    for (const [i, o] of [P.P2, P.P4, P.P6].entries()) {
      const fila = filas.nth(i);
      await expect(fila).toContainText(folio(o));
      await expect(fila).toContainText('cliente.ficticio@example.com');
      await expect(fila).toContainText('1,200.00');
      await expect(fila).toContainText(/2026|20\/11|nov/i);
      const ver = fila.getByRole('link', { name: `Ver ${folio(o)}` });
      await expect(ver).toHaveAttribute('href', `/pedidos/${o.id}`);
    }
    await expect(filas.nth(0)).toContainText('Pagado');
    await expect(filas.nth(1)).toContainText('Enviado');
    await expect(filas.nth(2)).toContainText('Cancelado');

    await expect(page.getByRole('button', { name: 'Cargar más' })).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
