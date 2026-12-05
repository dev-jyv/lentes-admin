// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Cancelar la creación', async ({ page }) => {
    // Salvaguarda: contar y abortar cualquier POST de creación.
    let posts = 0;
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    const antes = await filas.count();

    const form = page.locator('form');
    const nuevo = page.getByRole('link', { name: 'Nuevo producto' });

    // 1. "Nuevo producto", llenar campos y pulsar "Cancelar".
    await nuevo.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    await form.getByRole('textbox', { name: 'Nombre' }).fill('E2E-Cancelar');
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill('e2e-slug-manual');
    await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('12');
    await form.getByRole('checkbox', { name: 'Requiere receta' }).uncheck();
    await form.getByRole('link', { name: 'Cancelar' }).click();

    // Esperado: vuelve a la lista sin enviar, sin aviso de guardado, y la tabla no cambia.
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible();
    await expect(filas).toHaveCount(antes);
    await expect(page.getByRole('status')).toHaveText('');

    // 2. "Nuevo producto" de nuevo.
    await nuevo.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();

    // Esperado: formulario limpio, con valores por defecto y sin errores.
    await expect(form.getByRole('combobox', { name: 'Categoría' })).toHaveValue(/.+/);
    await expect(form.getByRole('combobox', { name: 'Categoría' }).locator('option:checked')).toHaveText('Lente de contacto');
    await expect(form.getByRole('combobox', { name: 'Marca' }).locator('option:checked')).toHaveText('Elegir…');
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue('');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue('');
    await expect(form.getByRole('spinbutton', { name: 'Piezas por caja' })).toHaveValue('6');
    await expect(form.getByRole('combobox', { name: 'Tipo de lente' }).locator('option:checked')).toHaveText('Esférico');
    await expect(form.getByRole('combobox', { name: 'Reemplazo' }).locator('option:checked')).toHaveText('Mensual');
    await expect(form.getByRole('checkbox', { name: 'Requiere receta' })).toBeChecked();
    await expect(form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' })).toBeChecked();
    await expect(page.getByRole('alert')).toHaveCount(0);

    // Sin slug manual: el Slug se autogenera al escribir el Nombre.
    await form.getByRole('textbox', { name: 'Nombre' }).fill('Lente Prueba');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue('lente-prueba');

    // El enlace "← Productos" también vuelve sin guardar.
    await page.getByRole('link', { name: '← Productos' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible();
    await expect(filas).toHaveCount(antes);
    expect(posts).toBe(0);
  });
});
