// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, countRequests } from '../support/crud';

const isCreate = (r: { method(): string; url(): string }) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/lens-treatments';

test.describe('Micas — Tratamientos', () => {
  test('Validaciones: obligatorios y al menos una necesidad visual', async ({ page }) => {
    const writes = countRequests(page, isCreate);
    await open(page, '/micas/tratamientos/nuevo');
    const form = page.locator('form');
    const guardar = form.getByRole('button', { name: 'Guardar' });

    // 1. Vacío.
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('Revisa los campos obligatorios.');
    for (const field of [
      form.getByRole('textbox', { name: 'Nombre (máx. 60)' }),
      form.getByRole('textbox', { name: 'Slug' }),
      form.getByRole('spinbutton', { name: 'Precio extra (MXN)' }),
    ]) {
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(/Este campo es obligatorio\./);
    }

    // 2. Sin ninguna necesidad visual marcada.
    await form.getByRole('textbox', { name: 'Nombre (máx. 60)' }).fill(`${PREFIX}Trat ${stamp()}`);
    await form.getByRole('spinbutton', { name: 'Precio extra (MXN)' }).fill('100');
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('Elige al menos una necesidad visual.');

    await expect(page).toHaveURL(/\/micas\/tratamientos\/nuevo$/);
    expect(writes.count).toBe(0);
  });

  test('Nombre de más de 60 caracteres: el campo no deja escribir más', async ({ page }) => {
    const writes = countRequests(page, isCreate);
    await open(page, '/micas/tratamientos/nuevo');
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre (máx. 60)' });

    // El validador maxLength pone el maxlength nativo: el navegador recorta lo que pasa de 60 (también al pegar).
    await expect(nombre).toHaveAttribute('maxlength', '60');
    const largo = `${PREFIX}${'x'.repeat(60)}`;
    await nombre.fill(largo);
    await expect(nombre).toHaveValue(largo.slice(0, 60));
    await expect(nombre).not.toHaveAttribute('aria-invalid', 'true');
    expect(writes.count).toBe(0);
  });

  test('Slug repetido: la API responde 409 y se muestra su motivo', async ({ page, crud }) => {
    const existente = await crud.treatment();
    await open(page, '/micas/tratamientos/nuevo');
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Nombre (máx. 60)' }).fill(`${PREFIX}Trat dup ${stamp()}`);
    await form.getByRole('textbox', { name: 'Slug' }).fill(existente.slug);
    await form.getByRole('spinbutton', { name: 'Precio extra (MXN)' }).fill('100');
    await form.getByRole('group', { name: 'Aplica a' }).getByRole('checkbox', { name: 'Visión sencilla' }).check();
    await form.getByRole('checkbox', { name: 'Activo (a la venta)' }).uncheck();
    const post = page.waitForResponse((r) => isCreate(r.request()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res = await post;
    expect(res.status()).toBe(409);
    const { detail } = (await res.json()) as { detail: string };

    await expect(form.getByRole('alert')).toHaveText(detail);
    await expect(page).toHaveURL(/\/micas\/tratamientos\/nuevo$/);
  });
});
