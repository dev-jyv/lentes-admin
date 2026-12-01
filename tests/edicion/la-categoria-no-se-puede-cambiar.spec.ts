// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('La categoría no se puede cambiar', async ({ page }) => {
    // Salvaguarda (producción): contar y abortar cualquier PUT de edición.
    let puts = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Primera fila de prueba "E2E-"; si no hay, la primera fila.
    const e2e = filas.filter({ hasText: /^\s*E2E-/ });
    const fila = (await e2e.count()) > 0 ? e2e.first() : filas.first();

    // 1. "Editar" e intentar cambiar el select "Categoría".
    // Categoría de la fila elegida (columna "Categoría"), para esperar a que el formulario cargue.
    const columnas = await page.locator('thead th').allTextContents();
    const idxCategoria = columnas.findIndex((c) => c.trim() === 'Categoría');
    const categoriaFila = ((await fila.locator('td').nth(idxCategoria).textContent()) ?? '').trim();

    await fila.getByRole('button', { name: 'Editar' }).click();

    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();

    const categoria = form.getByRole('combobox', { name: 'Categoría' });
    await expect(categoria).toBeDisabled();
    await expect(
      form.getByText('La categoría no se puede cambiar después de crear el producto.'),
    ).toBeVisible();

    // El formulario pinta primero el valor por defecto; esperar a que refleje el producto elegido.
    await expect
      .poll(() => categoria.evaluate((s) => (s as HTMLSelectElement).selectedOptions[0]?.textContent?.trim()))
      .toBe(categoriaFila);

    const valorActual = await categoria.inputValue();
    const otra = await categoria
      .locator('option')
      .evaluateAll(
        (opts, actual) =>
          (opts as HTMLOptionElement[]).find((o) => o.value && o.value !== actual)?.value ?? null,
        valorActual,
      );
    const camposAntes = await form.getByRole('spinbutton').count();

    if (otra) {
      // Intento como usuario real (sin force): Playwright espera a que esté habilitado y expira.
      // Con force se escribiría el valor por script en un select disabled, algo que un usuario no puede hacer.
      await categoria.selectOption(otra, { timeout: 1000 }).catch(() => {});
    }

    // Esperado: el select está deshabilitado y no cambia.
    await expect(categoria).toBeDisabled();
    await expect(categoria).toHaveValue(valorActual);
    await expect(form.getByRole('spinbutton')).toHaveCount(camposAntes);

    // Solo lectura: cerrar sin guardar y verificar que no hubo envíos.
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
    expect(puts).toBe(0);
  });
});
