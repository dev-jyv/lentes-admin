// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, productRow } from '../fixtures';

const isDelete = (r: { method(): string; url(): string }) =>
  r.method() === 'DELETE' && /\/v1\/admin\/products\/[^/?]+$/.test(r.url().split('?')[0]);

test.describe('Eliminación (retiro lógico)', () => {
  test('Eliminar un producto con confirmación', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create({ active: true });
    let deletes = 0;
    page.on('request', (r) => {
      if (isDelete(r)) deletes++;
    });

    await gotoProductos(page);
    const fila = productRow(page, product.name);
    const eliminar = fila.getByRole('button', { name: `Eliminar ${product.name}` });
    const dialogo = page.getByRole('dialog', { name: '¿Eliminar el producto?' });

    // 1. Pulsar "Eliminar" y luego "Cancelar": no se borra nada y el foco vuelve al botón.
    await eliminar.click();
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText(
      `«${product.name}» dejará de verse en el panel y en la tienda, con sus variantes e imágenes. Los pedidos que ya lo incluyen no cambian. No se puede deshacer.`,
    );
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused();
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toBeHidden();
    await expect(fila).toBeVisible();
    await expect(eliminar).toBeFocused();

    // 2. De nuevo, y cerrar con Escape: tampoco borra.
    await eliminar.click();
    await expect(dialogo).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
    await expect(fila).toBeVisible();
    expect(deletes).toBe(0);

    // 3. Confirmar con "Eliminar".
    await eliminar.click();
    const peticion = page.waitForRequest(isDelete);
    await dialogo.getByRole('button', { name: 'Eliminar' }).click();
    const response = await (await peticion).response();
    expect(response?.status()).toBe(204);

    // Esperado: la fila desaparece, se anuncia el resultado y el foco pasa al título (la fila ya no está).
    await expect(dialogo).toBeHidden();
    await expect(fila).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText(`Se eliminó «${product.name}».`);
    await expect(page.getByRole('heading', { level: 1, name: 'Productos' })).toBeFocused();
    expect(deletes).toBe(1);

    // Es un borrado lógico: tampoco vuelve al recargar la lista…
    await gotoProductos(page);
    await expect(productRow(page, product.name)).toHaveCount(0);

    // …y su página de edición responde que no existe.
    await page.goto(`/productos/${product.id}/editar`);
    await expect(page.getByRole('heading', { level: 1, name: 'Editar producto' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText('No se encontró el producto: no existe o ya fue eliminado.');
    await expect(page.locator('form')).toHaveCount(0);
  });

  test('Eliminar un producto que otra persona ya eliminó', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create();

    await gotoProductos(page);
    const fila = productRow(page, product.name);
    await expect(fila).toBeVisible();

    // Precondición: otra sesión lo elimina mientras la lista sigue abierta.
    await e2eProducts.remove(product.name);

    // 1. "Eliminar" y confirmar: la API responde 404.
    await fila.getByRole('button', { name: `Eliminar ${product.name}` }).click();
    const respuesta = page.waitForResponse((r) => isDelete(r.request()));
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    expect((await respuesta).status()).toBe(404);

    // Esperado: el resultado es el mismo (ya no existe): la fila se quita sin error.
    await expect(fila).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText(`Se eliminó «${product.name}».`);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
