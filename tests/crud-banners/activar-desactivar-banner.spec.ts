// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, expectToggleFlow, rowBySwitch } from '../support/crud';

test.describe('Banners del home', () => {
  test('Activar y desactivar con el interruptor (Cancelar y Escape no cambian nada)', async ({ page, crud }) => {
    // Se crea inactivo y se deja inactivo al final: solo está a la vista de la tienda unos segundos.
    const banner = await crud.banner({ active: false });
    const request = { method: 'PATCH', path: new RegExp(`^/v1/admin/home/banners/${banner.id}$`) };
    await open(page, '/home');

    await expectToggleFlow(page, {
      switchName: `Activo: ${banner.title}`,
      title: '¿Activar el banner?',
      message: `«${banner.title}» volverá a verse en la tienda mientras esté en su vigencia.`,
      confirm: 'Activar',
      done: `Se activó «${banner.title}».`,
      request,
    });
    // Activo y sin fechas: queda "Vigente".
    await expect(rowBySwitch(page, `Activo: ${banner.title}`)).toContainText('Vigente');

    await expectToggleFlow(page, {
      switchName: `Activo: ${banner.title}`,
      title: '¿Desactivar el banner?',
      message: `«${banner.title}» dejará de verse en la tienda. Puedes volver a activarlo cuando quieras.`,
      confirm: 'Desactivar',
      done: `Se desactivó «${banner.title}».`,
      request,
    });
    await reload(page);
    await expect(page.getByRole('switch', { name: `Activo: ${banner.title}`, exact: true })).not.toBeChecked({ timeout: 20_000 });
  });
});
