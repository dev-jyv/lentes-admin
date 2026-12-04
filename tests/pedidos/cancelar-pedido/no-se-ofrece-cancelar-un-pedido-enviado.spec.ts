// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cancelar pedido', () => {
  test('No se ofrece cancelar un pedido enviado', async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: GET detalle P4 (shipped) y P5 (delivered).
    // P4 (enviado): solo existe 'Marcar entregado'
    await page.goto(`/pedidos/${P.P4.id}`);
    const titulo4 = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P4)}` });
    await expect(titulo4).toBeVisible();
    await expect(titulo4.locator('..').getByText('Enviado', { exact: true })).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await expect(acciones).toBeVisible();
    await expect(acciones.getByRole('button')).toHaveCount(1);
    await expect(acciones.getByRole('button', { name: 'Marcar entregado' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);

    // P5 (entregado): no hay acciones
    await page.goto(`/pedidos/${P.P5.id}`);
    const titulo5 = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P5)}` });
    await expect(titulo5).toBeVisible();
    await expect(titulo5.locator('..').getByText('Entregado', { exact: true })).toBeVisible();

    await expect(page.getByRole('region', { name: 'Cambiar estado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Marcar entregado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);

    // Solo lectura: no se envió ningún PATCH
    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
