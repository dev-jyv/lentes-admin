// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, registerAdjustment } from '../../support/ops';

test.describe('Ajuste desde Variantes', () => {
  test('Ajustar desde la tabla de variantes', async ({ page, ops }) => {
    const product = await ops.product('Variantes');
    const v = await ops.variant(product, { stock: 4 });
    const onDemand = await ops.variant(product, { on_demand: true });

    await page.goto(`/productos/${product.id}/variantes`);
    await expect(page.getByRole('heading', { level: 1, name: 'Variantes' })).toBeVisible({ timeout: 20_000 });
    const row = page.locator('tbody tr').filter({ hasText: v.sku });
    const odRow = page.locator('tbody tr').filter({ hasText: onDemand.sku });
    await expect(row).toBeVisible();

    // La variante bajo pedido no maneja existencia: no se ajusta.
    await expect(odRow.getByText('Bajo pedido', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: `Ajustar existencia de ${onDemand.sku}` })).toHaveCount(0);

    const adjust = page.getByRole('button', { name: `Ajustar existencia de ${v.sku}` });
    await adjust.click();
    const panel = adjustPanel(page, v.sku);
    const title = panel.getByRole('heading', { level: 2 });
    await expect(title).toHaveText(`Ajustar existencia · ${v.sku} (hay 4)`);
    await expect(title).toBeFocused();

    await registerAdjustment(panel, { quantity: '6', reason: 'Corrección por conteo', note: 'E2E-OPS conteo' });
    await expect(panel.getByRole('status')).toHaveText('Listo. Existencia: 10.');
    await expect(title).toHaveText(`Ajustar existencia · ${v.sku} (hay 10)`);
    await expect(row.locator('td[data-label="Existencia"]')).toHaveText(/^\s*10\s*Ajustar\s*$/);

    await panel.getByRole('button', { name: 'Ver historial' }).click();
    const first = panel.getByRole('table').locator('tbody tr').first();
    await expect(first.getByRole('cell').nth(1)).toHaveText('+6');
    await expect(first.getByRole('cell').nth(2)).toHaveText('10');
    await expect(first.getByRole('cell').nth(3)).toHaveText('Corrección por conteo · E2E-OPS conteo');

    // "Cerrar" devuelve el foco al botón de la fila.
    await panel.getByRole('button', { name: 'Cerrar' }).click();
    await expect(panel).toHaveCount(0);
    await expect(adjust).toBeFocused();
    expect((await ops.getVariant(v.id))?.stock).toBe(10);
  });
});
