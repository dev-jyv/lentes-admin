// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, rowBySwitch, expectCreatedOnly, notice } from '../support/crud';

test.describe('Variantes', () => {
  test('Crear una variante por su ruta y verla en la lista con «Creado por»', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const sku = `${PREFIX}SKU-${stamp()}`;

    // 1. Lista de variantes del producto → "Nueva variante".
    await open(page, `/productos/${product.id}/variantes`);
    await expect(page.getByText(`${product.name} · ${product.brand.name}`)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Este producto aún no tiene variantes.')).toBeVisible();
    await page.getByRole('link', { name: 'Nueva variante' }).click();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/variantes/nueva\\?categoria=contact_lens$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Nueva variante' })).toBeVisible();

    // 2. Graduación y venta.
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'SKU' }).fill(sku);
    await form.getByRole('spinbutton', { name: 'Esfera' }).fill('-1.25');
    await form.getByRole('spinbutton', { name: 'Curva base' }).fill('8.6');
    await form.getByRole('spinbutton', { name: 'Diámetro' }).fill('14.2');
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('349.50');
    await form.getByRole('spinbutton', { name: 'Existencia' }).fill('4');

    // 3. Guardar: el precio viaja en centavos.
    const post = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/variants');
    await form.getByRole('button', { name: 'Guardar' }).click();
    const body = (await post).postDataJSON();
    expect(body).toMatchObject({ product_id: product.id, sku, sphere: -1.25, base_curve: 8.6, diameter: 14.2, price_cents: 34950, stock: 4, active: true });

    // Esperado: vuelve a la lista del producto, anuncia y muestra la fila con «Creado por».
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/variantes\\?categoria=contact_lens$`));
    await expect(notice(page)).toHaveText(`Se guardó «${sku}».`);
    const row = rowBySwitch(page, `Activa: ${sku}`);
    await expect(row).toContainText('$349.50');
    await expect(row).toContainText('4');
    await expect(row.getByRole('switch')).toBeChecked();
    await expectCreatedOnly(row);
  });
});
