// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, expectSaved, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Crear armazón — camino feliz', async ({ page, e2eProducts }) => {
    const stamp = Date.now();
    const name = `E2E-Armazón ${stamp}`;
    const slug = `e2e-armazon-${stamp}`;
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    e2eProducts.track(name);

    await gotoProductos(page);

    // 1. "Nuevo producto".
    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();
    const form = page.locator('form');

    // 2. Categoría = armazón.
    await form.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');

    // Esperado: el formulario cambia a campos de armazón y "Requiere receta" desaparece.
    await expect(form.getByRole('combobox', { name: 'Forma' })).toBeVisible();
    await expect(form.getByRole('checkbox', { name: 'Requiere receta' })).toHaveCount(0);

    // 3. Marca (la primera disponible), Nombre y revisar Slug.
    const marca = form.getByRole('combobox', { name: 'Marca' });
    await marca.selectOption({ index: 1 });
    const brand = (await marca.locator('option:checked').innerText()).trim();
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(slug);

    // 4. "Características".
    await form.getByRole('combobox', { name: 'Forma' }).selectOption('Aviador');
    await form.getByRole('combobox', { name: 'Material del armazón' }).selectOption('Metal');
    await form.getByRole('combobox', { name: 'Aro', exact: true }).selectOption('Semi al aire');
    await form.getByRole('combobox', { name: 'Para quién' }).selectOption('Mujer');
    await form.getByRole('combobox', { name: 'Talla' }).selectOption('Mediana');
    await form.getByRole('combobox', { name: 'Bisagras de resorte' }).selectOption('Sí');
    await form.getByRole('combobox', { name: 'Plaquetas ajustables' }).selectOption('No');

    // 5. "Medidas".
    await form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' }).fill('52');
    await form.getByRole('spinbutton', { name: 'Puente (mm)' }).fill('18');
    await form.getByRole('spinbutton', { name: 'Varilla (mm)' }).fill('140');

    // 6. "Guardar".
    const requestPromise = page.waitForRequest(isCreate);
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: la API recibe requires_prescription=false.
    const body = (await requestPromise).postDataJSON();
    expect(body.category).toBe('frame');
    expect(body.name).toBe(name);
    expect(body.slug).toBe(slug);
    expect(body.requires_prescription).toBe(false);
    expect(body.frame).toMatchObject({
      shape: 'aviator',
      material: 'metal',
      rim: 'semi',
      gender: 'women',
      size: 'medium',
      spring_hinges: true,
      adjustable_nose_pads: false,
      lens_width_mm: 52,
      bridge_mm: 18,
      temple_mm: 140,
    });

    // Esperado: vuelve a la lista con el aviso y la fila nueva primero: marca, categoría con la Forma
    // debajo y el interruptor en "Activo".
    await expectSaved(page, name);
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow.getByRole('cell').first()).toContainText(`${name} · ${brand}`);
    await expect(firstRow.getByRole('cell').nth(1)).toHaveText(/^\s*Armazón\s*Aviador\s*$/);
    await expect(firstRow.getByRole('switch', { name: `Activo: ${name}` })).toBeChecked();
  });
});
