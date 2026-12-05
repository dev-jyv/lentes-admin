// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, productRow } from '../fixtures';

test.describe('Eliminación (retiro lógico)', () => {
  test('Cancelar el retiro con el interruptor (Cancelar y Escape)', async ({ page, e2eProducts }) => {
    // Salvaguarda: contar y abortar cualquier escritura del producto.
    let escrituras = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (['PATCH', 'PUT', 'DELETE'].includes(route.request().method())) {
        escrituras++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    const product = await e2eProducts.create({ active: true });
    await gotoProductos(page);
    const interruptor = productRow(page, product.name).getByRole('switch', { name: `Activo: ${product.name}` });
    const dialogo = page.getByRole('dialog', { name: '¿Desactivar el producto?' });
    await expect(interruptor).toBeChecked();

    // 1. Pulsar el interruptor y luego "Cancelar".
    await interruptor.click();
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();

    // Esperado: se cierra sin cambios y el foco vuelve al interruptor.
    await expect(dialogo).toBeHidden();
    await expect(interruptor).toBeChecked();
    await expect(interruptor).toContainText('Activo');
    await expect(interruptor).toBeFocused();
    await expect(page.getByRole('status')).toHaveText('');

    // 2. De nuevo, y cerrar con Escape.
    await interruptor.click();
    await expect(dialogo).toBeVisible();
    await page.keyboard.press('Escape');

    // Esperado: igual que Cancelar.
    await expect(dialogo).toBeHidden();
    await expect(interruptor).toBeChecked();
    await expect(interruptor).toBeFocused();
    expect(escrituras).toBe(0);
  });

  test('Cancelar el retiro desde el formulario', async ({ page, e2eProducts }) => {
    // Salvaguarda: contar y abortar cualquier escritura del producto.
    let escrituras = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (['PATCH', 'PUT', 'DELETE'].includes(route.request().method())) {
        escrituras++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    const product = await e2eProducts.create({ active: true });
    await gotoProductos(page);
    const fila = productRow(page, product.name);
    const form = page.locator('form');
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });

    // 1. "Editar" y desmarcar "Activo (visible en la tienda)".
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(activo).toBeChecked();
    await activo.uncheck();
    await expect(activo).not.toBeChecked();

    // 2. "Cancelar".
    await form.getByRole('link', { name: 'Cancelar' }).click();

    // Esperado: la fila sigue "Activo"; al reabrir, la casilla está marcada.
    await expect(page).toHaveURL(/\/productos$/);
    await expect(fila.getByRole('switch')).toBeChecked();

    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(activo).toBeChecked();

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    expect(escrituras).toBe(0);
  });
});
