// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoEditarProducto, gotoProductos, productRow } from '../fixtures';

const isWrite = (method: string) => (r: { method(): string; url(): string }) =>
  r.method() === method && /\/v1\/admin\/products\/[^/?]+$/.test(r.url().split('?')[0]);

test.describe('Eliminación (retiro lógico)', () => {
  test('Reactivar un producto con el interruptor', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create({ active: false });

    await gotoProductos(page);
    const interruptor = productRow(page, product.name).getByRole('switch', { name: `Activo: ${product.name}` });
    await expect(interruptor).not.toBeChecked();
    await expect(interruptor).toContainText('Inactivo');

    // 1. Pulsar el interruptor de un producto inactivo.
    await interruptor.click();
    const dialogo = page.getByRole('dialog', { name: '¿Activar el producto?' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText(`«${product.name}» volverá a verse en la tienda.`);

    // 2. "Activar".
    const peticion = page.waitForRequest(isWrite('PATCH'));
    await dialogo.getByRole('button', { name: 'Activar' }).click();
    const request = await peticion;
    expect(request.postDataJSON()).toEqual({ active: true });
    expect((await request.response())?.ok()).toBe(true);

    // Esperado: el interruptor vuelve a "Activo" y se anuncia.
    await expect(dialogo).toBeHidden();
    await expect(page.getByRole('status')).toHaveText(`Se activó «${product.name}».`);
    await expect(interruptor).toBeChecked();
    await expect(interruptor).toContainText('Activo');
  });

  test('Reactivar un producto desde el formulario', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create({ active: false });

    // 1. "Editar" un producto inactivo y marcar "Activo (visible en la tienda)".
    await gotoEditarProducto(page, product);
    const form = page.locator('form');
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });
    await expect(activo).not.toBeChecked();
    await activo.check();

    // 2. Guardar.
    const peticion = page.waitForRequest(isWrite('PUT'));
    await form.getByRole('button', { name: 'Guardar' }).click();
    const request = await peticion;
    expect(request.postDataJSON().active).toBe(true);
    expect((await request.response())?.ok()).toBe(true);

    // Esperado: vuelve a la lista con el interruptor en "Activo".
    await expectSaved(page, product.name);
    await expect(productRow(page, product.name).getByRole('switch')).toBeChecked();
  });
});
