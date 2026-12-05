// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, expectSaved, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Crear lente de contacto — camino feliz', async ({ page, e2eProducts }) => {
    const name = `E2E-Lente Prueba ${Date.now()}`;
    const slug = name.toLowerCase().replace(/\s+/g, '-');
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    e2eProducts.track(name);

    // Retrasa la creación para poder observar el estado "Guardando…".
    await page.route(
      (url) => /\/v1\/(?:admin\/)?products\/?$/.test(url.pathname),
      async (route) => {
        if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 800));
        await route.continue();
      },
    );

    await gotoProductos(page);

    // 1. Pulsar "Nuevo producto".
    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();
    const form = page.locator('form');

    // 2. Elegir Marca (la primera disponible).
    const marca = form.getByRole('combobox', { name: 'Marca' });
    await marca.selectOption({ index: 1 });
    const brand = (await marca.locator('option:checked').innerText()).trim();

    // 3. Nombre (el slug se autogenera con el prefijo e2e-).
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(slug);

    // 4. Tipo de lente, Reemplazo, Piezas por caja = 30.
    await form.getByRole('combobox', { name: 'Tipo de lente' }).selectOption('Esférico');
    await form.getByRole('combobox', { name: 'Reemplazo' }).selectOption('Diario');
    await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('30');

    // 5. Opcionales.
    await form.getByRole('textbox', { name: 'Material' }).fill('Silicona hidrogel');
    await form.getByRole('spinbutton', { name: 'Contenido de agua (%)' }).fill('38.5');
    await form.getByRole('textbox', { name: 'Fabricante' }).fill('E2E Fabricante');
    await form.getByRole('combobox', { name: 'Bloqueo UV' }).selectOption('Sí');
    await form.getByRole('combobox', { name: 'Tinte de visibilidad' }).selectOption('No');
    await form.getByRole('textbox', { name: 'Nota de empaque (máx. 160)' }).fill('Caja de prueba E2E');
    await form.getByRole('textbox', { name: 'Descripción' }).fill('Producto de prueba E2E');

    // 6. Pulsar "Guardar".
    const requestPromise = page.waitForRequest(isCreate);
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: botón "Guardando…" deshabilitado.
    await expect(form.getByRole('button', { name: 'Guardando…' })).toBeDisabled();

    const body = (await requestPromise).postDataJSON();
    expect(JSON.stringify(body)).toContain(name);

    // Vuelve a la lista con el aviso; el producto es la primera fila, con su marca, tipo · reemplazo
    // debajo de la categoría y el interruptor en "Activo".
    await expectSaved(page, name);
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow.getByRole('cell').first()).toContainText(`${name} · ${brand}`);
    await expect(firstRow.getByRole('cell').nth(1)).toHaveText(/^\s*Lente de contacto\s*Esférico · Diario\s*$/);
    await expect(firstRow.getByRole('switch', { name: `Activo: ${name}` })).toBeChecked();
  });
});
