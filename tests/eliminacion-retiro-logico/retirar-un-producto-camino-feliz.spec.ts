// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Eliminación (retiro lógico)', () => {
  test('Retirar un producto — camino feliz', async ({ page }) => {
    const isPut = (r: { method(): string; url(): string }) =>
      r.method() === 'PUT' && /\/v1\/admin\/products\/[^/?]+$/.test(r.url().split('?')[0]);

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Producción: solo se usa la primera fila de prueba "E2E-". Nunca otras.
    const textos = (await filas.allInnerTexts()).map((t) => t.trim());
    const indice = textos.findIndex((t) => t.startsWith('E2E-'));
    test.skip(indice === -1, 'No hay productos de prueba E2E- para retirar');
    const totalAntes = textos.length;

    const fila = filas.nth(indice);
    const form = page.getByRole('region', { name: 'Editar producto' });
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });

    try {
      // Precondición: el producto E2E- debe estar activo.
      if (await fila.getByRole('cell', { name: 'Inactivo', exact: true }).count()) {
        await fila.getByRole('button', { name: 'Editar' }).click();
        await expect(form).toBeVisible();
        await activo.check();
        const activar = page.waitForResponse((r) => isPut(r.request()));
        await form.getByRole('button', { name: 'Guardar' }).click();
        expect((await activar).ok()).toBe(true);
        await expect(form).toBeHidden();
      }
      await expect(fila.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible();

      // 1. "Editar".
      await fila.getByRole('button', { name: 'Editar' }).click();
      await expect(form).toBeVisible();

      // 2. Desmarcar "Activo (visible en la tienda)".
      await activo.uncheck();

      // 3. "Guardar".
      const respuesta = page.waitForResponse((r) => isPut(r.request()));
      await form.getByRole('button', { name: 'Guardar' }).click();
      const res = await respuesta;
      expect(res.ok()).toBe(true);
      expect(res.request().postDataJSON().active).toBe(false);

      // Esperado: el formulario se cierra; la fila sigue con estado "Inactivo".
      await expect(form).toBeHidden();
      await expect(filas).toHaveCount(totalAntes);
      await expect(fila.getByRole('cell', { name: 'Inactivo', exact: true })).toBeVisible();

      // Al reabrir, la casilla está desmarcada.
      await fila.getByRole('button', { name: 'Editar' }).click();
      await expect(form).toBeVisible();
      await expect(activo).not.toBeChecked();
      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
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
