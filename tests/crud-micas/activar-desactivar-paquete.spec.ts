// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, expectToggleFlow } from '../support/crud';

test.describe('Micas — Paquetes', () => {
  test('Activar y desactivar con el interruptor (Cancelar y Escape no cambian nada)', async ({ page, crud }) => {
    const pkg = await crud.lensPackage({ active: false });
    const request = { method: 'PATCH', path: new RegExp(`^/v1/admin/lens-packages/${pkg.id}$`) };
    await open(page, '/micas');

    await expectToggleFlow(page, {
      switchName: `Activo: ${pkg.name}`,
      title: '¿Activar el paquete?',
      message: `«${pkg.name}» volverá a ofrecerse al comprar un armazón.`,
      confirm: 'Activar',
      done: `Se activó «${pkg.name}».`,
      request,
    });
    await expectToggleFlow(page, {
      switchName: `Activo: ${pkg.name}`,
      title: '¿Desactivar el paquete?',
      message: `«${pkg.name}» dejará de ofrecerse al comprar un armazón, y los carritos que ya lo tienen no podrán pagarse hasta cambiarlo. Puedes volver a activarlo cuando quieras.`,
      confirm: 'Desactivar',
      done: `Se desactivó «${pkg.name}».`,
      request,
    });
    await reload(page);
    await expect(page.getByRole('switch', { name: `Activo: ${pkg.name}`, exact: true })).not.toBeChecked({ timeout: 20_000 });
  });
});
