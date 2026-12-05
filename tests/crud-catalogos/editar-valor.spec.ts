// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, PREFIX, stamp, adminEmail, rowBySwitch, expectCreatedOnly, expectModified, notice } from '../support/crud';

test.describe('Catálogos', () => {
  test('Editar un valor por su ruta (con recarga directa): el código no cambia y se ve «Modificado por»', async ({ page, crud }) => {
    const value = await crud.catalogValue('frame_size');

    await open(page, '/catalogos?catalogo=frame_size');
    await expect(page.getByRole('button', { name: 'Talla', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const row = rowBySwitch(page, `Activo: ${value.label}`);
    await expectCreatedOnly(row);

    // 1. "Editar {etiqueta}" y recarga directa.
    await row.getByRole('link', { name: `Editar ${value.label}` }).click();
    await expect(page).toHaveURL(new RegExp(`/catalogos/frame_size/${value.code}/editar$`));
    await reload(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar valor · Talla' })).toBeVisible();
    const form = page.locator('form');
    await expect(form.getByRole('textbox', { name: 'Etiqueta (máx. 40)' })).toHaveValue(value.label, { timeout: 20_000 });
    const codigo = form.getByRole('textbox', { name: 'Código' });
    await expect(codigo).toHaveValue(value.code);
    await expect(codigo).not.toBeEditable();
    await expect(codigo).toHaveAccessibleDescription('El código no cambia después de creado.');
    await expect(page.getByText(`Creado por ${adminEmail()} el`)).toBeVisible();

    // 2. Nueva etiqueta y guardar: solo viaja la etiqueta.
    const nuevo = `${PREFIX}Talla ${stamp()}`;
    await form.getByRole('textbox', { name: 'Etiqueta (máx. 40)' }).fill(nuevo);
    await expect(codigo).toHaveValue(value.code);
    const patch = page.waitForRequest((r) => r.method() === 'PATCH' && new URL(r.url()).pathname === `/v1/admin/catalogs/frame_size/values/${value.code}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await patch).postDataJSON()).toEqual({ label: nuevo });

    // Esperado: vuelve con ?catalogo=frame_size, aviso y «Modificado por».
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_size$/);
    await expect(page.getByRole('button', { name: 'Talla', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(notice(page)).toHaveText(`Se guardó «${nuevo}».`);
    await expectModified(rowBySwitch(page, `Activo: ${nuevo}`));
    await open(page, `/catalogos/frame_size/${value.code}/editar`);
    await expect(page.getByText(`Modificado por ${adminEmail()} el`)).toBeVisible({ timeout: 20_000 });
  });
});
