// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, expectSaved, gotoNuevoProducto, productRow } from '../fixtures';

test.describe('Creación', () => {
  test('Armazón con todos los opcionales', async ({ page, e2eProducts }) => {
    const stamp = Date.now();
    const name = `E2E-Armazón Full ${stamp}`;
    const slug = `e2e-armazon-full-${stamp}`;
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    e2eProducts.track(name);

    await gotoNuevoProducto(page);
    const form = page.locator('form');
    await form.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');

    // 1. Llenar obligatorios de armazón.
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(slug);
    await form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' }).fill('52');
    await form.getByRole('spinbutton', { name: 'Puente (mm)' }).fill('18');
    await form.getByRole('spinbutton', { name: 'Varilla (mm)' }).fill('140');

    // 2. Alto de mica 28 ("Apto para progresivos:" pasa a "Sí").
    await expect(form.getByText('Apto para progresivos: —')).toBeVisible();
    await form.getByRole('spinbutton', { name: 'Alto de mica (mm, 20–60)' }).fill('28');
    await expect(form.getByText('Apto para progresivos: Sí')).toBeVisible();

    // 3. Ancho total 140, Peso 25.
    await form.getByRole('spinbutton', { name: 'Ancho total (mm, 100–160)' }).fill('140');
    await form.getByRole('spinbutton', { name: 'Peso (g, 5–80)' }).fill('25');

    // 4. Marcar casillas de "Qué incluye", incluida "Garantía", y Meses de garantía = 12.
    const includes = form.getByRole('group', { name: 'Qué incluye' });
    const garantia = includes.getByRole('checkbox', { name: 'Garantía' });
    await expect(garantia).toBeVisible();
    await expect(form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' })).toBeDisabled();
    for (const box of await includes.getByRole('checkbox').all()) {
      await box.check();
    }
    await expect(garantia).toBeChecked();
    await form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' }).fill('12');

    // 5. Guardar.
    const requestPromise = page.waitForRequest(isCreate);
    await form.getByRole('button', { name: 'Guardar' }).click();
    const response = await (await requestPromise).response();
    expect(response?.ok()).toBe(true);
    await expectSaved(page, name);

    // Esperado: al reabrir con "Editar" los valores persisten.
    const row = productRow(page, name);
    await expect(row).toBeVisible();
    await row.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Editar producto' })).toBeVisible();
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(name);
    await expect(form.getByRole('spinbutton', { name: 'Alto de mica (mm, 20–60)' })).toHaveValue('28');
    await expect(form.getByText('Apto para progresivos: Sí')).toBeVisible();
    await expect(form.getByRole('spinbutton', { name: 'Ancho total (mm, 100–160)' })).toHaveValue('140');
    await expect(form.getByRole('spinbutton', { name: 'Peso (g, 5–80)' })).toHaveValue('25');
    await expect(form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' })).toHaveValue('12');
    const editIncludes = form.getByRole('group', { name: 'Qué incluye' });
    await expect(editIncludes.getByRole('checkbox', { name: 'Garantía' })).toBeChecked();
    for (const box of await editIncludes.getByRole('checkbox').all()) {
      await expect(box).toBeChecked();
    }
  });
});
