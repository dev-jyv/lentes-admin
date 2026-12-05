// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, expectToggleFlow } from '../support/crud';

test.describe('Catálogos', () => {
  test('Desactivar y activar un valor con el interruptor (Cancelar y Escape no cambian nada)', async ({ page, crud }) => {
    // Solo un valor propio: desactivar uno ajeno lo ocultaría a las demás pruebas.
    const value = await crud.catalogValue('frame_rim');
    const request = { method: 'PATCH', path: new RegExp(`^/v1/admin/catalogs/frame_rim/values/${value.code}$`) };
    await open(page, '/catalogos?catalogo=frame_rim');

    await expectToggleFlow(page, {
      switchName: `Activo: ${value.label}`,
      title: '¿Desactivar el valor?',
      message: `«${value.label}» dejará de ofrecerse en los filtros y el megamenú de la tienda y en los formularios del panel. Los productos que ya lo tienen lo conservan.`,
      confirm: 'Desactivar',
      done: `Se desactivó «${value.label}».`,
      request,
    });
    // Oculto también para la tienda.
    const publicCodes = async () =>
      ((await crud.publicGet('/v1/catalogs')).body as Record<string, { code: string }[]>).frame_rim.map((v) => v.code);
    await expect.poll(publicCodes).not.toContain(value.code);

    await reload(page);
    await expect(page.getByRole('switch', { name: `Activo: ${value.label}`, exact: true })).not.toBeChecked({ timeout: 20_000 });

    await expectToggleFlow(page, {
      switchName: `Activo: ${value.label}`,
      title: '¿Activar el valor?',
      message: `«${value.label}» volverá a ofrecerse en los filtros y el megamenú de la tienda y en los formularios del panel.`,
      confirm: 'Activar',
      done: `Se activó «${value.label}».`,
      request,
    });
    await expect.poll(publicCodes).toContain(value.code);
  });
});
