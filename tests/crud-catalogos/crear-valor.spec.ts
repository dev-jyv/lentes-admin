// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, rowBySwitch, expectCreatedOnly, notice } from '../support/crud';

test.describe('Catálogos', () => {
  test('Crear un valor por su ruta; vuelve al mismo catálogo con «Creado por»', async ({ page, crud }) => {
    const label = `${PREFIX}Mat ${stamp()}`;
    const code = label.toLowerCase().replace(/[-\s]+/g, '_');

    // 1. Catálogos → "Material del armazón" → "Nuevo valor".
    await open(page, '/catalogos');
    await page.getByRole('button', { name: 'Material del armazón' }).click();
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_material$/);
    await page.getByRole('link', { name: 'Nuevo valor' }).click();
    await expect(page).toHaveURL(/\/catalogos\/frame_material\/nuevo$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo valor · Material del armazón' })).toBeVisible();

    // 2. Etiqueta: el código se genera solo.
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Etiqueta (máx. 40)' }).fill(label);
    await expect(form.getByRole('textbox', { name: 'Código' })).toHaveValue(code);
    await expect(form.getByRole('textbox', { name: 'Muestra de color' })).toHaveCount(0);
    const post = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/catalogs/frame_material/values');
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await post).postDataJSON()).toEqual({ label, code });

    // Esperado: vuelve a /catalogos?catalogo=frame_material con ese catálogo elegido, el aviso y la fila.
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_material$/);
    await expect(page.getByRole('button', { name: 'Material del armazón' })).toHaveAttribute('aria-pressed', 'true');
    await expect(notice(page)).toHaveText(`Se guardó «${label}».`);
    const row = rowBySwitch(page, `Activo: ${label}`);
    await expect(row).toContainText(code);
    await expect(row.locator('td[data-label="Productos"]')).toHaveText('0');
    await expect(row.getByRole('button', { name: `Eliminar ${label}` })).toBeVisible();
    await expectCreatedOnly(row);
    void crud;
  });
});
