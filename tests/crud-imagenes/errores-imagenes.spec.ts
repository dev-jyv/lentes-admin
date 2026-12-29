// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open } from '../support/crud';
import { mockGallery, png, shownKeys } from '../support/imagenes-mock';

test.describe('Imágenes del producto', () => {
  test('Falla de carga, de subida, de orden y de eliminación: se avisa y la galería no cambia', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 2);
    await open(page, `/productos/${product.id}/imagenes`);
    await expect(page.getByRole('img')).toHaveCount(2);
    const alert = page.getByRole('alert');
    const input = page.getByLabel('Agregar imágenes');

    // La galería está llena (409 de la API al registrar).
    gallery.fail.add = { status: 409, body: { title: 'Conflicto', detail: 'la galería admite hasta 10 imágenes' } };
    await input.setInputFiles(png('once.png'));
    await expect(alert).toHaveText('once.png: la galería admite hasta 10 imágenes');

    // Falla la subida al almacenamiento: no se registra nada.
    delete gallery.fail.add;
    gallery.fail.put = { status: 403 };
    const adds = gallery.count('add');
    await input.setInputFiles(png('firma.png'));
    await expect(alert).toContainText('firma.png:');
    expect(gallery.count('add')).toBe(adds);
    await expect(input).toBeEnabled();

    // Orden.
    gallery.fail.order = { status: 500 };
    await page.getByRole('button', { name: 'Mover imagen 2 antes' }).click();
    await expect(alert).toHaveText('No se pudo cambiar el orden.');

    // Eliminación sin red.
    gallery.fail.delete = 'network';
    await page.getByRole('button', { name: 'Eliminar imagen 1', exact: true }).click();
    await page.getByRole('button', { name: 'Sí, eliminar la imagen 1' }).click();
    await expect(alert).toHaveText('No se pudo conectar con la API.');
    expect(await shownKeys(page)).toEqual(['inicial-1.png', 'inicial-2.png']);
  });

  test('Si la galería no carga (404) avisa con el mensaje de la API', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 1);
    gallery.fail.list = { status: 404, body: { title: 'No encontrado', detail: 'el producto no existe' } };
    await open(page, `/productos/${product.id}/imagenes`);
    await expect(page.getByRole('alert')).toHaveText('el producto no existe');
    await expect(page.locator('main li img')).toHaveCount(0);
  });
});
