// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoEditarProducto, type Page } from '../fixtures';

// Salvaguarda: contar y abortar cualquier PUT de edición antes de Guardar.
async function bloquearPuts(page: Page) {
  const state = { puts: 0 };
  await page.route('**/v1/admin/products/*', async (route) => {
    if (route.request().method() === 'PUT') {
      state.puts++;
      await route.abort();
    } else {
      await route.continue();
    }
  });
  return state;
}

test.describe('Edición', () => {
  test('Validaciones al editar', async ({ page, e2eProducts }) => {
    const estado = await bloquearPuts(page);
    const product = await e2eProducts.create();
    await gotoEditarProducto(page, product);
    const form = page.locator('form');

    // 1. Vaciar Nombre, Slug y Marca y enviar.
    await form.getByRole('textbox', { name: 'Nombre' }).fill('');
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill('');
    await form.getByRole('combobox', { name: 'Marca' }).selectOption('');
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByText('Revisa los campos obligatorios.')).toBeVisible();
    await expect(form.getByText('Este campo es obligatorio.')).toHaveCount(3);
    await expect(form.getByRole('combobox', { name: 'Marca' })).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/editar$`));
    expect(estado.puts).toBe(0);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Validaciones al editar: medida obligatoria del armazón', async ({ page, e2eProducts }) => {
    const estado = await bloquearPuts(page);
    const product = await e2eProducts.create({ category: 'frame' });
    await gotoEditarProducto(page, product);
    const form = page.locator('form');

    // 2. En armazón, vaciar una medida obligatoria.
    await form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' }).fill('');
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByText('Captura las tres medidas del armazón.')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/editar$`));
    expect(estado.puts).toBe(0);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Validaciones al editar: piezas por caja = 0', async ({ page, e2eProducts }) => {
    const estado = await bloquearPuts(page);
    const product = await e2eProducts.create();
    await gotoEditarProducto(page, product);
    const form = page.locator('form');

    // 3. En lente, Piezas por caja = 0.
    await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('0');
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByText('Las piezas por caja deben ser al menos 1.')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/editar$`));
    expect(estado.puts).toBe(0);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
