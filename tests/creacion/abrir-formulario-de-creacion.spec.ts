// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Abrir formulario de creación', async ({ page }) => {
    await gotoProductos(page);

    // 1. Pulsar el enlace "Nuevo producto": abre su propia ruta.
    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page).toHaveURL(/\/productos\/nuevo$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();

    const form = page.locator('form');
    await expect(form.getByRole('combobox', { name: 'Categoría' })).toHaveValue(/contact/);
    await expect(form.getByRole('combobox', { name: 'Categoría' }).locator('option:checked')).toHaveText('Lente de contacto');
    await expect(form.getByRole('combobox', { name: 'Categoría' })).toBeEnabled();
    await expect(form.getByRole('combobox', { name: 'Marca' }).locator('option:checked')).toHaveText('Elegir…');
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue('');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue('');
    await expect(form.getByRole('spinbutton', { name: 'Piezas por caja' })).toHaveValue('6');
    await expect(form.getByRole('combobox', { name: 'Tipo de lente' }).locator('option:checked')).toHaveText('Esférico');
    await expect(form.getByRole('combobox', { name: 'Reemplazo' }).locator('option:checked')).toHaveText('Mensual');
    await expect(form.getByRole('checkbox', { name: 'Requiere receta' })).toBeChecked();
    await expect(form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' })).toBeChecked();
    await expect(page.getByRole('alert')).toHaveCount(0);

    await expect(form.getByRole('button', { name: 'Guardar' })).toBeVisible();
    await expect(form.getByRole('link', { name: 'Cancelar' })).toBeVisible();

    // Solo lectura: volver sin guardar.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Productos' })).toBeVisible();
  });
});
