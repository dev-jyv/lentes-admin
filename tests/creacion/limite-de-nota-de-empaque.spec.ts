// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos, type Page } from '../fixtures';

const MAX = 160;

test.describe('Creación', () => {
  test('Límite de nota de empaque', async ({ page }) => {
    // BASE_URL es producción y los productos no se pueden borrar: se registran para retirarlos al final.
    const created: string[] = [];
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);

    async function fillLensForm(name: string, note: string) {
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      const form = page.getByRole('region', { name: 'Nuevo producto' });
      await expect(form).toBeVisible();
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');
      await form.getByRole('combobox', { name: 'Tipo de lente' }).selectOption('Esférico');
      await form.getByRole('combobox', { name: 'Reemplazo' }).selectOption('Diario');
      await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('30');
      await form.getByRole('textbox', { name: 'Nota de empaque (máx. 160)' }).fill(note);
      return form;
    }

    try {
      await gotoProductos(page);

      // 1. Lente con 160 caracteres en "Nota de empaque (máx. 160)" y guardar.
      const name160 = `E2E-Nota ${Date.now()}`;
      const note160 = 'a'.repeat(MAX);
      const form160 = await fillLensForm(name160, note160);
      // Hallazgo: el input NO tiene `maxlength` (verificado en vivo: atributo ausente, maxLength = -1).
      const noteInput160 = form160.getByRole('textbox', { name: 'Nota de empaque (máx. 160)' });
      await expect(noteInput160).not.toHaveAttribute('maxlength', /.*/);
      await expect(noteInput160).toHaveValue(note160);

      const req160 = page.waitForRequest(isCreate);
      const res160 = page.waitForResponse((r) => isCreate(r.request()));
      await form160.getByRole('button', { name: 'Guardar' }).click();
      expect((await req160).postDataJSON().package_note).toBe(note160);
      const response160 = await res160;
      if (response160.ok()) created.push(name160);
      // Esperado: 160 se guarda y el formulario se cierra.
      expect(response160.status()).toBe(201);
      await expect(form160).toBeHidden();
      await expect(page.getByRole('row', { name: new RegExp(name160) })).toBeVisible();

      // 2. Repetir con 161.
      const name161 = `E2E-Nota ${Date.now()}`;
      const note161 = 'a'.repeat(MAX + 1);
      const form161 = await fillLensForm(name161, note161);
      // Sin `maxlength` el valor no se trunca: los 161 caracteres llegan a la API.
      await expect(form161.getByRole('textbox', { name: 'Nota de empaque (máx. 160)' })).toHaveValue(note161);

      const res161 = page.waitForResponse((r) => isCreate(r.request()));
      await form161.getByRole('button', { name: 'Guardar' }).click();
      const response161 = await res161;
      // Si la API lo aceptara, se retira igualmente (en finally) y el test falla.
      if (response161.ok()) created.push(name161);

      // Esperado: la API responde 400, se muestra el mensaje y el formulario sigue abierto.
      expect(response161.status()).toBe(400);
      await expect(form161.getByRole('alert')).toBeVisible();
      await expect(form161).toBeVisible();
    } finally {
      await retire(page, created);
    }
  });
});

/** Retira (desactiva) los productos E2E creados: "Editar" → desmarcar "Activo" → "Guardar". */
async function retire(page: Page, names: string[]) {
  if (!names.length) return;
  await gotoProductos(page);
  for (const name of names) {
    const row = page.getByRole('row', { name: new RegExp(name) });
    if (!(await row.count())) continue;
    await row.getByRole('button', { name: 'Editar' }).click();
    const edit = page.getByRole('region', { name: 'Editar producto' });
    await edit.getByRole('checkbox', { name: 'Activo (visible en la tienda)' }).uncheck();
    await edit.getByRole('button', { name: 'Guardar' }).click();
    await expect(row.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
  }
}
