// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cancelar pedido', () => {
  test('Cancelar pedido con reembolso requerido (receta rechazada)', async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: GET detalle P10 (paid, refund_required true); PATCH -> 200 cancelled con refund_required true. Verificar alerta 'Requiere reembolso manual.', pulsar 'Cancelar pedido' y 'Sí, cancelar'.
    await page.goto(`/pedidos/${P.P10.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P10)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();

    const alerta = page.getByRole('alert').filter({ hasText: 'Requiere reembolso manual.' });
    await expect(alerta).toBeVisible();

    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    await panel.getByRole('button', { name: 'Cancelar pedido' }).click();

    // Se ven a la vez la alerta de reembolso y la confirmacion con el aviso
    await expect(panel.getByText('El dinero no se reembolsa automáticamente:')).toBeVisible();
    await expect(alerta).toBeVisible();
    await expect(mock.patches()).toHaveLength(0);

    await panel.getByRole('button', { name: 'Sí, cancelar' }).click();

    // PATCH {"status":"cancelled"}; badge 'Cancelado'
    await expect.poll(() => mock.patches().length).toBe(1);
    const patch = mock.patches()[0];
    expect(patch.url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P10.id}$`));
    expect(patch.body).toEqual({ status: 'cancelled' });

    await expect(titulo.locator('..').getByText('Cancelado', { exact: true })).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toHaveCount(0);

    // La UI no ofrece accion de reembolsar (ni siquiera tras cancelar)
    await expect(panel.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /reembols/i })).toHaveCount(0);
    await expect(page.getByText('No se pudo cambiar el estado.')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
