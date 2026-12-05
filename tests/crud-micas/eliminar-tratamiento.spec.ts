// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, rowBySwitch, expectDeleteFlow } from '../support/crud';

test.describe('Micas — Tratamientos', () => {
  test('Eliminar un tratamiento con confirmación', async ({ page, crud }) => {
    const tr = await crud.treatment();
    await open(page, '/micas?pestana=tratamientos');
    const row = rowBySwitch(page, `Activo: ${tr.name}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    await expectDeleteFlow(page, {
      buttonName: `Eliminar ${tr.name}`,
      row,
      title: '¿Eliminar el tratamiento?',
      message: `«${tr.name}» dejará de verse en el panel y en la tienda; en los carritos que ya lo llevan quedará como no disponible. Los pedidos que ya lo incluyen no cambian. No se puede deshacer.`,
      done: `Se eliminó «${tr.name}».`,
      heading: 'Micas',
      request: { path: new RegExp(`^/v1/admin/lens-treatments/${tr.id}$`) },
    });

    await reload(page);
    await expect(page.getByRole('button', { name: 'Tratamientos' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Tratamientos' })).toBeVisible();
    await expect(rowBySwitch(page, `Activo: ${tr.name}`)).toHaveCount(0);

    await open(page, `/micas/tratamientos/${tr.id}/editar`);
    await expect(page.getByRole('alert')).toHaveText('No se encontró el tratamiento: no existe o ya fue eliminado.', { timeout: 20_000 });
    await expect(page.locator('form')).toHaveCount(0);
  });
});
