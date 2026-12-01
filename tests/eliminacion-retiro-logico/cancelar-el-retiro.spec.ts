// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Eliminación (retiro lógico)', () => {
  test('Cancelar el retiro', async ({ page }) => {
    // Salvaguarda (producción): contar y abortar cualquier PUT de edición.
    let puts = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Primera fila con estado "Activo" (puede ser un producto real: el test es de solo lectura).
    const activas = filas.filter({ has: page.getByRole('cell', { name: 'Activo', exact: true }) });
    test.skip((await activas.count()) === 0, 'No hay productos con estado "Activo".');
    const fila = activas.first();
    const nombreFila = (await fila.getByRole('cell').first().innerText()).trim();
    const filaPorNombre = filas.filter({ hasText: nombreFila }).first();

    const form = page.getByRole('region', { name: 'Editar producto' });
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });

    // 1. "Editar" y desmarcar "Activo (visible en la tienda)".
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(activo).toBeChecked();
    await activo.uncheck();
    await expect(activo).not.toBeChecked();

    // 2. "Cancelar".
    await form.getByRole('button', { name: 'Cancelar' }).click();

    // Esperado: la fila sigue "Activo"; al reabrir, la casilla está marcada.
    await expect(form).toBeHidden();
    await expect(filaPorNombre.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible();

    await filaPorNombre.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(activo).toBeChecked();

    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
    expect(puts).toBe(0);
  });
});
