// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoEditarProducto } from '../fixtures';

test.describe('Edición', () => {
  test('La categoría no se puede cambiar', async ({ page, e2eProducts }) => {
    // Salvaguarda: contar y abortar cualquier PUT de edición.
    let puts = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    const product = await e2eProducts.create({ category: 'frame' });

    // 1. "Editar" e intentar cambiar el select "Categoría".
    await gotoEditarProducto(page, product);
    const form = page.locator('form');

    const categoria = form.getByRole('combobox', { name: 'Categoría' });
    await expect(categoria).toBeDisabled();
    await expect(form.getByText('La categoría no se puede cambiar después de crear el producto.')).toBeVisible();
    await expect(categoria).toHaveAccessibleDescription('La categoría no se puede cambiar después de crear el producto.');
    await expect(categoria.locator('option:checked')).toHaveText('Armazón');

    const valorActual = await categoria.inputValue();
    const otra = await categoria
      .locator('option')
      .evaluateAll(
        (opts, actual) => (opts as HTMLOptionElement[]).find((o) => o.value && o.value !== actual)?.value ?? null,
        valorActual,
      );
    const camposAntes = await form.getByRole('spinbutton').count();

    if (otra) {
      // Intento como usuario real (sin force): Playwright espera a que esté habilitado y expira.
      // Con force se escribiría el valor por script en un select disabled, algo que un usuario no puede hacer.
      await categoria.selectOption(otra, { timeout: 1000 }).catch(() => {});
    }

    // Esperado: el select está deshabilitado y no cambia.
    await expect(categoria).toBeDisabled();
    await expect(categoria).toHaveValue(valorActual);
    await expect(form.getByRole('spinbutton')).toHaveCount(camposAntes);

    // Solo lectura: volver sin guardar y verificar que no hubo envíos.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    expect(puts).toBe(0);
  });
});
