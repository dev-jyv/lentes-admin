// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, rowBySwitch, expectCreatedOnly, notice } from '../support/crud';

test.describe('Micas — Paquetes', () => {
  test('Crear un paquete por su ruta; al guardar vuelve a la pestaña de paquetes con «Creado por»', async ({ page, crud }) => {
    const name = `${PREFIX}Paquete UI ${stamp()}`;
    const slug = name.toLowerCase().replace(/\s+/g, '-');

    // 1. Micas → "Nuevo paquete".
    await open(page, '/micas');
    await expect(page.getByRole('button', { name: 'Necesidades visuales' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Nuevo paquete' }).click();
    await expect(page).toHaveURL(/\/micas\/paquetes\/nuevo$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo paquete' })).toBeVisible();

    // 2. Datos (se guarda inactivo para no ofrecerlo en la tienda).
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug' })).toHaveValue(slug);
    await form.getByRole('combobox', { name: 'Tipo de visión' }).selectOption('progressive');
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('1299.90');
    await form.getByRole('textbox', { name: 'Etiqueta (opcional, máx. 24)' }).fill('E2E');
    await form.getByRole('checkbox', { name: 'Activo (a la venta)' }).uncheck();
    const post = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/lens-packages');
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await post).postDataJSON()).toMatchObject({ name, slug, vision_type: 'progressive', price_cents: 129990, badge: 'E2E', active: false });

    // Esperado: vuelve a /micas?pestana=paquetes con esa pestaña, el aviso y la fila.
    await expect(page).toHaveURL(/\/micas\?pestana=paquetes$/);
    await expect(page.getByRole('button', { name: 'Necesidades visuales' })).toHaveAttribute('aria-pressed', 'true');
    await expect(notice(page)).toHaveText(`Se guardó «${name}».`);
    const row = rowBySwitch(page, `Activo: ${name}`);
    await expect(row).toContainText('Visión progresiva · Con receta');
    await expect(row).toContainText('$1,299.90');
    await expect(row.getByRole('switch')).not.toBeChecked();
    await expectCreatedOnly(row);
    void crud;
  });
});
