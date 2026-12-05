// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoNuevoProducto, type Page } from '../fixtures';

const REQUIRED = 'Este campo es obligatorio.';

// Salvaguarda: intercepta todo POST de creación antes de pulsar Guardar.
async function openForm(page: Page, onPost: (count: number) => 'abort' | 'bad-request') {
  const state = { posts: 0 };
  await page.route('**/v1/admin/products', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    state.posts++;
    if (onPost(state.posts) === 'abort') return route.abort();
    return route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        detail: 'El nombre no puede estar vacío (simulado).',
      }),
    });
  });

  await gotoNuevoProducto(page);
  const form = page.locator('form');
  return { form, state };
}

test.describe('Creación', () => {
  test('Validación: falta un obligatorio (Slug borrado)', async ({ page }) => {
    const { form, state } = await openForm(page, () => 'abort');

    // Variante: Marca + Nombre con Slug borrado.
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    await form.getByRole('textbox', { name: 'Nombre' }).fill('E2E Sin slug');
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill('');

    // 1. Enviar.
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByText('Revisa los campos obligatorios.')).toBeVisible();
    await expect(form.getByText(REQUIRED)).toHaveCount(1);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toBeFocused();
    expect(state.posts).toBe(0);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Validación: falta un obligatorio (sin Marca)', async ({ page }) => {
    const { form, state } = await openForm(page, () => 'abort');

    // Variante: Nombre + Slug sin Marca.
    await form.getByRole('textbox', { name: 'Nombre' }).fill('E2E Sin marca');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue('e2e-sin-marca');

    // 1. Enviar.
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByText('Revisa los campos obligatorios.')).toBeVisible();
    await expect(form.getByText(REQUIRED)).toHaveCount(1);
    await expect(form.getByRole('combobox', { name: 'Marca' })).toBeFocused();
    expect(state.posts).toBe(0);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Validación: falta un obligatorio (Nombre solo con espacios)', async ({ page }) => {
    const { form, state } = await openForm(page, () => 'bad-request');

    // Variante: Nombre solo con espacios (Slug explícito, porque el autogenerado quedaría vacío).
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    await form.getByRole('textbox', { name: 'Nombre' }).fill('   ');
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill('e2e-solo-espacios');

    // 1. Enviar. El cliente no trata los espacios como vacío: el trim lo envía vacío
    // y la API (simulada aquí) responde 400 con problem+json.
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByText('El nombre no puede estar vacío (simulado).')).toBeVisible();
    expect(state.posts).toBe(1);
    await expect(page).toHaveURL(/\/productos\/nuevo$/);

    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
