// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cancelar pedido', () => {
  test('Cancelar un pedido en preparación', async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: GET detalle P3 (preparing); PATCH -> 200 con status cancelled. Pulsar 'Cancelar pedido' y 'Sí, cancelar'.
    await page.goto(`/pedidos/${P.P3.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P3)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toBeVisible();

    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    await panel.getByRole('button', { name: 'Cancelar pedido' }).click();

    // Aviso de reembolso manual
    await expect(panel.getByText('¿Cancelar el pedido?')).toBeVisible();
    await expect(panel.getByText('El dinero no se reembolsa automáticamente:')).toBeVisible();
    await expect(panel.getByText('reembolsa el pago en Mercado Pago.')).toBeVisible();
    expect(mock.patches()).toHaveLength(0);

    await panel.getByRole('button', { name: 'Sí, cancelar' }).click();

    // Body {"status":"cancelled"} al id correcto
    await expect.poll(() => mock.patches().length).toBe(1);
    const patch = mock.patches()[0];
    expect(patch.url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P3.id}$`));
    expect(patch.body).toEqual({ status: 'cancelled' });

    // Badge 'Cancelado'
    await expect(titulo.locator('..').getByText('Cancelado', { exact: true })).toBeVisible();
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Sí, cancelar' })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
