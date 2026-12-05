// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, rowBySwitch, expectDeleteFlow } from '../support/crud';

test.describe('Marcas', () => {
  test('Eliminar una marca sin productos con confirmación', async ({ page, crud }) => {
    const brand = await crud.brand();
    await open(page, '/marcas');
    const row = rowBySwitch(page, `Activa: ${brand.name}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    // 1. Cancelar, Escape y confirmar.
    await expectDeleteFlow(page, {
      buttonName: `Eliminar ${brand.name}`,
      row,
      title: '¿Eliminar la marca?',
      message: `«${brand.name}» dejará de verse en el panel y en la tienda, y su nombre y slug quedarán libres. Solo se puede eliminar si no tiene productos. No se puede deshacer.`,
      done: `Se eliminó «${brand.name}».`,
      heading: 'Marcas',
      request: { path: new RegExp(`^/v1/admin/brands/${brand.id}$`) },
    });

    // 2. No vuelve al recargar.
    await reload(page);
    await expect(page.getByRole('link', { name: 'Editar' }).first()).toBeVisible({ timeout: 20_000 });
    await expect(rowBySwitch(page, `Activa: ${brand.name}`)).toHaveCount(0);

    // 3. Su ruta de edición dice que no se encontró, sin formulario.
    await open(page, `/marcas/${brand.id}/editar`);
    await expect(page.getByRole('alert')).toHaveText('No se encontró la marca: no existe o ya fue eliminada.', { timeout: 20_000 });
    await expect(page.locator('form')).toHaveCount(0);
  });
});
