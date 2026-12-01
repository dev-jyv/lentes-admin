// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Cambiar de categoría durante la creación', async ({ page }) => {
    // Intercepta el POST de creación: captura el body y aborta (no escribe en producción).
    const bodies: Record<string, unknown>[] = [];
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() === 'POST') {
        bodies.push(route.request().postDataJSON());
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await gotoProductos(page);
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form.getByRole('heading', { level: 2, name: 'Nuevo producto' })).toBeVisible();

    // 1. Llenar Nombre y Marca.
    await form.getByRole('textbox', { name: 'Nombre' }).fill('E2E-Cambio categoria');
    await form.getByLabel('Marca').selectOption({ index: 1 });

    // 2. Cambiar Categoría de lente a armazón y volver.
    const categoria = form.getByRole('combobox', { name: 'Categoría' });
    await categoria.selectOption('Armazón');

    // Armazón: campos de armazón visibles, los de lente ausentes (prod no tiene encabezados de sección).
    await expect(form.getByLabel('Ancho de lente (mm)')).toBeVisible();
    await expect(form.getByLabel('Forma')).toBeVisible();
    await expect(form.getByLabel('Piezas por caja')).toHaveCount(0);
    await expect(form.getByLabel('Tipo de lente')).toHaveCount(0);
    await expect(form.getByRole('checkbox', { name: 'Requiere receta' })).toHaveCount(0);
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue('E2E-Cambio categoria');
    await expect(form.getByLabel('Marca')).not.toHaveValue('');

    // Caso (b): armazón con medidas.
    await form.getByLabel('Ancho de lente (mm)').fill('52');
    await form.getByLabel('Puente (mm)').fill('18');
    await form.getByLabel('Varilla (mm)').fill('140');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toMatchObject({
      category: 'frame',
      name: 'E2E-Cambio categoria',
      requires_prescription: false,
      frame: { lens_width_mm: 52, bridge_mm: 18, temple_mm: 140 },
    });
    expect(bodies[0].pieces_per_box ?? null).toBeNull();
    expect(bodies[0].lens_type ?? null).toBeNull();

    // Volver a lente de contacto.
    await categoria.selectOption('Lente de contacto');
    await expect(form.getByLabel('Piezas por caja')).toBeVisible();
    await expect(form.getByLabel('Tipo de lente')).toBeVisible();
    await expect(form.getByRole('checkbox', { name: 'Requiere receta' })).toBeVisible();
    await expect(form.getByLabel('Ancho de lente (mm)')).toHaveCount(0);
    await expect(form.getByLabel('Forma')).toHaveCount(0);
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue('E2E-Cambio categoria');
    await expect(form.getByLabel('Marca')).not.toHaveValue('');

    // Caso (a): lente tras ida y vuelta, sin `frame`.
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toMatchObject({
      category: 'contact_lens',
      name: 'E2E-Cambio categoria',
      lens_type: 'spherical',
      pieces_per_box: 6,
      requires_prescription: true,
    });
    expect(bodies[1].frame ?? null).toBeNull();

    await form.getByRole('button', { name: 'Cancelar' }).click();
  });
});
