// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, PREFIX, stamp, adminEmail, rowBySwitch, expectCreatedOnly, expectModified, notice } from '../support/crud';

test.describe('Banners del home', () => {
  test('Editar un banner por su ruta (con recarga directa) y ver «Modificado por»', async ({ page, crud }) => {
    const banner = await crud.banner();

    await open(page, '/home');
    const row = rowBySwitch(page, `Activo: ${banner.title}`);
    await expectCreatedOnly(row);

    // 1. "Editar {título}" abre su ruta.
    await row.getByRole('link', { name: `Editar ${banner.title}` }).click();
    await expect(page).toHaveURL(new RegExp(`/home/banners/${banner.id}/editar$`));

    // 2. Recarga directa.
    await reload(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar banner' })).toBeVisible();
    const form = page.locator('form');
    const titulo = form.getByRole('textbox', { name: 'Título (máx. 90)' });
    await expect(titulo).toHaveValue(banner.title, { timeout: 20_000 });
    await expect(form.getByRole('combobox', { name: 'Ubicación' })).toHaveValue('promo_bar');
    await expect(page.getByText(`Creado por ${adminEmail()} el`)).toBeVisible();

    // 3. Cambiar el título y guardar.
    const nuevo = `${PREFIX}Promo editada ${stamp()}`;
    await titulo.fill(nuevo);
    const put = page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === `/v1/admin/home/banners/${banner.id}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await put).status()).toBe(200);

    // Esperado.
    await expect(page).toHaveURL(/\/home$/);
    await expect(notice(page)).toHaveText(`Se guardó «${nuevo}».`);
    await expectModified(rowBySwitch(page, `Activo: ${nuevo}`));
    await open(page, `/home/banners/${banner.id}/editar`);
    await expect(page.getByText(`Modificado por ${adminEmail()} el`)).toBeVisible({ timeout: 20_000 });
  });
});
