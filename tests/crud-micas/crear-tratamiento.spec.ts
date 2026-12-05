// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, rowBySwitch, expectCreatedOnly, notice } from '../support/crud';

test.describe('Micas — Tratamientos', () => {
  test('Crear un tratamiento por su ruta; al guardar vuelve a la pestaña Tratamientos con «Creado por»', async ({ page, crud }) => {
    const name = `${PREFIX}Trat UI ${stamp()}`;
    const slug = name.toLowerCase().replace(/\s+/g, '-');

    // 1. Micas → pestaña "Tratamientos" → "Nuevo tratamiento".
    await open(page, '/micas');
    await page.getByRole('button', { name: 'Tratamientos' }).click();
    await expect(page.getByRole('button', { name: 'Tratamientos' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Nuevo tratamiento' }).click();
    await expect(page).toHaveURL(/\/micas\/tratamientos\/nuevo$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo tratamiento' })).toBeVisible();

    // 2. Datos (inactivo, para no ofrecerlo en la tienda).
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Nombre (máx. 60)' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug' })).toHaveValue(slug);
    await form.getByRole('combobox', { name: 'Ícono' }).selectOption('blue_light');
    await form.getByRole('spinbutton', { name: 'Precio extra (MXN)' }).fill('299');
    const aplica = form.getByRole('group', { name: 'Aplica a' });
    await aplica.getByRole('checkbox', { name: 'Visión sencilla' }).check();
    await aplica.getByRole('checkbox', { name: 'Visión progresiva' }).check();
    await form.getByRole('checkbox', { name: 'Activo (a la venta)' }).uncheck();
    const post = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/lens-treatments');
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await post).postDataJSON()).toMatchObject({
      name, slug, icon: 'blue_light', price_cents: 29900, vision_types: ['single_vision', 'progressive'], active: false,
    });

    // Esperado: vuelve a /micas?pestana=tratamientos con esa pestaña elegida, el aviso y la fila.
    await expect(page).toHaveURL(/\/micas\?pestana=tratamientos$/);
    await expect(page.getByRole('button', { name: 'Tratamientos' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Tratamientos' })).toBeVisible();
    await expect(notice(page)).toHaveText(`Se guardó «${name}».`);
    const row = rowBySwitch(page, `Activo: ${name}`);
    await expect(row).toContainText('Luz azul · Visión sencilla, Visión progresiva');
    await expect(row).toContainText('$299.00');
    await expectCreatedOnly(row);
    void crud;
  });
});
