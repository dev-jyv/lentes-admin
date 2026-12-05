// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, rowBySwitch, expectDeleteFlow } from '../support/crud';

test.describe('Micas — Paquetes', () => {
  test('Eliminar un paquete con confirmación', async ({ page, crud }) => {
    const pkg = await crud.lensPackage();
    await open(page, '/micas');
    const row = rowBySwitch(page, `Activo: ${pkg.name}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    await expectDeleteFlow(page, {
      buttonName: `Eliminar ${pkg.name}`,
      row,
      title: '¿Eliminar el paquete?',
      message: `«${pkg.name}» dejará de verse en el panel y en la tienda, y los carritos que ya lo tienen no podrán pagarse hasta cambiarlo. Los pedidos que ya lo incluyen no cambian. No se puede deshacer.`,
      done: `Se eliminó «${pkg.name}».`,
      heading: 'Micas',
      request: { path: new RegExp(`^/v1/admin/lens-packages/${pkg.id}$`) },
    });

    await reload(page);
    await expect(page.getByRole('link', { name: 'Editar' }).first()).toBeVisible({ timeout: 20_000 });
    await expect(rowBySwitch(page, `Activo: ${pkg.name}`)).toHaveCount(0);

    await open(page, `/micas/paquetes/${pkg.id}/editar`);
    await expect(page.getByRole('alert')).toHaveText('No se encontró el paquete: no existe o ya fue eliminado.', { timeout: 20_000 });
    await expect(page.locator('form')).toHaveCount(0);
  });
});
