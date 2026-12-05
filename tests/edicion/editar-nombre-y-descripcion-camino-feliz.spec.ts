// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoProductos, productRow } from '../fixtures';

test.describe('Edición', () => {
  test('Editar nombre y descripción — camino feliz', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create();

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    const totalAntes = await filas.count();
    const indice = (await filas.allInnerTexts()).findIndex((t) => t.includes(product.name));
    expect(indice).toBeGreaterThanOrEqual(0);

    await productRow(page, product.name).getByRole('link', { name: 'Editar' }).click();
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    await expect(nombre).toHaveValue(product.name);
    const slugAntes = await slug.inputValue();

    // 1. Cambiar Nombre y Descripción.
    const nuevoNombre = `E2E-Editado ${Date.now()}`;
    const nuevaDescripcion = `Descripción editada ${Date.now()}`;
    await nombre.fill(nuevoNombre);
    await descripcion.fill(nuevaDescripcion);

    // 2. "Guardar".
    const respuesta = page.waitForResponse(
      (r) => /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT',
    );
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await respuesta).ok()).toBe(true);

    // Esperado: vuelve a la lista y anuncia el guardado con el nombre nuevo.
    await expectSaved(page, nuevoNombre);

    // La fila se actualiza en su lugar, sin duplicarse ni moverse.
    await expect(filas.nth(indice)).toContainText(nuevoNombre);
    await expect(productRow(page, product.name)).toHaveCount(0);
    await expect(filas).toHaveCount(totalAntes);

    // El slug no cambia y la descripción es la nueva.
    await productRow(page, nuevoNombre).getByRole('link', { name: 'Editar' }).click();
    await expect(slug).toHaveValue(slugAntes);
    await expect(descripcion).toHaveValue(nuevaDescripcion);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
