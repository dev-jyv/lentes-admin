// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, PREFIX, stamp, rowBySwitch, expectCreatedOnly, notice } from '../support/crud';

test.describe('Marcas', () => {
  test('Crear una marca por su ruta y verla en la lista con «Creado por»', async ({ page, crud }) => {
    const name = `${PREFIX}Marca UI ${stamp()}`;
    const slug = name.toLowerCase().replace(/\s+/g, '-');

    // 1. Lista → "Nueva marca" abre /marcas/nueva.
    await open(page, '/marcas');
    await page.getByRole('link', { name: 'Nueva marca' }).click();
    await expect(page).toHaveURL(/\/marcas\/nueva$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nueva marca' })).toBeVisible();

    // 2. Nombre: el slug se llena solo.
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(slug);

    // 3. Guardar.
    const created = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/brands');
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await created).status()).toBe(201);

    // Esperado: vuelve a /marcas, anuncia el guardado y la fila muestra slug, activa y «Creado por».
    await expect(page).toHaveURL(/\/marcas$/);
    await expect(notice(page)).toHaveText(`Se guardó «${name}».`);
    const row = rowBySwitch(page, `Activa: ${name}`);
    await expect(row).toBeVisible();
    await expect(row).toContainText(slug);
    await expect(row.getByRole('switch')).toBeChecked();
    await expectCreatedOnly(row);

    // Al recargar sigue ahí.
    await reload(page);
    await expect(rowBySwitch(page, `Activa: ${name}`)).toBeVisible({ timeout: 20_000 });
    void crud; // el fixture la elimina al terminar
  });
});
