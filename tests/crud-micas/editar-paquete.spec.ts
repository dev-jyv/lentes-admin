// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, PREFIX, stamp, adminEmail, rowBySwitch, expectCreatedOnly, expectModified, notice } from '../support/crud';

test.describe('Micas — Paquetes', () => {
  test('Editar un paquete por su ruta (con recarga directa) y ver «Modificado por»', async ({ page, crud }) => {
    const pkg = await crud.lensPackage();

    await open(page, '/micas');
    const row = rowBySwitch(page, `Activo: ${pkg.name}`);
    await expectCreatedOnly(row);

    // 1. "Editar" abre su ruta; recarga directa.
    await row.getByRole('link', { name: 'Editar' }).click();
    await expect(page).toHaveURL(new RegExp(`/micas/paquetes/${pkg.id}/editar$`));
    await reload(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar paquete' })).toBeVisible();
    const form = page.locator('form');
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(pkg.name, { timeout: 20_000 });
    await expect(form.getByRole('textbox', { name: 'Slug' })).toHaveValue(pkg.slug);
    await expect(form.getByRole('spinbutton', { name: 'Precio (MXN)' })).toHaveValue('499');
    await expect(page.getByText(`Creado por ${adminEmail()} el`)).toBeVisible();

    // 2. Cambiar nombre y precio.
    const nuevo = `${PREFIX}Paquete editado ${stamp()}`;
    await form.getByRole('textbox', { name: 'Nombre' }).fill(nuevo);
    await expect(form.getByRole('textbox', { name: 'Slug' })).toHaveValue(pkg.slug);
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('550');
    const put = page.waitForRequest((r) => r.method() === 'PUT' && new URL(r.url()).pathname === `/v1/admin/lens-packages/${pkg.id}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await put).postDataJSON()).toMatchObject({ name: nuevo, slug: pkg.slug, price_cents: 55000 });

    // Esperado: vuelve a la pestaña de paquetes con «Modificado por».
    await expect(page).toHaveURL(/\/micas\?pestana=paquetes$/);
    await expect(notice(page)).toHaveText(`Se guardó «${nuevo}».`);
    const editada = rowBySwitch(page, `Activo: ${nuevo}`);
    await expect(editada).toContainText('$550.00');
    await expectModified(editada);
    await open(page, `/micas/paquetes/${pkg.id}/editar`);
    await expect(page.getByText(`Modificado por ${adminEmail()} el`)).toBeVisible({ timeout: 20_000 });

    // "Cancelar" y "← Micas" también vuelven a la pestaña de paquetes.
    await page.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/micas\?pestana=paquetes$/);
  });
});
