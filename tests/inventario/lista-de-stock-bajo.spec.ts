// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, gotoInventario, stockRow } from '../support/ops';

test.describe('Inventario', () => {
  test('Lista de stock bajo con datos reales', async ({ page, ops }) => {
    const product = await ops.product();
    const a = await ops.variant(product, { stock: 0 });
    const b = await ops.variant(product, { stock: 2 });

    await gotoInventario(page);
    await expect(page.getByText('Variantes activas con existencia disponible (stock − apartado) igual o menor al umbral.')).toBeVisible();
    await expect(page.getByRole('spinbutton', { name: 'Umbral' })).toHaveValue('5');
    await expect(page.getByRole('columnheader')).toHaveText(['Producto', 'SKU', 'Existencia', 'Apartado', 'Disponible', 'Ajustar']);

    // Variante A (existencia 0): producto · marca, SKU, 0 / 0 / 0.
    const rowA = stockRow(page, a.sku);
    await expect(rowA).toHaveCount(1);
    await expect(rowA.getByRole('cell').nth(0)).toHaveText(`${product.name} · ${product.brand.name}`);
    await expect(rowA.getByRole('cell').nth(2)).toHaveText('0');
    await expect(rowA.getByRole('cell').nth(3)).toHaveText('0');
    await expect(rowA.getByRole('cell').nth(4)).toHaveText('0');
    await expect(rowA.getByRole('button', { name: 'Ajustar' })).toBeVisible();

    // Umbral 1: A sí, B (disponible 2) no.
    await gotoInventario(page, 1);
    await expect(stockRow(page, a.sku)).toHaveCount(1);
    await expect(stockRow(page, b.sku)).toHaveCount(0);

    // Umbral 2: ambas.
    await gotoInventario(page, 2);
    const rowB = stockRow(page, b.sku);
    await expect(rowB).toHaveCount(1);
    await expect(rowB.getByRole('cell').nth(2)).toHaveText('2');
    await expect(rowB.getByRole('cell').nth(3)).toHaveText('0');
    await expect(rowB.getByRole('cell').nth(4)).toHaveText('2');
    await expect(stockRow(page, a.sku)).toHaveCount(1);

    // Umbral 0: toda fila tiene disponible <= 0 y B ya no aparece.
    await gotoInventario(page, 0);
    await expect(stockRow(page, a.sku)).toHaveCount(1);
    await expect(stockRow(page, b.sku)).toHaveCount(0);
    const available = await page.locator('tbody tr td:nth-child(5)').allTextContents();
    expect(available.length).toBeGreaterThan(0);
    expect(available.map((t) => Number(t.trim())).every((n) => n <= 0)).toBe(true);

    // "Variantes" lleva a las variantes del producto.
    await stockRow(page, a.sku).getByRole('link', { name: 'Variantes' }).click();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/variantes$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Variantes' })).toBeVisible();
    await expect(page.getByText(a.sku, { exact: true })).toBeVisible();
  });
});
