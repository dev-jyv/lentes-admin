// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Eliminación (retiro lógico)', () => {
  test('No existe acción de eliminar', async ({ page }) => {
    // Salvaguarda (producción): contar y abortar cualquier PUT/DELETE de productos.
    let escrituras = 0;
    await page.route('**/v1/admin/products/**', async (route) => {
      const metodo = route.request().method();
      if (metodo === 'PUT' || metodo === 'DELETE') {
        escrituras++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    let dialogos = 0;
    page.on('dialog', async (dialog) => {
      dialogos++;
      await dialog.dismiss();
    });

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // 1. En el listado y en el formulario de edición, buscar un botón, enlace o menú "Eliminar"/"Borrar".
    const patron = /eliminar|borrar/i;
    const tabla = page.getByRole('table');
    await expect(tabla.getByRole('button', { name: patron })).toHaveCount(0);
    await expect(tabla.getByRole('link', { name: patron })).toHaveCount(0);
    await expect(tabla.getByRole('menuitem', { name: patron })).toHaveCount(0);

    // Esperado: por fila solo "Variantes", "Imágenes" y "Editar".
    const total = await filas.count();
    for (let i = 0; i < total; i++) {
      const acciones = filas.nth(i).locator('td').last();
      await expect(acciones.getByRole('link')).toHaveCount(2);
      await expect(acciones.getByRole('link', { name: 'Variantes' })).toHaveCount(1);
      await expect(acciones.getByRole('link', { name: 'Imágenes' })).toHaveCount(1);
      await expect(acciones.getByRole('button')).toHaveCount(1);
      await expect(acciones.getByRole('button', { name: 'Editar' })).toHaveCount(1);
    }

    // Formulario de edición de la primera fila.
    await filas.first().getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();
    await expect(form.getByRole('button', { name: patron })).toHaveCount(0);
    await expect(form.getByRole('link', { name: patron })).toHaveCount(0);
    await expect(form.getByRole('menuitem', { name: patron })).toHaveCount(0);

    // Solo lectura: cerrar sin guardar.
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();

    // Esperado: sin diálogo de confirmación ni escrituras.
    expect(dialogos).toBe(0);
    expect(escrituras).toBe(0);
  });
});
