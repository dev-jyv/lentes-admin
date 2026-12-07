// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, registerAdjustment } from '../../support/ops';

test.describe('Ajuste desde Variantes', () => {
  test('Variante eliminada con el panel abierto', async ({ page, ops }) => {
    const product = await ops.product('Variantes');
    const v = await ops.variant(product, { stock: 3 });
    const other = await ops.variant(product, { stock: 1 });

    await page.goto(`/productos/${product.id}/variantes`);
    await expect(page.getByRole('heading', { level: 1, name: 'Variantes' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: `Ajustar existencia de ${v.sku}` }).click();
    const panel = adjustPanel(page, v.sku);
    await expect(panel).toBeVisible();

    await ops.deleteVariant(v.id);
    await registerAdjustment(panel, { quantity: '-1' });

    await expect(panel.getByRole('alert')).toHaveText('La variante ya no existe: se eliminó. La lista se actualizó.');
    await expect(page.locator('tbody tr').filter({ hasText: v.sku })).toHaveCount(0);
    await expect(page.locator('tbody tr').filter({ hasText: other.sku })).toBeVisible();
  });
});
