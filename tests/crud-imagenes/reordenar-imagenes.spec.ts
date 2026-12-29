// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload } from '../support/crud';
import { mockGallery, shownKeys } from '../support/imagenes-mock';

test.describe('Imágenes del producto', () => {
  test('Mover cambia la principal, respeta los extremos y persiste al recargar', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 3);
    const [a, b, c] = gallery.images.map((i) => i.id);
    await open(page, `/productos/${product.id}/imagenes`);

    await expect(page.getByRole('button', { name: 'Mover imagen 1 antes' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Mover imagen 3 después' })).toBeDisabled();

    // La segunda pasa a ser la principal.
    await page.getByRole('button', { name: 'Mover imagen 2 antes' }).click();
    await expect.poll(() => shownKeys(page)).toEqual(['inicial-2.png', 'inicial-1.png', 'inicial-3.png']);
    expect(gallery.last('order')!.body).toEqual({ image_ids: [b, a, c] });
    await expect(page.locator('main li').first()).toContainText('Principal');

    await page.getByRole('button', { name: 'Mover imagen 2 después' }).click();
    await expect.poll(() => shownKeys(page)).toEqual(['inicial-2.png', 'inicial-3.png', 'inicial-1.png']);
    expect(gallery.last('order')!.body).toEqual({ image_ids: [b, c, a] });

    await reload(page);
    await expect.poll(() => shownKeys(page)).toEqual(['inicial-2.png', 'inicial-3.png', 'inicial-1.png']);
  });
});
