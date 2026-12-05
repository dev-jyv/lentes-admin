// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, rowBySwitch } from '../support/crud';

test.describe('Catálogos', () => {
  test('El catálogo elegido se conserva en ?catalogo= al recargar y al volver del formulario', async ({ page, crud }) => {
    const value = await crud.catalogValue('frame_color', { swatch: '#336699' });

    // 1. Sin parámetro abre "Forma"; elegir "Color" lo deja en la URL.
    await open(page, '/catalogos');
    await expect(page.getByRole('button', { name: 'Forma' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Color', exact: true }).click();
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_color$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Color' })).toBeVisible();

    // 2. Recargar conserva el catálogo.
    await reload(page);
    await expect(page.getByRole('button', { name: 'Color', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const row = rowBySwitch(page, `Activo: ${value.label}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    // 3. Editar y "Cancelar" vuelve al mismo catálogo.
    await row.getByRole('link', { name: `Editar ${value.label}` }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Editar valor · Color' })).toBeVisible();
    await expect(page.locator('form').getByRole('textbox', { name: 'Muestra de color' })).toHaveValue('#336699', { timeout: 20_000 });
    await page.locator('form').getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_color$/);
    await expect(page.getByRole('button', { name: 'Color', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // 4. "Nuevo valor" y "← Catálogos" también vuelven a él.
    await page.getByRole('link', { name: 'Nuevo valor' }).click();
    await expect(page).toHaveURL(/\/catalogos\/frame_color\/nuevo$/);
    await page.getByRole('link', { name: '← Catálogos' }).click();
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_color$/);
    await expect(page.getByRole('button', { name: 'Color', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // 5. Cambiar de catálogo desde ahí actualiza la URL.
    await page.getByRole('button', { name: 'Talla' }).click();
    await expect(page).toHaveURL(/\/catalogos\?catalogo=frame_size$/);
  });
});
