// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, productRow } from '../fixtures';

test.describe('Edición', () => {
  test('Abrir edición', async ({ page, e2eProducts }) => {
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

    // Precondición: un armazón de prueba inactivo con medidas y garantía.
    const product = await e2eProducts.create({
      category: 'frame',
      label: 'Armazón Full',
      description: 'Descripción E2E',
      frame: { includes: ['warranty'], warranty_months: 12 },
    });

    await gotoProductos(page);
    const fila = productRow(page, product.name);
    await expect(fila).toBeVisible();
    const textoFila = (await fila.innerText()).replace(/\s+/g, ' ');

    // 1. En la fila pulsar el enlace "Editar": abre su propia ruta.
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/editar$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Editar producto' })).toBeVisible();
    // Debajo del título, quién lo creó.
    await expect(page.getByText(/^Creado por /)).toBeVisible();

    // Esperado: campos precargados contra la fila.
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    await expect(nombre).toHaveValue(product.name);
    expect(textoFila).toContain(product.name);
    await expect(slug).toHaveValue(product.slug);

    const marca = form.getByRole('combobox', { name: 'Marca' });
    await expect(marca).toHaveValue(product.brand.id);
    const textoMarca = (await marca.locator('option:checked').innerText()).trim();
    expect(textoMarca).not.toBe('Elegir…');
    expect(textoFila).toContain(textoMarca);

    await expect(form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' })).toHaveValue('52');
    await expect(form.getByRole('spinbutton', { name: 'Puente (mm)' })).toHaveValue('18');
    await expect(form.getByRole('spinbutton', { name: 'Varilla (mm)' })).toHaveValue('140');
    await expect(form.getByRole('checkbox', { name: 'Garantía' })).toBeChecked();
    await expect(form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' })).toHaveValue('12');
    await expect(form.getByRole('textbox', { name: 'Descripción' })).toHaveValue('Descripción E2E');
    // Producto de prueba inactivo.
    await expect(form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' })).not.toBeChecked();

    // Esperado: Categoría deshabilitada con su hint.
    await expect(form.getByRole('combobox', { name: 'Categoría' })).toBeDisabled();
    await expect(form.getByText('La categoría no se puede cambiar después de crear el producto.')).toBeVisible();

    // Esperado: el Slug no se autogenera al cambiar el nombre.
    await nombre.fill('E2E-Nombre cambiado');
    await expect(slug).toHaveValue(product.slug);

    // Solo lectura: volver sin guardar y verificar que no hubo envíos.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    await expect(fila).toBeVisible();
    expect(puts).toBe(0);
  });
});
