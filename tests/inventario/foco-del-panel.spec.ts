// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, gotoInventario, stockRow } from '../support/ops';

test.describe('Inventario', () => {
  test('Foco del panel de ajuste', async ({ page, ops }) => {
    const product = await ops.product();
    const a = await ops.variant(product, { stock: 0 });
    const b = await ops.variant(product, { stock: 1 });
    await gotoInventario(page, 2);

    // Con teclado: Enter en "Ajustar" abre el panel y el foco va a su título.
    const adjustA = stockRow(page, a.sku).getByRole('button', { name: 'Ajustar' });
    await adjustA.focus();
    await page.keyboard.press('Enter');
    const panelA = adjustPanel(page, a.sku);
    await expect(panelA.getByRole('heading', { level: 2 })).toBeFocused();

    // "Cerrar" quita el panel y devuelve el foco al "Ajustar" que lo abrió.
    await panelA.getByRole('button', { name: 'Cerrar' }).click();
    await expect(panelA).toHaveCount(0);
    await expect(adjustA).toBeFocused();

    // Abrir con clic otra fila: el panel cambia a esa variante, con el foco en su título.
    const adjustB = stockRow(page, b.sku).getByRole('button', { name: 'Ajustar' });
    await adjustB.click();
    const panelB = adjustPanel(page, b.sku);
    await expect(panelB.getByRole('heading', { level: 2 })).toHaveText(`Ajustar existencia · ${b.sku} (hay 1)`);
    await expect(panelB.getByRole('heading', { level: 2 })).toBeFocused();
    await panelB.getByRole('button', { name: 'Cerrar' }).focus();
    await page.keyboard.press('Enter');
    await expect(panelB).toHaveCount(0);
    await expect(adjustB).toBeFocused();
  });
});
