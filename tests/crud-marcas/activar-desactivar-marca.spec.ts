// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, reload, open, rowBySwitch, expectToggleFlow } from '../support/crud';

const PATCH = (id: string) => ({ method: 'PATCH', path: new RegExp(`^/v1/admin/brands/${id}$`) });

test.describe('Marcas', () => {
  test('Desactivar y activar con el interruptor (Cancelar y Escape no cambian nada)', async ({ page, crud }) => {
    const brand = await crud.brand();
    await open(page, '/marcas');

    // 1. Desactivar: Cancelar, Escape y luego confirmar.
    await expectToggleFlow(page, {
      switchName: `Activa: ${brand.name}`,
      title: '¿Desactivar la marca?',
      message: `«${brand.name}» y todos sus productos dejarán de verse y de venderse en la tienda (puede tardar hasta 5 minutos). En el panel los productos se siguen viendo y editando. Puedes volver a activarla cuando quieras.`,
      confirm: 'Desactivar',
      done: `Se desactivó «${brand.name}».`,
      request: PATCH(brand.id),
    });
    await expect(rowBySwitch(page, `Activa: ${brand.name}`)).toContainText('Inactivo');

    // Persiste al recargar.
    await reload(page);
    await expect(page.getByRole('switch', { name: `Activa: ${brand.name}`, exact: true })).not.toBeChecked({ timeout: 20_000 });

    // 2. Activar de nuevo.
    await expectToggleFlow(page, {
      switchName: `Activa: ${brand.name}`,
      title: '¿Activar la marca?',
      message: `«${brand.name}» y sus productos activos volverán a verse en la tienda, y la marca se ofrecerá de nuevo al dar de alta productos.`,
      confirm: 'Activar',
      done: `Se activó «${brand.name}».`,
      request: PATCH(brand.id),
    });
    expect((await crud.call<{ active: boolean }>('GET', `/v1/admin/brands/${brand.id}`)).body.active).toBe(true);
  });
});
