// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Eliminación (retiro lógico)', () => {
  test('Reactivar un producto', async ({ page }) => {
    const isPut = (r: { method(): string; url(): string }) =>
      r.method() === 'PUT' && /\/v1\/admin\/products\/[^/?]+$/.test(r.url().split('?')[0]);

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Producción: solo se usa la primera fila "E2E-" con estado "Inactivo". Nunca otras.
    const textos = (await filas.allInnerTexts()).map((t) => t.trim());
    const indice = textos.findIndex((t) => t.startsWith('E2E-') && /Inactivo/.test(t));
    test.skip(indice === -1, 'No hay productos de prueba E2E- inactivos para reactivar');

    const fila = filas.nth(indice);
    const form = page.getByRole('region', { name: 'Editar producto' });
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });

    try {
      // 1. "Editar" un producto inactivo.
      await fila.getByRole('button', { name: 'Editar' }).click();
      await expect(form).toBeVisible();

      // 2. Marcar "Activo (visible en la tienda)".
      await activo.check();

      // 3. Guardar.
      const respuesta = page.waitForResponse((r) => isPut(r.request()));
      await form.getByRole('button', { name: 'Guardar' }).click();
      const res = await respuesta;
      expect(res.ok()).toBe(true);
      expect(res.request().postDataJSON().active).toBe(true);

      // Esperado: el formulario se cierra y la fila vuelve a "Activo".
      await expect(form).toBeHidden();
      await expect(fila.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible();
    } finally {
      // Salvaguarda: el producto E2E- nunca debe quedar activo en la tienda.
      if (await form.isVisible().catch(() => false)) {
        await form.getByRole('button', { name: 'Cancelar' }).click().catch(() => {});
      }
      if (await fila.getByRole('cell', { name: 'Activo', exact: true }).count().catch(() => 0)) {
        await fila.getByRole('button', { name: 'Editar' }).click();
        await activo.uncheck();
        await form.getByRole('button', { name: 'Guardar' }).click();
        await expect(fila.getByRole('cell', { name: 'Inactivo', exact: true })).toBeVisible();
      }
    }
  });
});
