// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, expectToggleFlow } from '../support/crud';

test.describe('Micas — Tratamientos', () => {
  test('Activar y desactivar con el interruptor (Cancelar y Escape no cambian nada)', async ({ page, crud }) => {
    const tr = await crud.treatment({ active: false });
    const request = { method: 'PATCH', path: new RegExp(`^/v1/admin/lens-treatments/${tr.id}$`) };
    await open(page, '/micas?pestana=tratamientos');

    await expectToggleFlow(page, {
      switchName: `Activo: ${tr.name}`,
      title: '¿Activar el tratamiento?',
      message: `«${tr.name}» volverá a ofrecerse al elegir micas en la tienda.`,
      confirm: 'Activar',
      done: `Se activó «${tr.name}».`,
      request,
    });
    await expectToggleFlow(page, {
      switchName: `Activo: ${tr.name}`,
      title: '¿Desactivar el tratamiento?',
      message: `«${tr.name}» dejará de ofrecerse al elegir micas; en los carritos que ya lo llevan quedará como no disponible. Puedes volver a activarlo cuando quieras.`,
      confirm: 'Desactivar',
      done: `Se desactivó «${tr.name}».`,
      request,
    });
    await reload(page);
    await expect(page.getByRole('switch', { name: `Activo: ${tr.name}`, exact: true })).not.toBeChecked({ timeout: 20_000 });
  });
});
