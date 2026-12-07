// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, gotoInventario, registerAdjustment, stockRow } from '../support/ops';

test.describe('Inventario', () => {
  test('Registrar una entrada', async ({ page, ops }) => {
    const product = await ops.product();
    const v = await ops.variant(product, { stock: 0 });
    await gotoInventario(page, 2);

    await stockRow(page, v.sku).getByRole('button', { name: 'Ajustar' }).click();

    // El panel abre arriba de la lista con el foco en su título.
    const panel = adjustPanel(page, v.sku);
    const title = panel.getByRole('heading', { level: 2 });
    await expect(title).toHaveText(`Ajustar existencia · ${v.sku} (hay 0)`);
    await expect(title).toBeFocused();
    await expect(panel.getByRole('combobox', { name: 'Motivo' })).toHaveValue('receipt');
    await expect(panel.getByRole('combobox', { name: 'Motivo' }).getByRole('option')).toHaveText([
      'Recepción de mercancía', 'Corrección por conteo', 'Merma o daño', 'Devolución', 'Otro (explicar en la nota)',
    ]);

    await registerAdjustment(panel, { quantity: '3', reason: 'Recepción de mercancía', note: 'E2E-OPS entrada' });

    await expect(panel.getByRole('status')).toHaveText('Listo. Existencia: 3.');
    await expect(title).toHaveText(`Ajustar existencia · ${v.sku} (hay 3)`);
    await expect(panel.getByRole('spinbutton', { name: 'Cantidad (+ suma, − resta)' })).toHaveValue('');
    await expect(panel.getByRole('textbox', { name: /^Nota/ })).toHaveValue('');
    // Repuesta por encima del umbral (3 > 2): sale de la lista, pero el panel sigue abierto.
    await expect(stockRow(page, v.sku)).toHaveCount(0);
    await expect(panel).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    // En la API: existencia 3 y el ajuste registrado.
    expect((await ops.getVariant(v.id))?.stock).toBe(3);
    const [last] = await ops.history(v.id);
    expect(last).toMatchObject({ delta: 3, reason: 'receipt', note: 'E2E-OPS entrada', stock_after: 3 });
  });
});
