// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoEditarProducto, productRow } from '../fixtures';

test.describe('Edición', () => {
  test('Mantener el mismo slug', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create();

    await gotoEditarProducto(page, product);
    const form = page.locator('form');
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    await expect(slug).toHaveValue(product.slug);

    // 1. Guardar sin cambiar el slug.
    const respuesta = page.waitForResponse(
      (r) => /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT',
    );
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res = await respuesta;

    // Esperado: se guarda sin 409.
    expect(res.status()).not.toBe(409);
    expect(res.ok()).toBe(true);
    expect(res.request().postDataJSON().slug).toBe(product.slug);

    await expectSaved(page, product.name);
    await expect(page.getByRole('alert')).toHaveCount(0);
    // Mismo nombre y mismo estado (inactivo).
    const fila = productRow(page, product.name);
    await expect(fila).toHaveCount(1);
    await expect(fila.getByRole('switch')).not.toBeChecked();
  });
});
