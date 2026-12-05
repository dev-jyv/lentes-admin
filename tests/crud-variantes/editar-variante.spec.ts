// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, adminEmail, rowBySwitch, expectCreatedOnly, expectModified, notice } from '../support/crud';

test.describe('Variantes', () => {
  test('Editar una variante por su ruta (con recarga directa) y ver «Modificado por»', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const variant = await crud.variant(product, { price_cents: 25000 });

    await open(page, `/productos/${product.id}/variantes`);
    const row = rowBySwitch(page, `Activa: ${variant.sku}`);
    await expectCreatedOnly(row);

    // 1. "Editar {sku}" abre su ruta.
    await row.getByRole('link', { name: `Editar ${variant.sku}` }).click();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/variantes/${variant.id}/editar`));

    // 2. Recarga directa: se vuelve a pintar con la variante; la existencia solo cambia con "Ajustar".
    await reload(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar variante' })).toBeVisible();
    const form = page.locator('form');
    await expect(form.getByRole('textbox', { name: 'SKU' })).toHaveValue(variant.sku, { timeout: 20_000 });
    await expect(form.getByRole('spinbutton', { name: 'Precio (MXN)' })).toHaveValue('250');
    await expect(form.getByRole('spinbutton', { name: 'Existencia' })).toBeDisabled();
    await expect(page.getByText(`Creado por ${adminEmail()} el`)).toBeVisible();

    // 3. Cambiar el precio y guardar.
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('199.90');
    const put = page.waitForRequest((r) => r.method() === 'PUT' && new URL(r.url()).pathname === `/v1/admin/variants/${variant.id}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await put).postDataJSON()).toMatchObject({ sku: variant.sku, price_cents: 19990 });

    // Esperado: vuelve a la lista con el aviso, el precio nuevo y «Modificado por».
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/variantes\\?categoria=contact_lens$`));
    await expect(notice(page)).toHaveText(`Se guardó «${variant.sku}».`);
    await expect(row).toContainText('$199.90');
    await expectModified(row);

    // El formulario también lo muestra.
    await open(page, `/productos/${product.id}/variantes/${variant.id}/editar`);
    await expect(page.getByText(`Modificado por ${adminEmail()} el`)).toBeVisible({ timeout: 20_000 });
  });
});
