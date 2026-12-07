// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, gotoInventario, registerAdjustment, stockRow } from '../support/ops';

test.describe('Inventario', () => {
  test('Registrar una salida y ver el historial', async ({ page, ops }) => {
    const product = await ops.product();
    const v = await ops.variant(product, { stock: 2 });
    await gotoInventario(page, 2);

    await stockRow(page, v.sku).getByRole('button', { name: 'Ajustar' }).click();
    const panel = adjustPanel(page, v.sku);
    await registerAdjustment(panel, { quantity: '-1', reason: 'Merma o daño', note: 'E2E-OPS caja dañada' });

    await expect(panel.getByRole('status')).toHaveText('Listo. Existencia: 1.');
    const row = stockRow(page, v.sku);
    await expect(row.getByRole('cell').nth(2)).toHaveText('1');
    await expect(row.getByRole('cell').nth(4)).toHaveText('1');

    // Historial: el ajuste nuevo primero, después el alta de la variante.
    await panel.getByRole('button', { name: 'Ver historial' }).click();
    const history = panel.getByRole('table');
    await expect(history.getByRole('columnheader')).toHaveText(['Fecha', 'Cambio', 'Quedó', 'Motivo', 'Quién']);
    const rows = history.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).getByRole('cell').nth(1)).toHaveText('-1');
    await expect(rows.nth(0).getByRole('cell').nth(2)).toHaveText('1');
    await expect(rows.nth(0).getByRole('cell').nth(3)).toHaveText('Merma o daño · E2E-OPS caja dañada');
    await expect(rows.nth(0).getByRole('cell').nth(4)).toHaveText(process.env.APP_USER!);
    await expect(rows.nth(1).getByRole('cell').nth(1)).toHaveText('+2');
    await expect(rows.nth(1).getByRole('cell').nth(2)).toHaveText('2');
    await expect(rows.nth(1).getByRole('cell').nth(3)).toContainText('Alta de la variante');

    // Con el historial abierto, un ajuste nuevo aparece arriba.
    await registerAdjustment(panel, { quantity: '1', reason: 'Devolución' });
    await expect(panel.getByRole('status')).toHaveText('Listo. Existencia: 2.');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).getByRole('cell').nth(1)).toHaveText('+1');
    await expect(rows.nth(0).getByRole('cell').nth(3)).toHaveText('Devolución');

    await panel.getByRole('button', { name: 'Ocultar historial' }).click();
    await expect(history).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Ver historial' })).toBeVisible();
  });
});
