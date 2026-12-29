// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open } from '../support/crud';
import { mockGallery, png, shownKeys } from '../support/imagenes-mock';

test.describe('Imágenes del producto', () => {
  test('Subir la primera imagen: pide URL, sube sin token y la registra como principal', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 0);
    await open(page, `/productos/${product.id}/imagenes`);
    await expect(page.getByText('Este producto aún no tiene imágenes.')).toBeVisible();

    const file = png('frente.png');
    await page.getByLabel('Agregar imágenes').setInputFiles(file);

    await expect(page.getByRole('img', { name: 'Imagen 1 del producto' })).toBeVisible();
    await expect(page.getByText('Principal', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Este producto aún no tiene imágenes.')).toHaveCount(0);
    expect(gallery.last('uploadUrl')!.body).toEqual({ product_id: product.id, content_type: 'image/png', size_bytes: file.buffer.length });
    expect(gallery.last('add')!.body).toEqual({ r2_key: `productos/${product.id}/subida-1.png` });
    // La subida va directo al almacenamiento: con el tipo del archivo y sin el token del admin.
    expect(gallery.last('put')!.headers['content-type']).toBe('image/png');
    expect(gallery.last('put')!.headers).not.toHaveProperty('authorization');
  });

  test('Subir varias a la vez las agrega al final, en orden', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 1);
    await open(page, `/productos/${product.id}/imagenes`);
    await expect(page.getByRole('img', { name: 'Imagen 1 del producto' })).toBeVisible();

    await page.getByLabel('Agregar imágenes').setInputFiles([png('a.png'), png('b.png')]);

    await expect(page.getByRole('img', { name: 'Imagen 3 del producto' })).toBeVisible();
    expect(await shownKeys(page)).toEqual(['inicial-1.png', 'subida-1.png', 'subida-2.png']);
    expect(gallery.count('add')).toBe(2);
    await expect(page.getByLabel('Agregar imágenes')).toBeEnabled();
  });
});
