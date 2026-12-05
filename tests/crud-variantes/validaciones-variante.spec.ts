// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, countRequests } from '../support/crud';

test.describe('Variantes', () => {
  test('Validaciones: obligatorios y precio mínimo en el cliente', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const writes = countRequests(page, (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/variants');
    await open(page, `/productos/${product.id}/variantes/nueva`);
    const form = page.locator('form');
    await expect(form).toBeVisible({ timeout: 20_000 });

    // 1. Guardar vacío.
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.getByRole('alert')).toHaveText('Revisa los campos obligatorios.');
    for (const field of [
      form.getByRole('textbox', { name: 'SKU' }),
      form.getByRole('spinbutton', { name: 'Curva base' }),
      form.getByRole('spinbutton', { name: 'Diámetro' }),
      form.getByRole('spinbutton', { name: 'Precio (MXN)' }),
    ]) {
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(/Este campo es obligatorio\./);
    }

    // 2. Precio 0: debe ser al menos 0.01.
    await form.getByRole('textbox', { name: 'SKU' }).fill(`${PREFIX}SKU-${stamp()}`);
    await form.getByRole('spinbutton', { name: 'Curva base' }).fill('8.6');
    await form.getByRole('spinbutton', { name: 'Diámetro' }).fill('14.2');
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('0');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.getByRole('spinbutton', { name: 'Precio (MXN)' })).toHaveAccessibleDescription(/Debe ser al menos 0\.01\./);
    await expect(page).toHaveURL(/\/variantes\/nueva$/);
    expect(writes.count).toBe(0);
  });

  test('SKU repetido: la API responde 409 y el formulario muestra el motivo', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const existente = await crud.variant(product);
    await open(page, `/productos/${product.id}/variantes/nueva`);
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'SKU' }).fill(existente.sku);
    await form.getByRole('spinbutton', { name: 'Esfera' }).fill('-3');
    await form.getByRole('spinbutton', { name: 'Curva base' }).fill('8.6');
    await form.getByRole('spinbutton', { name: 'Diámetro' }).fill('14.2');
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('100');

    const post = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/variants');
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res = await post;
    expect(res.status()).toBe(409);
    const detail = ((await res.json()) as { detail?: string }).detail ?? '';

    // Esperado: se queda en la ruta con el `detail` de la API y los datos capturados.
    await expect(form.getByRole('alert')).toHaveText(detail || 'No se pudo guardar la variante (¿SKU o combinación repetida?).');
    await expect(page).toHaveURL(/\/variantes\/nueva$/);
    await expect(form.getByRole('textbox', { name: 'SKU' })).toHaveValue(existente.sku);
  });
});
