// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, problem, type MockReply } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('Transición inválida / cambio concurrente: 409', async ({ page }) => {
    const detalle = 'El pedido cambió de estado mientras tanto.';
    const conflicto = problem(409, 'Conflicto', detalle);
    let respuesta: MockReply = conflicto;
    const mock = await mockOrders(page, {
      patch: () => respuesta,
    });

    // 1. Precondicion: GET detalle P2 (paid); PATCH -> 409. Pulsar 'Marcar en preparación'.
    await page.goto(`/pedidos/${P.P2.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();
    const badge = (texto: string) => titulo.locator('..').getByText(texto, { exact: true });
    await expect(badge('Pagado')).toBeVisible();

    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    await panel.getByRole('button', { name: 'Marcar en preparación' }).click();

    await expect.poll(() => mock.patches().length).toBe(1);
    expect(mock.patches()[0].body).toEqual({ status: 'preparing' });
    await expect(panel.getByRole('alert')).toHaveText(detalle);
    // La UI no recarga el pedido (hallazgo 6): badge sigue 'Pagado' y los botones se rehabilitan
    await expect(badge('Pagado')).toBeVisible();
    await expect(badge('Preparando')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Marcar en preparación' })).toBeEnabled();
    await expect(panel.getByRole('button', { name: 'Cancelar pedido' })).toBeEnabled();

    // 2. Cambiar la simulacion a 200 P3 y reintentar.
    respuesta = { status: 200, body: { ...P.P2, status: 'preparing' } };
    await panel.getByRole('button', { name: 'Marcar en preparación' }).click();
    await expect.poll(() => mock.patches().length).toBe(2);
    await expect(badge('Preparando')).toBeVisible();
    await expect(badge('Pagado')).toHaveCount(0);
    await expect(panel.getByRole('alert')).toHaveCount(0);

    // 3. Variante: 409 al cancelar. Pulsar 'Cancelar pedido', 'Sí, cancelar' con PATCH -> 409.
    respuesta = conflicto;
    await panel.getByRole('button', { name: 'Cancelar pedido' }).click();
    await panel.getByRole('button', { name: 'Sí, cancelar' }).click();
    await expect.poll(() => mock.patches().length).toBe(3);
    expect(mock.patches()[2].body).toEqual({ status: 'cancelled' });

    await expect(panel.getByRole('alert')).toHaveText(detalle);
    await expect(panel.getByRole('button', { name: 'Sí, cancelar' })).toBeEnabled();
    await expect(panel.getByRole('button', { name: 'Volver' })).toBeEnabled();
    await expect(badge('Preparando')).toBeVisible();
    await expect(badge('Cancelado')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
