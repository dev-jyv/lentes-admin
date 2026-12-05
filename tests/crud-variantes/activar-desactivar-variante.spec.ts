// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, expectToggleFlow } from '../support/crud';

test.describe('Variantes', () => {
  test('Desactivar y activar con el interruptor (Cancelar y Escape no cambian nada)', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const variant = await crud.variant(product);
    const request = { method: 'PATCH', path: new RegExp(`^/v1/admin/variants/${variant.id}$`) };
    await open(page, `/productos/${product.id}/variantes`);

    await expectToggleFlow(page, {
      switchName: `Activa: ${variant.sku}`,
      title: '¿Desactivar la variante?',
      message: `«${variant.sku}» dejará de venderse en la tienda. Puedes volver a activarla cuando quieras.`,
      confirm: 'Desactivar',
      done: `Se desactivó «${variant.sku}».`,
      request,
    });
    await reload(page);
    await expect(page.getByRole('switch', { name: `Activa: ${variant.sku}`, exact: true })).not.toBeChecked({ timeout: 20_000 });

    await expectToggleFlow(page, {
      switchName: `Activa: ${variant.sku}`,
      title: '¿Activar la variante?',
      message: `«${variant.sku}» volverá a estar a la venta.`,
      confirm: 'Activar',
      done: `Se activó «${variant.sku}».`,
      request,
    });
  });
});
