// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('Cancelar la edición', async ({ page }) => {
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

    // Primera fila "E2E-"; si no hay, la primera fila.
    const e2e = filas.filter({ hasText: /^\s*E2E-/ });
    const fila = (await e2e.count()) > 0 ? e2e.first() : filas.first();
    const textoFila = (await fila.innerText()).replace(/\s+/g, ' ');

    const form = page.getByRole('region', { name: 'Editar producto' });
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug' });
    const marca = form.getByRole('combobox', { name: 'Marca' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });
    const ancho = form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' });
    const piezas = form.getByRole('spinbutton', { name: /Piezas por caja/ });

    // 1. "Editar", leer originales, cambiar campos y pulsar "Cancelar".
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(nombre).toHaveValue(/.+/);

    const medida = (await ancho.count()) > 0 ? ancho : piezas;
    await expect(medida).toHaveValue(/.+/);

    const orig = {
      nombre: await nombre.inputValue(),
      slug: await slug.inputValue(),
      marca: await marca.inputValue(),
      descripcion: await descripcion.inputValue(),
      activo: await activo.isChecked(),
      medida: await medida.inputValue(),
    };

    // Elegir otra marca distinta de la actual.
    const otraMarca = await marca
      .locator('option:not([disabled])')
      .evaluateAll(
        (opts, actual) =>
          (opts as HTMLOptionElement[]).find((o) => o.value && o.value !== actual)?.value ?? null,
        orig.marca,
      );

    await nombre.fill('E2E-Nombre temporal');
    await slug.fill('e2e-slug-temporal');
    if (otraMarca) await marca.selectOption(otraMarca);
    await descripcion.fill('E2E-Descripción temporal');
    await activo.setChecked(!orig.activo);
    await medida.fill(orig.medida === '9' ? '8' : '9');

    await form.getByRole('button', { name: 'Cancelar' }).click();

    // Esperado: formulario cerrado, fila igual y nada enviado.
    await expect(form).toBeHidden();
    expect((await fila.innerText()).replace(/\s+/g, ' ')).toBe(textoFila);
    expect(puts).toBe(0);

    // 2. Reabrir "Editar" en la misma fila: valores originales.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(nombre).toHaveValue(orig.nombre);
    await expect(slug).toHaveValue(orig.slug);
    await expect(marca).toHaveValue(orig.marca);
    await expect(descripcion).toHaveValue(orig.descripcion);
    if (orig.activo) {
      await expect(activo).toBeChecked();
    } else {
      await expect(activo).not.toBeChecked();
    }
    await expect(medida).toHaveValue(orig.medida);

    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
    expect(puts).toBe(0);
  });
});
