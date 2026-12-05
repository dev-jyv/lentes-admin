// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoEditarProducto, gotoProductos, productRow } from '../fixtures';

const isWrite = (method: string) => (r: { method(): string; url(): string }) =>
  r.method() === method && /\/v1\/admin\/products\/[^/?]+$/.test(r.url().split('?')[0]);

test.describe('Eliminación (retiro lógico)', () => {
  test('Retirar un producto con el interruptor — camino feliz', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create({ active: true });

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    const totalAntes = await filas.count();
    const fila = productRow(page, product.name);
    const interruptor = fila.getByRole('switch', { name: `Activo: ${product.name}` });
    await expect(interruptor).toBeChecked();
    await expect(interruptor).toContainText('Activo');

    // 1. Pulsar el interruptor "Activo": pide confirmación antes de cambiar nada.
    await interruptor.click();
    const dialogo = page.getByRole('dialog', { name: '¿Desactivar el producto?' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText(`«${product.name}» dejará de verse en la tienda. Puedes volver a activarlo cuando quieras.`);
    // El foco empieza en "Cancelar" para que Enter no confirme por accidente.
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused();

    // 2. "Desactivar".
    const peticion = page.waitForRequest(isWrite('PATCH'));
    await dialogo.getByRole('button', { name: 'Desactivar' }).click();
    const request = await peticion;
    expect(request.postDataJSON()).toEqual({ active: false });
    expect((await request.response())?.ok()).toBe(true);

    // Esperado: se cierra la ventana, la fila sigue (no se borra) con el interruptor en "Inactivo",
    // el resultado se anuncia y el foco vuelve al interruptor.
    await expect(dialogo).toBeHidden();
    await expect(page.getByRole('status')).toHaveText(`Se desactivó «${product.name}».`);
    await expect(interruptor).not.toBeChecked();
    await expect(interruptor).toContainText('Inactivo');
    await expect(interruptor).toBeFocused();
    await expect(filas).toHaveCount(totalAntes);

    // Al abrir la edición, la casilla "Activo (visible en la tienda)" está desmarcada.
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue(product.name);
    await expect(page.getByRole('checkbox', { name: 'Activo (visible en la tienda)' })).not.toBeChecked();
    await page.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Retirar un producto desde el formulario — camino feliz', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create({ active: true });

    // 1. "Editar" y desmarcar "Activo (visible en la tienda)".
    await gotoEditarProducto(page, product);
    const form = page.locator('form');
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });
    await expect(activo).toBeChecked();
    await activo.uncheck();

    // 2. "Guardar": el formulario guarda todo el producto con active=false, sin ventana de confirmación.
    const peticion = page.waitForRequest(isWrite('PUT'));
    await form.getByRole('button', { name: 'Guardar' }).click();
    const request = await peticion;
    expect(request.postDataJSON().active).toBe(false);
    expect((await request.response())?.ok()).toBe(true);

    // Esperado: vuelve a la lista y la fila sigue, con el interruptor en "Inactivo".
    await expectSaved(page, product.name);
    const interruptor = productRow(page, product.name).getByRole('switch');
    await expect(interruptor).not.toBeChecked();
    await expect(interruptor).toContainText('Inactivo');
  });
});
