// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open } from '../support/crud';
import { mockGallery, shownKeys } from '../support/imagenes-mock';

test.describe('Imágenes del producto', () => {
  test('Eliminar pide confirmación; "No" conserva y "Sí, eliminar" quita la principal', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const gallery = await mockGallery(page, product.id, 2);
    const first = gallery.images[0].id;
    await open(page, `/productos/${product.id}/imagenes`);

    // "No": nada cambia y el foco vuelve a "Eliminar".
    const del = page.getByRole('button', { name: 'Eliminar imagen 1', exact: true });
    await del.click();
    const keep = page.getByRole('button', { name: 'No, conservar la imagen 1' });
    await expect(keep).toBeFocused();
    await keep.click();
    await expect(del).toBeFocused();
    expect(gallery.count('delete')).toBe(0);

    // "Sí, eliminar": la segunda sube a principal, se anuncia y el foco va al título.
    await del.click();
    await page.getByRole('button', { name: 'Sí, eliminar la imagen 1' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Se eliminó la imagen 1.' })).toBeAttached();
    expect(gallery.last('delete')!.body).toBe(first);
    expect(await shownKeys(page)).toEqual(['inicial-2.png']);
    await expect(page.locator('main li').first()).toContainText('Principal');
    await expect(page.getByRole('heading', { level: 1, name: 'Imágenes del producto' })).toBeFocused();
  });

  test('Eliminar la única imagen deja el estado vacío', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    await mockGallery(page, product.id, 1);
    await open(page, `/productos/${product.id}/imagenes`);
    await page.getByRole('button', { name: 'Eliminar imagen 1', exact: true }).click();
    await page.getByRole('button', { name: 'Sí, eliminar la imagen 1' }).click();
    await expect(page.getByText('Este producto aún no tiene imágenes.')).toBeVisible();
  });
});
