// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cambios de estado', () => {
  test('Pagado -> Preparando', async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: simular GET detalle P2 (paid) y PATCH -> 200 P3 (preparing, mismo id). Ir al detalle y pulsar 'Marcar en preparación'.
    await page.goto(`/pedidos/${P.P2.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();

    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    await panel.getByRole('button', { name: 'Marcar en preparación' }).click();

    // Se envia exactamente {"status":"preparing"} al id correcto
    await expect.poll(() => mock.patches().length).toBe(1);
    const patch = mock.patches()[0];
    expect(patch.url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P2.id}$`));
    expect(patch.body).toEqual({ status: 'preparing' });

    // Badge cambia a 'Preparando'; botones pasan a 'Marcar enviado' y 'Cancelar pedido'
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toHaveCount(0);
    await expect(panel.getByRole('button')).toHaveText(['Marcar enviado', 'Cancelar pedido']);
    await expect(panel.getByRole('button', { name: 'Marcar en preparación' })).toHaveCount(0);

    // Sin mensaje de error
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('No se pudo cambiar el estado.')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
