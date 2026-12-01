// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Abrir formulario de creación', async ({ page }) => {
    await gotoProductos(page);

    // 1. Pulsar "Nuevo producto".
    await page.getByRole('button', { name: 'Nuevo producto' }).click();

    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form.getByRole('heading', { level: 2, name: 'Nuevo producto' })).toBeVisible();

    await expect(form.getByRole('combobox', { name: 'Categoría' })).toHaveValue(/contact/);
    await expect(form.getByRole('combobox', { name: 'Categoría' }).locator('option:checked')).toHaveText('Lente de contacto');
    await expect(form.getByRole('combobox', { name: 'Marca' }).locator('option:checked')).toHaveText('Elegir…');
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue('');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue('');
    await expect(form.getByRole('spinbutton', { name: 'Piezas por caja' })).toHaveValue('6');
    await expect(form.getByRole('combobox', { name: 'Tipo de lente' }).locator('option:checked')).toHaveText('Esférico');
    await expect(form.getByRole('combobox', { name: 'Reemplazo' }).locator('option:checked')).toHaveText('Mensual');
    await expect(form.getByRole('checkbox', { name: 'Requiere receta' })).toBeChecked();
    await expect(form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' })).toBeChecked();
    await expect(form.getByRole('alert')).toHaveCount(0);

    await expect(form.getByRole('button', { name: 'Guardar' })).toBeVisible();
    await expect(form.getByRole('button', { name: 'Cancelar' })).toBeVisible();

    // Solo lectura: cerrar sin guardar.
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
