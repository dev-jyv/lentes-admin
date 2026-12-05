// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, countRequests } from '../support/crud';

test.describe('Micas — Paquetes', () => {
  test('Validaciones: obligatorios y largo de la etiqueta', async ({ page }) => {
    const writes = countRequests(page, (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/lens-packages');
    await open(page, '/micas/paquetes/nuevo');
    const form = page.locator('form');
    const guardar = form.getByRole('button', { name: 'Guardar' });

    // 1. Vacío.
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('Revisa los campos obligatorios.');
    for (const field of [
      form.getByRole('textbox', { name: 'Nombre' }),
      form.getByRole('textbox', { name: 'Slug' }),
      form.getByRole('spinbutton', { name: 'Precio (MXN)' }),
    ]) {
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(/Este campo es obligatorio\./);
    }

    // 2. Etiqueta de más de 24 caracteres: el maxlength nativo (del validador maxLength) no deja escribir el 25.º.
    await form.getByRole('textbox', { name: 'Nombre' }).fill(`${PREFIX}Paquete ${stamp()}`);
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('100');
    const badge = form.getByRole('textbox', { name: 'Etiqueta (opcional, máx. 24)' });
    await expect(badge).toHaveAttribute('maxlength', '24');
    await badge.fill('x'.repeat(25));
    await expect(badge).toHaveValue('x'.repeat(24));

    // 3. Precio negativo.
    await badge.fill('');
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('-1');
    await guardar.click();
    await expect(form.getByRole('spinbutton', { name: 'Precio (MXN)' })).toHaveAccessibleDescription(/Debe ser al menos 0\./);

    await expect(page).toHaveURL(/\/micas\/paquetes\/nuevo$/);
    expect(writes.count).toBe(0);
  });

  test('Slug repetido: la API responde 409 y se muestra su motivo', async ({ page, crud }) => {
    const existente = await crud.lensPackage();
    await open(page, '/micas/paquetes/nuevo');
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Nombre' }).fill(`${PREFIX}Paquete dup ${stamp()}`);
    await form.getByRole('textbox', { name: 'Slug' }).fill(existente.slug);
    await form.getByRole('spinbutton', { name: 'Precio (MXN)' }).fill('100');
    await form.getByRole('checkbox', { name: 'Activo (a la venta)' }).uncheck();
    const post = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/lens-packages');
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res = await post;
    expect(res.status()).toBe(409);
    const { detail } = (await res.json()) as { detail: string };

    await expect(form.getByRole('alert')).toHaveText(detail);
    await expect(page).toHaveURL(/\/micas\/paquetes\/nuevo$/);
    await expect(form.getByRole('textbox', { name: 'Slug' })).toHaveValue(existente.slug);
  });
});
