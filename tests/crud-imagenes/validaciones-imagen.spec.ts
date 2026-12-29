// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open } from '../support/crud';
import { mockGallery, png, shownKeys } from '../support/imagenes-mock';

test.describe('Imágenes del producto', () => {
  test('Tipo no admitido y más de 5 MB se rechazan sin llamar a la API; la válida sí sube', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 0);
    await open(page, `/productos/${product.id}/imagenes`);

    await page.getByLabel('Agregar imágenes').setInputFiles([
      { name: 'nota.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') },
      png('enorme.png', Buffer.alloc(5 * 1024 * 1024 + 1)),
      png('buena.png'),
    ]);

    await expect(page.getByRole('alert').getByRole('listitem')).toHaveText(['nota.gif: usa JPG, PNG o WebP.', 'enorme.png: pesa más de 5 MB.']);
    await expect(page.getByRole('img', { name: 'Imagen 1 del producto' })).toBeVisible();
    expect(await shownKeys(page)).toEqual(['subida-1.png']);
    expect(gallery.count('uploadUrl')).toBe(1);
  });

  test('Exactamente 5 MB se acepta', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 0);
    await open(page, `/productos/${product.id}/imagenes`);
    await page.getByLabel('Agregar imágenes').setInputFiles(png('limite.png', Buffer.alloc(5 * 1024 * 1024)));
    await expect(page.getByRole('img', { name: 'Imagen 1 del producto' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(gallery.last('uploadUrl')!.body).toMatchObject({ size_bytes: 5 * 1024 * 1024 });
  });
});
