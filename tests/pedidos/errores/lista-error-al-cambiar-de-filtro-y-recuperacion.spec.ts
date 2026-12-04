// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, problem, summary } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('Lista: error al cambiar de filtro y recuperación', async ({ page }) => {
    let shippedCalls = 0;
    const mock = await mockOrders(page, {
      list: (params) => {
        const status = params.get('status');
        if (status === 'shipped') {
          shippedCalls++;
          if (shippedCalls === 1) return problem(500, 'Fallo simulado');
          return { status: 200, body: { items: [summary(P.P4)], next_cursor: null } };
        }
        if (!status) return { status: 200, body: { items: [summary(P.P2)], next_cursor: null } };
        return { status: 200, body: { items: [], next_cursor: null } };
      },
    });
    const filas = page.getByRole('table').locator('tbody tr');
    const filtro = page.getByRole('group', { name: 'Filtrar por estado' });
    const chip = (n: string) => filtro.getByRole('button', { name: n, exact: true });
    const alerta = page.getByRole('alert').filter({ hasText: 'Fallo simulado' });

    // 1. Precondicion: sin status -> 200 [P2]; status=shipped -> 500 'Fallo simulado'; luego 200 [P4]. Ir a /pedidos.
    await page.goto('/pedidos');
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(folio(P.P2));
    await expect(alerta).toHaveCount(0);

    // Pulsar 'Enviado' (falla)
    await chip('Enviado').click();
    await expect(alerta).toBeVisible();
    await expect(chip('Enviado')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(folio(P.P2))).toHaveCount(0);

    // Pulsar 'Todos'
    await chip('Todos').click();
    await expect(alerta).toHaveCount(0);
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(folio(P.P2));

    // Pulsar 'Enviado' de nuevo (ahora responde 200)
    await chip('Enviado').click();
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText(folio(P.P4));
    await expect(alerta).toHaveCount(0);
    expect(shippedCalls).toBe(2);

    expect(mock.unexpected).toEqual([]);
  });
});
