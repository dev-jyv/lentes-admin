// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoEditarProducto, productRow } from '../fixtures';

test.describe('Edición', () => {
  test('Slug duplicado al editar', async ({ page, e2eProducts }) => {
    const isUpdate = (r: { request(): { method(): string }; url(): string }) =>
      r.request().method() === 'PUT' && /\/v1\/admin\/products\/[^/?]+$/.test(new URL(r.url()).pathname);

    // Precondición: dos productos de prueba; se intenta dar al primero el slug del segundo.
    const target = await e2eProducts.create({ label: 'Destino' });
    const other = await e2eProducts.create({ label: 'Otro' });

    // 1. "Editar" y poner el slug de otro producto existente.
    await gotoEditarProducto(page, target);
    const form = page.locator('form');
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    await slug.fill(other.slug);

    // 2. "Guardar".
    const responsePromise = page.waitForResponse(isUpdate);
    await form.getByRole('button', { name: 'Guardar' }).click();
    const response = await responsePromise;

    // Esperado: 409.
    expect(response.status()).toBe(409);

    // Alerta con el detail de la API o el mensaje por defecto.
    const problem = (await response.json().catch(() => null)) as { detail?: string; title?: string } | null;
    const expectedMessage = problem?.detail ?? problem?.title ?? 'No se pudo guardar el producto (¿slug repetido?).';
    await expect(form.getByRole('alert')).toHaveText(expectedMessage);

    // Se queda en el formulario y "Guardar" se rehabilita.
    await expect(page).toHaveURL(new RegExp(`/productos/${target.id}/editar$`));
    await expect(slug).toHaveValue(other.slug);
    await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();

    // El producto no cambia: al reabrir conserva su slug.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await productRow(page, target.name).getByRole('link', { name: 'Editar' }).click();
    await expect(slug).toHaveValue(target.slug);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
