// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoNuevoProducto } from '../fixtures';

test.describe('Creación', () => {
  test('Slug duplicado', async ({ page, e2eProducts }) => {
    const name = `E2E-Duplicado ${Date.now()}`;
    const isCreate = (r: { request(): { method(): string }; url(): string }) =>
      r.request().method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    // Salvaguarda: si la API lo creara (201), se elimina al terminar.
    e2eProducts.track(name);

    // Precondición: un producto de prueba ya existente cuyo slug se va a repetir.
    const existing = await e2eProducts.create();

    // 1. Crear otro producto con el mismo slug y guardar.
    await gotoNuevoProducto(page);
    const form = page.locator('form');
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    // Primero el Nombre y luego el Slug (el nombre autogenera el slug).
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill(existing.slug);

    const responsePromise = page.waitForResponse(isCreate);
    await form.getByRole('button', { name: 'Guardar' }).click();
    const response = await responsePromise;

    // Esperado: 409.
    expect(response.status()).toBe(409);

    // Alerta con el detail de la API o el mensaje por defecto.
    const problem = (await response.json().catch(() => null)) as { detail?: string; title?: string } | null;
    const expectedMessage =
      problem?.detail ?? problem?.title ?? 'No se pudo guardar el producto (¿slug repetido?).';
    await expect(form.getByRole('alert')).toHaveText(expectedMessage);

    // Se queda en el formulario con los datos y "Guardar" se rehabilita.
    await expect(page).toHaveURL(/\/productos\/nuevo$/);
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(name);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(existing.slug);
    await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();

    // Al volver a la lista no hay un producto nuevo con ese nombre.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('switch', { name: `Activo: ${name}` })).toHaveCount(0);
  });
});
