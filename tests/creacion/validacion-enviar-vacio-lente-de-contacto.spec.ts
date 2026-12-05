// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoNuevoProducto } from '../fixtures';

test.describe('Creación', () => {
  test('Validación: enviar vacío (lente de contacto)', async ({ page }) => {
    // Salvaguarda: bloquear cualquier POST de creación.
    let posts = 0;
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    // 1. "Nuevo producto" y pulsar "Guardar" sin llenar nada.
    await gotoNuevoProducto(page);
    const form = page.locator('form');
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: mensaje general, errores por campo, foco en Marca, formulario abierto, sin POST.
    await expect(form.getByText('Revisa los campos obligatorios.')).toBeVisible();
    await expect(form.getByText('Este campo es obligatorio.')).toHaveCount(3);
    await expect(form.getByRole('combobox', { name: 'Marca' })).toBeFocused();
    await expect(page).toHaveURL(/\/productos\/nuevo$/);
    expect(posts).toBe(0);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
