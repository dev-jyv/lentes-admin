// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cancelar pedido', () => {
  test('Cancelar un pedido pagado: confirmación, aviso de reembolso manual y petición', async ({ page }) => {
    // Precondicion: GET detalle P2 (paid); PATCH -> 200 cancelled (por defecto aplica el cuerpo).
    const mock = await mockOrders(page);

    await page.goto(`/pedidos/${P.P2.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();

    // 1. Pulsar 'Cancelar pedido'.
    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    await panel.getByRole('button', { name: 'Cancelar pedido' }).click();

    // NO se envia PATCH todavia
    expect(mock.patches()).toHaveLength(0);

    // Aparece la confirmacion con el aviso de reembolso manual
    await expect(
      panel.getByText('¿Cancelar el pedido? La existencia vuelve al inventario y no se puede deshacer.'),
    ).toBeVisible();
    await expect(panel.locator('strong', { hasText: 'El dinero no se reembolsa automáticamente:' })).toBeVisible();
    await expect(panel.getByText('reembolsa el pago en Mercado Pago.')).toBeVisible();

    // Botones 'Sí, cancelar' y 'Volver'; las acciones normales se ocultan
    await expect(panel.getByRole('button', { name: 'Sí, cancelar' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Volver' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Marcar en preparación' })).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);

    // 2. Pulsar 'Sí, cancelar'.
    await panel.getByRole('button', { name: 'Sí, cancelar' }).click();

    // Un solo PATCH al id correcto con body exacto {"status":"cancelled"}
    await expect.poll(() => mock.patches().length).toBe(1);
    const patch = mock.patches()[0];
    expect(patch.url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P2.id}$`));
    expect(patch.body).toEqual({ status: 'cancelled' });

    // Badge 'Cancelado'; desaparece 'Cambiar estado' y la confirmacion
    await expect(titulo.locator('..').getByText('Cancelado', { exact: true })).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Cambiar estado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sí, cancelar' })).toHaveCount(0);
    await expect(page.getByText('El dinero no se reembolsa automáticamente:')).toHaveCount(0);

    // Reposicion de inventario: verificada solo por la respuesta simulada (la hace la API).
    expect(mock.patches()).toHaveLength(1);
    expect(mock.unexpected).toEqual([]);
  });
});
