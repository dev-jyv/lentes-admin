// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, gotoInventario, registerAdjustment, stockRow } from '../support/ops';

test.describe('Inventario', () => {
  test('Ajustar una variante que se eliminó', async ({ page, ops }) => {
    const product = await ops.product();
    const v = await ops.variant(product, { stock: 0 });
    await gotoInventario(page, 2);
    await stockRow(page, v.sku).getByRole('button', { name: 'Ajustar' }).click();
    const panel = adjustPanel(page, v.sku);
    await expect(panel).toBeVisible();
    const before = (await ops.history(v.id)).length;

    // Otra persona la elimina mientras el panel está abierto.
    await ops.deleteVariant(v.id);
    await registerAdjustment(panel, { quantity: '1' });

    await expect(panel.getByRole('alert')).toHaveText('La variante ya no existe: se eliminó. La lista se actualizó.');
    await expect(panel.getByRole('status')).toHaveCount(0);
    await expect(stockRow(page, v.sku)).toHaveCount(0);
    // No se registró nada (el historial de una variante eliminada se sigue pudiendo leer).
    expect(await ops.history(v.id)).toHaveLength(before);
  });
});
