// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('Editar nombre y descripción — camino feliz', async ({ page }) => {
    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Producción: solo se edita la primera fila de prueba "E2E-".
    const textos = (await filas.allInnerTexts()).map((t) => t.trim());
    const indice = textos.findIndex((t) => t.startsWith('E2E-'));
    test.skip(indice === -1, 'No hay productos de prueba E2E- para editar');
    const totalAntes = textos.length;

    await filas.nth(indice).getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();

    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    await expect(nombre).toHaveValue(/^E2E-/);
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

    // Esperado: el formulario se cierra.
    await expect(form).toBeHidden();

    // La fila se actualiza en su lugar, sin duplicarse ni moverse.
    await expect(filas.nth(indice)).toContainText(nuevoNombre);
    await expect(filas).toHaveCount(totalAntes);

    // El slug no cambia y la descripción es la nueva.
    await filas.nth(indice).getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(slug).toHaveValue(slugAntes);
    await expect(descripcion).toHaveValue(nuevaDescripcion);
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
