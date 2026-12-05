// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, rowBySwitch, expectCreatedOnly, notice } from '../support/crud';

test.describe('Banners del home', () => {
  test('Crear un banner (barra promocional) por su ruta y verlo con «Creado por»', async ({ page, crud }) => {
    const title = `${PREFIX}Promo UI ${stamp()}`;

    // 1. Home → "Nuevo banner".
    await open(page, '/home');
    await page.getByRole('link', { name: 'Nuevo banner' }).click();
    await expect(page).toHaveURL(/\/home\/banners\/nuevo$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo banner' })).toBeVisible();

    // 2. Barra promocional (la ubicación por defecto), título y enlace; se guarda inactivo para no asomarse en la tienda.
    const form = page.locator('form');
    await expect(form.getByRole('combobox', { name: 'Ubicación' })).toHaveValue('promo_bar');
    await form.getByRole('textbox', { name: 'Título (máx. 90)' }).fill(title);
    await form.getByRole('textbox', { name: 'Texto del enlace (opcional)' }).fill('Ver más');
    await form.getByRole('textbox', { name: 'Ruta interna (opcional)' }).fill('/armazones');
    await form.getByRole('checkbox', { name: 'Activo' }).uncheck();

    const post = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/home/banners');
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await post).postDataJSON()).toMatchObject({ placement: 'promo_bar', title, cta_label: 'Ver más', cta_href: '/armazones', active: false });

    // Esperado: vuelve a /home con el aviso y la fila en "Barra promocional" con «Creado por».
    await expect(page).toHaveURL(/\/home$/);
    await expect(notice(page)).toHaveText(`Se guardó «${title}».`);
    const section = page.getByRole('region', { name: 'Barra promocional' });
    const row = rowBySwitch(page, `Activo: ${title}`);
    await expect(section.locator('tbody tr').filter({ hasText: title })).toBeVisible();
    await expect(row.getByRole('switch')).not.toBeChecked();
    await expectCreatedOnly(row);
    void crud;
  });
});
