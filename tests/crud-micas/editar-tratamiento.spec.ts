// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, PREFIX, stamp, adminEmail, rowBySwitch, expectCreatedOnly, expectModified, notice } from '../support/crud';

test.describe('Micas — Tratamientos', () => {
  test('Editar un tratamiento por su ruta (con recarga directa); vuelve a la pestaña Tratamientos con «Modificado por»', async ({ page, crud }) => {
    const tr = await crud.treatment();

    // La pestaña se abre directo con ?pestana=tratamientos.
    await open(page, '/micas?pestana=tratamientos');
    await expect(page.getByRole('button', { name: 'Tratamientos' })).toHaveAttribute('aria-pressed', 'true');
    const row = rowBySwitch(page, `Activo: ${tr.name}`);
    await expectCreatedOnly(row);

    // 1. "Editar" y recarga directa.
    await row.getByRole('link', { name: 'Editar' }).click();
    await expect(page).toHaveURL(new RegExp(`/micas/tratamientos/${tr.id}/editar$`));
    await reload(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar tratamiento' })).toBeVisible();
    const form = page.locator('form');
    await expect(form.getByRole('textbox', { name: 'Nombre (máx. 60)' })).toHaveValue(tr.name, { timeout: 20_000 });
    await expect(form.getByRole('group', { name: 'Aplica a' }).getByRole('checkbox', { name: 'Visión sencilla' })).toBeChecked();
    await expect(page.getByText(`Creado por ${adminEmail()} el`)).toBeVisible();

    // "Cancelar" vuelve a la pestaña Tratamientos sin guardar.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/micas\?pestana=tratamientos$/);
    await expect(page.getByRole('button', { name: 'Tratamientos' })).toHaveAttribute('aria-pressed', 'true');

    // 2. Editar de nuevo, cambiar nombre y aplicar también a "Sin graduación".
    await rowBySwitch(page, `Activo: ${tr.name}`).getByRole('link', { name: 'Editar' }).click();
    const nuevo = `${PREFIX}Trat editado ${stamp()}`;
    await form.getByRole('textbox', { name: 'Nombre (máx. 60)' }).fill(nuevo);
    await form.getByRole('group', { name: 'Aplica a' }).getByRole('checkbox', { name: 'Sin graduación' }).check();
    const put = page.waitForRequest((r) => r.method() === 'PUT' && new URL(r.url()).pathname === `/v1/admin/lens-treatments/${tr.id}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await put).postDataJSON()).toMatchObject({ name: nuevo, slug: tr.slug, vision_types: ['none', 'single_vision'] });

    // Esperado: pestaña Tratamientos, aviso y «Modificado por».
    await expect(page).toHaveURL(/\/micas\?pestana=tratamientos$/);
    await expect(page.getByRole('button', { name: 'Tratamientos' })).toHaveAttribute('aria-pressed', 'true');
    await expect(notice(page)).toHaveText(`Se guardó «${nuevo}».`);
    await expectModified(rowBySwitch(page, `Activo: ${nuevo}`));
    await open(page, `/micas/tratamientos/${tr.id}/editar`);
    await expect(page.getByText(`Modificado por ${adminEmail()} el`)).toBeVisible({ timeout: 20_000 });
  });
});
