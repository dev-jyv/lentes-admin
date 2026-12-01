// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Slug duplicado', async ({ page }) => {
    const name = `E2E-Duplicado ${Date.now()}`;
    const isCreate = (r: { request(): { method(): string }; url(): string }) =>
      r.request().method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    let created = false;

    try {
      await gotoProductos(page);

      // Precondición: leer un slug ya existente desde la UI (sin crear datos extra).
      const rows = page.locator('tbody tr');
      await expect(rows.first()).toBeVisible();
      const e2eRow = rows.filter({ hasText: /^\s*E2E-/ }).first();
      const sourceRow = (await e2eRow.count()) ? e2eRow : rows.first();
      await sourceRow.getByRole('button', { name: 'Editar' }).click();
      const edit = page.getByRole('region', { name: 'Editar producto' });
      await expect(edit).toBeVisible();
      const existingSlug = await edit.getByRole('textbox', { name: 'Slug (URL)' }).inputValue();
      expect(existingSlug).not.toBe('');
      await edit.getByRole('button', { name: 'Cancelar' }).click();
      await expect(edit).toBeHidden();

      const rowCount = await rows.count();

      // 1. Crear otro producto con el mismo slug y guardar.
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      const form = page.getByRole('region', { name: 'Nuevo producto' });
      await expect(form).toBeVisible();
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      // Primero el Nombre y luego el Slug (el nombre autogenera el slug).
      await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
      await form.getByRole('textbox', { name: 'Slug (URL)' }).fill(existingSlug);

      const responsePromise = page.waitForResponse(isCreate);
      await form.getByRole('button', { name: 'Guardar' }).click();
      const response = await responsePromise;
      created = response.status() === 201;

      // Esperado: 409.
      expect(response.status()).toBe(409);

      // Alerta con el detail de la API o el mensaje por defecto.
      const problem = (await response.json().catch(() => null)) as { detail?: string; title?: string } | null;
      const expectedMessage =
        problem?.detail ?? problem?.title ?? 'No se pudo guardar el producto (¿slug repetido?).';
      await expect(form.getByRole('alert')).toHaveText(expectedMessage);

      // El formulario sigue abierto con los datos.
      await expect(form).toBeVisible();
      await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(name);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(existingSlug);

      // "Guardar" se rehabilita y no se agrega fila.
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();
      await expect(rows).toHaveCount(rowCount);

      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
    } finally {
      // Salvaguarda: si la API creó el producto (201), retirarlo (desactivarlo).
      if (created) {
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
    }
  });
});
