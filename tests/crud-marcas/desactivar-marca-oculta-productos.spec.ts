// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, rowBySwitch } from '../support/crud';

test.describe('Marcas', () => {
  test('Desactivar una marca oculta sus productos en la tienda y reactivarla los devuelve', async ({ page, crud }) => {
    // Solo datos propios: una marca E2E-CRUD- con un producto E2E-CRUD- activo (el único que se asoma a la tienda).
    const brand = await crud.brand();
    const product = await crud.product(brand, { active: true });
    const publicSlugs = async () => {
      const r = await crud.publicGet(`/v1/products?brand=${brand.slug}`);
      expect(r.status).toBe(200);
      return (r.body as { items: { slug: string }[] }).items.map((p) => p.slug);
    };
    const detailStatus = async () => (await crud.publicGet(`/v1/products/${product.slug}`)).status;

    // Precondición: la tienda lo muestra.
    expect(await publicSlugs()).toEqual([product.slug]);
    expect(await detailStatus()).toBe(200);

    // 1. Desactivar la marca desde la lista.
    await open(page, '/marcas');
    const sw = rowBySwitch(page, `Activa: ${brand.name}`).getByRole('switch');
    await sw.click();
    await page.getByRole('dialog', { name: '¿Desactivar la marca?' }).getByRole('button', { name: 'Desactivar' }).click();
    await expect(sw).not.toBeChecked();

    // Esperado: el catálogo público ya no lo lista y su detalle da 404 (la API local no tiene caché; en producción
    // el CDN puede tardar hasta 5 min, por eso se reintenta).
    await expect.poll(publicSlugs, { timeout: 30_000 }).toEqual([]);
    await expect.poll(detailStatus, { timeout: 30_000 }).toBe(404);

    // En el panel el producto se sigue viendo, sin cambiar su estado.
    const admin = await crud.call<{ active: boolean }>('GET', `/v1/admin/products/${product.id}`);
    expect(admin.status).toBe(200);
    expect(admin.body.active).toBe(true);

    // 2. Activarla de nuevo: vuelve a la tienda.
    await sw.click();
    await page.getByRole('dialog', { name: '¿Activar la marca?' }).getByRole('button', { name: 'Activar' }).click();
    await expect(sw).toBeChecked();
    await expect.poll(publicSlugs, { timeout: 30_000 }).toEqual([product.slug]);
    await expect.poll(detailStatus, { timeout: 30_000 }).toBe(200);
  });
});
