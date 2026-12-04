// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cancelar pedido', () => {
  test('Volver desde la confirmación no cancela', async ({ page }) => {
    // 1. Precondicion: GET detalle P2; PATCH simulado que cuenta llamadas. Pulsar 'Cancelar pedido' y luego 'Volver'.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P2.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await acciones.getByRole('button', { name: 'Cancelar pedido' }).click();

    await expect(acciones.getByText('¿Cancelar el pedido?')).toBeVisible();
    await expect(acciones.getByRole('button', { name: 'Sí, cancelar' })).toBeVisible();

    await acciones.getByRole('button', { name: 'Volver' }).click();

    // Se cierra la confirmacion y reaparecen 'Marcar en preparación' y 'Cancelar pedido'
    await expect(acciones.getByRole('button', { name: 'Sí, cancelar' })).toHaveCount(0);
    await expect(acciones.getByText('¿Cancelar el pedido?')).toHaveCount(0);
    await expect(acciones.getByRole('button', { name: 'Marcar en preparación' })).toBeVisible();
    await expect(acciones.getByRole('button', { name: 'Cancelar pedido' })).toBeVisible();

    // 0 PATCH enviados; estado sigue 'Pagado'
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();
    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
