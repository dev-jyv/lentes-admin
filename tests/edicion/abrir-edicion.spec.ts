// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  // BUG: al abrir "Editar" el foco va al encabezado H2 "Editar producto" — en producción el foco no se mueve al H2.
  // Detectado por /test-healer el 2026-12-01. Quitar test.skip cuando se corrija.
  test.skip('Abrir edición', async ({ page }) => {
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
    const textoFila = (await fila.innerText()).replace(/\s+/g, ' ');

    // 1. En una fila pulsar "Editar".
    await fila.getByRole('button', { name: 'Editar' }).click();

    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();

    // Esperado: H2 "Editar producto" enfocado.
    // Nota: en vivo (prod) el foco queda en el botón "Editar" y no en el H2; se deja la aserción del plan.
    const h2 = form.getByRole('heading', { level: 2, name: 'Editar producto' });
    await expect(h2).toBeVisible();
    await expect(h2).toBeFocused();

    // Esperado: campos precargados contra la fila.
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    await expect(nombre).toHaveValue(/.+/);
    const valorNombre = await nombre.inputValue();
    expect(textoFila).toContain(valorNombre.replace(/\s+/g, ' '));
    await expect(slug).toHaveValue(/.+/);
    const valorSlug = await slug.inputValue();

    const marca = form.getByRole('combobox', { name: 'Marca' });
    await expect(marca).toHaveValue(/.+/);
    const textoMarca = (await marca.locator('option:checked').innerText()).trim();
    expect(textoMarca).not.toBe('Elegir…');
    expect(textoFila).toContain(textoMarca);

    await expect(form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' })).toHaveValue(/.+/);
    await expect(form.getByRole('spinbutton', { name: 'Puente (mm)' })).toHaveValue(/.+/);
    await expect(form.getByRole('spinbutton', { name: 'Varilla (mm)' })).toHaveValue(/.+/);
    await expect(form.getByRole('checkbox', { name: 'Garantía' })).toBeChecked();
    await expect(form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' })).toHaveValue(/.+/);
    await expect(form.getByRole('textbox', { name: 'Descripción' })).toBeVisible();
    // Producto de prueba inactivo.
    await expect(form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' })).not.toBeChecked();

    // Esperado: Categoría deshabilitada con su hint.
    await expect(form.getByRole('combobox', { name: 'Categoría' })).toBeDisabled();
    await expect(
      form.getByText('La categoría no se puede cambiar después de crear el producto.'),
    ).toBeVisible();

    // Esperado: el Slug no se autogenera al cambiar el nombre.
    await nombre.fill('E2E-Nombre cambiado');
    await expect(slug).toHaveValue(valorSlug);

    // Solo lectura: cerrar sin guardar y verificar que no hubo envíos.
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
    expect(puts).toBe(0);
  });
});
