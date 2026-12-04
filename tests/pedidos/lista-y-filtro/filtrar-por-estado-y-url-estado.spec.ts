// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, summary } from '../../pedidos-mock';

const lista = (params: URLSearchParams) => {
  const status = params.get('status');
  const items = status === 'paid' ? [P.P2] : status === 'shipped' ? [P.P4] : [P.P2, P.P3, P.P4];
  return { status: 200, body: { items: items.map(summary), next_cursor: null } };
};

test.describe('Lista y filtro', () => {
  test('Filtrar por estado y URL ?estado=', async ({ page }) => {
    const mock = await mockOrders(page, { list: lista });
    const filas = page.getByRole('table').locator('tbody tr');
    const filtro = page.getByRole('group', { name: 'Filtrar por estado' });
    const chip = (n: string) => filtro.getByRole('button', { name: n, exact: true });

    // 1. Precondicion: lista segun query status. Ir a /pedidos.
    await page.goto('/pedidos');
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(0)).toContainText(folio(P.P2));
    await expect(filas.nth(1)).toContainText(folio(P.P3));
    await expect(filas.nth(2)).toContainText(folio(P.P4));

    // 2. Pulsar el chip 'Pagado'.
    await chip('Pagado').click();
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(folio(P.P2));
    await expect(chip('Pagado')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip('Todos')).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/\/pedidos\?estado=paid$/);
    expect(
      mock.lists().some((c) => c.url.searchParams.get('status') === 'paid' && c.url.searchParams.get('limit') === '50'),
    ).toBe(true);

    // 3. Pulsar 'Enviado' y luego 'Todos'.
    await chip('Enviado').click();
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(folio(P.P4));
    await expect(chip('Enviado')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/pedidos\?estado=shipped$/);

    await chip('Todos').click();
    await expect(filas).toHaveCount(3);
    await expect(chip('Todos')).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/pedidos$/);
    expect(page.url()).not.toContain('estado');

    // 4. Abrir directamente /pedidos?estado=paid (deep link) con la misma simulacion.
    const mock4 = await mockOrders(page, { list: lista });
    await page.goto('/pedidos?estado=paid');
    await expect(chip('Pagado')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip('Todos')).toHaveAttribute('aria-pressed', 'false');
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(folio(P.P2));
    expect(mock4.lists().length).toBeGreaterThan(0);
    expect(mock4.lists().every((c) => c.url.searchParams.get('status') === 'paid')).toBe(true);

    // 5. Abrir /pedidos?estado=inexistente.
    const mock5 = await mockOrders(page, { list: lista });
    await page.goto('/pedidos?estado=inexistente');
    await expect(chip('Todos')).toHaveAttribute('aria-pressed', 'true');
    await expect(filas).toHaveCount(3);
    expect(mock5.lists().some((c) => !c.url.searchParams.has('status'))).toBe(true);
    expect(mock5.lists().some((c) => c.url.searchParams.get('status') === 'inexistente')).toBe(false);

    expect(mock.unexpected).toEqual([]);
    expect(mock4.unexpected).toEqual([]);
    expect(mock5.unexpected).toEqual([]);
  });
});
