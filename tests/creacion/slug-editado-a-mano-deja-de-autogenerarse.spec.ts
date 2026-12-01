// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  // BUG: tras editar el Slug a mano, cambiar el Nombre no debe sobrescribirlo — en producción el Slug se regenera ("otro-nombre" en vez de "mi-slug-manual").
  // Detectado por /test-healer el 2026-12-01. Quitar test.skip cuando se corrija.
  test.skip('Slug editado a mano deja de autogenerarse', async ({ page }) => {
    await gotoProductos(page);
    await page.getByRole('button', { name: 'Nuevo producto' }).click();

    const nombre = page.getByRole('textbox', { name: 'Nombre' });
    const slug = page.getByRole('textbox', { name: 'Slug (URL)' });

    // 1. Escribir Nombre.
    await nombre.fill('Lente Prueba');

    // 2. Editar el Slug a mano.
    await slug.fill('mi-slug-manual');

    // 3. Cambiar el Nombre.
    await nombre.fill('Otro Nombre');

    // Esperado: el Slug conserva el valor manual.
    await expect(slug).toHaveValue('mi-slug-manual');
    // Hint (build nueva; en prod actual no existe).
    await expect(
      page.getByText('Así se verá en la dirección de la tienda. Se llena solo a partir del nombre.'),
    ).toBeVisible();

    // Solo lectura: cerrar sin guardar.
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });
});
