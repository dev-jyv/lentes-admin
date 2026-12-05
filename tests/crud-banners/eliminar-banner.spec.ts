// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, rowBySwitch, expectDeleteFlow } from '../support/crud';

test.describe('Banners del home', () => {
  test('Eliminar un banner con confirmación', async ({ page, crud }) => {
    const banner = await crud.banner();
    await open(page, '/home');
    const row = rowBySwitch(page, `Activo: ${banner.title}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    await expectDeleteFlow(page, {
      buttonName: `Eliminar ${banner.title}`,
      row,
      title: '¿Eliminar el banner?',
      message: `«${banner.title}» dejará de verse en el panel y en la tienda. Su imagen se conserva en el almacenamiento. No se puede deshacer.`,
      done: `Se eliminó «${banner.title}».`,
      heading: 'Home',
      request: { path: new RegExp(`^/v1/admin/home/banners/${banner.id}$`) },
    });

    await reload(page);
    await expect(page.getByRole('region', { name: 'Promesas' }).locator('tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await expect(rowBySwitch(page, `Activo: ${banner.title}`)).toHaveCount(0);

    await open(page, `/home/banners/${banner.id}/editar`);
    await expect(page.getByRole('alert')).toHaveText('No se encontró el banner: no existe o ya fue eliminado.', { timeout: 20_000 });
    await expect(page.locator('form')).toHaveCount(0);
  });
});
