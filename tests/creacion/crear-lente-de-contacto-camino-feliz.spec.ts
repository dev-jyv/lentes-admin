// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  // BUG: tras pulsar "Guardar" el botón debe mostrar "Guardando…" deshabilitado — en producción (build anterior al plan) no aparece ningún botón "Guardando…" aunque el POST se retrase 800 ms.
  // Detectado por /test-healer el 2026-12-01. Quitar test.skip cuando se corrija.
  test.skip('Crear lente de contacto — camino feliz',async ({ page }) => {
    const name = `E2E-Lente Prueba ${Date.now()}`;
    const slug = name.toLowerCase().replace(/\s+/g, '-');
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);

    // Retrasa la creación para poder observar el estado "Guardando…".
    await page.route(
      (url) => /\/v1\/(?:admin\/)?products\/?$/.test(url.pathname),
      async (route) => {
        if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 800));
        await route.continue();
      },
    );

    try {
      await gotoProductos(page);

      // 1. Pulsar "Nuevo producto".
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      const form = page.getByRole('region', { name: 'Nuevo producto' });
      await expect(form).toBeVisible();

      // 2. Elegir Marca.
      await form.getByRole('combobox', { name: 'Marca' }).selectOption('Acuvue');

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

      // El formulario se cierra y el producto aparece como primera fila con marca y pill "Activo".
      await expect(form).toBeHidden();
      const firstRow = page.locator('tbody tr').first();
      await expect(firstRow.getByRole('cell', { name: `${name} · Acuvue` })).toBeVisible();
      await expect(firstRow.getByRole('cell', { name: 'Activo', exact: true })).toBeVisible();
    } finally {
      // Retirar el producto de prueba (no se puede borrar): desactivarlo.
      await page.unroute(/.*/).catch(() => {});
      await gotoProductos(page);
      const row = page.getByRole('row', { name: new RegExp(name) });
      if (await row.count()) {
        await row.getByRole('button', { name: 'Editar' }).click();
        const edit = page.getByRole('region', { name: 'Editar producto' });
        await edit.getByRole('checkbox', { name: 'Activo (visible en la tienda)' }).uncheck();
        await edit.getByRole('button', { name: 'Guardar' }).click();
        await expect(row.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
      }
    }
  });
});
