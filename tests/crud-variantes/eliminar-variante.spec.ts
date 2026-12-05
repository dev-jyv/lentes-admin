// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, rowBySwitch, expectDeleteFlow } from '../support/crud';

test.describe('Variantes', () => {
  test('Eliminar una variante con confirmación', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const variant = await crud.variant(product);
    await open(page, `/productos/${product.id}/variantes`);
    const row = rowBySwitch(page, `Activa: ${variant.sku}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    await expectDeleteFlow(page, {
      buttonName: `Eliminar ${variant.sku}`,
      row,
      title: '¿Eliminar la variante?',
      message: `«${variant.sku}» dejará de verse en el panel, en la tienda y en el inventario. Los pedidos que ya la incluyen y su historial de existencia no cambian, y su SKU no se podrá reutilizar. No se puede deshacer.`,
      done: `Se eliminó «${variant.sku}».`,
      heading: 'Variantes',
      request: { path: new RegExp(`^/v1/admin/variants/${variant.id}$`) },
    });

    // No vuelve al recargar.
    await reload(page);
    await expect(page.getByText('Este producto aún no tiene variantes.')).toBeVisible({ timeout: 20_000 });

    // Su ruta de edición dice que no se encontró.
    await open(page, `/productos/${product.id}/variantes/${variant.id}/editar`);
    await expect(page.getByRole('alert')).toHaveText('No se encontró la variante: no existe o ya fue eliminada.', { timeout: 20_000 });
    await expect(page.locator('form')).toHaveCount(0);
  });
});
