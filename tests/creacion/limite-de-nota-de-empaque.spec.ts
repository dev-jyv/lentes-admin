// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, expectSaved, gotoNuevoProducto, productRow } from '../fixtures';

const MAX = 160;

test.describe('Creación', () => {
  test('Límite de nota de empaque', async ({ page, e2eProducts }) => {
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    const form = page.locator('form');

    async function fillLensForm(name: string, note: string) {
      e2eProducts.track(name);
      await gotoNuevoProducto(page);
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');
      await form.getByRole('combobox', { name: 'Tipo de lente' }).selectOption('Esférico');
      await form.getByRole('combobox', { name: 'Reemplazo' }).selectOption('Diario');
      await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('30');
      await form.getByRole('textbox', { name: 'Nota de empaque (máx. 160)' }).fill(note);
    }

    // 1. Lente con 160 caracteres en "Nota de empaque (máx. 160)" y guardar.
    const name160 = `E2E-Nota ${Date.now()}`;
    const note160 = 'a'.repeat(MAX);
    await fillLensForm(name160, note160);
    // Hallazgo: el input NO tiene `maxlength` (atributo ausente, maxLength = -1).
    const noteInput = form.getByRole('textbox', { name: 'Nota de empaque (máx. 160)' });
    await expect(noteInput).not.toHaveAttribute('maxlength', /.*/);
    await expect(noteInput).toHaveValue(note160);

    const req160 = page.waitForRequest(isCreate);
    const res160 = page.waitForResponse((r) => isCreate(r.request()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await req160).postDataJSON().package_note).toBe(note160);
    // Esperado: 160 se guarda y vuelve a la lista.
    expect((await res160).status()).toBe(201);
    await expectSaved(page, name160);
    await expect(productRow(page, name160)).toBeVisible();

    // 2. Repetir con 161.
    const name161 = `E2E-Nota ${Date.now()}`;
    const note161 = 'a'.repeat(MAX + 1);
    await fillLensForm(name161, note161);
    // Sin `maxlength` el valor no se trunca: los 161 caracteres llegan a la API.
    await expect(noteInput).toHaveValue(note161);

    const res161 = page.waitForResponse((r) => isCreate(r.request()));
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: la API responde 400, se muestra el mensaje y el formulario sigue en su página.
    expect((await res161).status()).toBe(400);
    await expect(form.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/productos\/nuevo$/);
  });
});
