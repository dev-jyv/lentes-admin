// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, rowBySwitch, expectDeleteFlow } from '../support/crud';

test.describe('Catálogos', () => {
  test('Eliminar un valor sin uso con confirmación', async ({ page, crud }) => {
    const value = await crud.catalogValue('frame_gender');
    await open(page, '/catalogos?catalogo=frame_gender');
    const row = rowBySwitch(page, `Activo: ${value.label}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    await expectDeleteFlow(page, {
      buttonName: `Eliminar ${value.label}`,
      row,
      title: '¿Eliminar el valor?',
      message: `«${value.label}» dejará de verse en el panel y en la tienda y ya no se podrá asignar a productos. Su código (${value.code}) no se podrá volver a usar en este catálogo. No se puede deshacer.`,
      done: `Se eliminó «${value.label}».`,
      heading: 'Catálogos',
      request: { path: new RegExp(`^/v1/admin/catalogs/frame_gender/values/${value.code}$`) },
    });

    await reload(page);
    await expect(page.getByRole('button', { name: 'Para quién' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('link', { name: /^Editar / }).first()).toBeVisible({ timeout: 20_000 });
    await expect(rowBySwitch(page, `Activo: ${value.label}`)).toHaveCount(0);

    await open(page, `/catalogos/frame_gender/${value.code}/editar`);
    await expect(page.getByRole('alert')).toHaveText('No se encontró el valor: no existe o ya fue eliminado.', { timeout: 20_000 });
    await expect(page.locator('form')).toHaveCount(0);
  });
});
