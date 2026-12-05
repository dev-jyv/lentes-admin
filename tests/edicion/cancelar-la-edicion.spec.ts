// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, productRow } from '../fixtures';

test.describe('Edición', () => {
  test('Cancelar la edición', async ({ page, e2eProducts }) => {
    // Salvaguarda: contar y abortar cualquier PUT de edición.
    let puts = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        await route.abort();
      } else {
        await route.continue();
      }
    });

    const product = await e2eProducts.create({ description: 'Descripción original E2E' });

    await gotoProductos(page);
    const fila = productRow(page, product.name);
    await expect(fila).toBeVisible();
    const textoFila = (await fila.innerText()).replace(/\s+/g, ' ');

    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug' });
    const marca = form.getByRole('combobox', { name: 'Marca' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });
    const piezas = form.getByRole('spinbutton', { name: 'Piezas por caja' });

    // 1. "Editar", leer originales, cambiar campos y pulsar "Cancelar".
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(product.name);

    const orig = {
      nombre: await nombre.inputValue(),
      slug: await slug.inputValue(),
      marca: await marca.inputValue(),
      descripcion: await descripcion.inputValue(),
      activo: await activo.isChecked(),
      piezas: await piezas.inputValue(),
    };

    // Elegir otra marca distinta de la actual.
    const otraMarca = await marca
      .locator('option:not([disabled])')
      .evaluateAll(
        (opts, actual) => (opts as HTMLOptionElement[]).find((o) => o.value && o.value !== actual)?.value ?? null,
        orig.marca,
      );

    await nombre.fill('E2E-Nombre temporal');
    await slug.fill('e2e-slug-temporal');
    if (otraMarca) await marca.selectOption(otraMarca);
    await descripcion.fill('E2E-Descripción temporal');
    await activo.setChecked(!orig.activo);
    await piezas.fill(orig.piezas === '9' ? '8' : '9');

    await form.getByRole('link', { name: 'Cancelar' }).click();

    // Esperado: vuelve a la lista sin aviso de guardado, la fila igual y nada enviado.
    await expect(page).toHaveURL(/\/productos$/);
    await expect(fila).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('');
    expect((await fila.innerText()).replace(/\s+/g, ' ')).toBe(textoFila);
    expect(puts).toBe(0);

    // 2. Reabrir "Editar" en la misma fila: valores originales.
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(orig.nombre);
    await expect(slug).toHaveValue(orig.slug);
    await expect(marca).toHaveValue(orig.marca);
    await expect(descripcion).toHaveValue(orig.descripcion);
    if (orig.activo) {
      await expect(activo).toBeChecked();
    } else {
      await expect(activo).not.toBeChecked();
    }
    await expect(piezas).toHaveValue(orig.piezas);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    expect(puts).toBe(0);
  });
});
