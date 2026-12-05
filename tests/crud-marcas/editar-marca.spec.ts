// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, PREFIX, stamp, adminEmail, rowBySwitch, expectCreatedOnly, expectModified, notice } from '../support/crud';

test.describe('Marcas', () => {
  test('Editar una marca por su ruta (con recarga directa) y ver «Modificado por»', async ({ page, crud }) => {
    const brand = await crud.brand();

    await open(page, '/marcas');
    const row = rowBySwitch(page, `Activa: ${brand.name}`);
    await expectCreatedOnly(row);

    // 1. "Editar" en su fila abre /marcas/:id/editar.
    await row.getByRole('link', { name: 'Editar' }).click();
    await expect(page).toHaveURL(new RegExp(`/marcas/${brand.id}/editar$`));

    // 2. Recarga directa: el formulario se vuelve a pintar con la marca y su auditoría.
    await reload(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar marca' })).toBeVisible();
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    await expect(nombre).toHaveValue(brand.name, { timeout: 20_000 });
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(brand.slug);
    await expect(page.getByText(`Creado por ${adminEmail()} el`)).toBeVisible();

    // 3. Cambiar el nombre: al editar, el slug no se regenera.
    const nuevo = `${PREFIX}Marca editada ${stamp()}`;
    await nombre.fill(nuevo);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(brand.slug);
    const put = page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === `/v1/admin/brands/${brand.id}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await put).status()).toBe(200);

    // Esperado: vuelve a la lista, anuncia y la fila muestra «Modificado por».
    await expect(page).toHaveURL(/\/marcas$/);
    await expect(notice(page)).toHaveText(`Se guardó «${nuevo}».`);
    const editada = rowBySwitch(page, `Activa: ${nuevo}`);
    await expectModified(editada);
    await expect(rowBySwitch(page, `Activa: ${brand.name}`)).toHaveCount(0);

    // Y el formulario lo dice también.
    await open(page, `/marcas/${brand.id}/editar`);
    await expect(page.getByText(`Modificado por ${adminEmail()} el`)).toBeVisible({ timeout: 20_000 });
  });
});
