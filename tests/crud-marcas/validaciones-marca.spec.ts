// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, countRequests } from '../support/crud';

const isWrite = (r: { method(): string; url(): string }) =>
  ['POST', 'PUT'].includes(r.method()) && new URL(r.url()).pathname.startsWith('/v1/admin/brands');

test.describe('Marcas', () => {
  test('Validaciones: obligatorios en el cliente', async ({ page }) => {
    const writes = countRequests(page, isWrite);
    await open(page, '/marcas/nueva');
    const form = page.locator('form');

    // 1. Guardar vacío.
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: aviso general y error en cada campo; no llama a la API ni sale de la ruta.
    await expect(form.getByRole('alert')).toHaveText('Revisa los campos obligatorios.');
    for (const name of ['Nombre', 'Slug (URL)']) {
      const field = form.getByRole('textbox', { name });
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(/Este campo es obligatorio\./);
    }

    // 2. Con nombre pero slug borrado: solo el slug falla.
    await form.getByRole('textbox', { name: 'Nombre' }).fill(`${PREFIX}Sin slug`);
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill('');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(form.getByRole('textbox', { name: 'Nombre' })).not.toHaveAttribute('aria-invalid', 'true');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveAttribute('aria-invalid', 'true');
    await expect(page).toHaveURL(/\/marcas\/nueva$/);
    expect(writes.count).toBe(0);
  });

  test('Nombre o slug duplicado: la API responde 409 y el formulario lo explica', async ({ page, crud }) => {
    const existente = await crud.brand();
    const otra = await crud.brand();

    // 1. Alta con el nombre de otra marca (slug distinto).
    await open(page, '/marcas/nueva');
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Nombre' }).fill(existente.name);
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill(`e2e-crud-dup-${stamp()}`);
    const post = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/brands');
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await post).status()).toBe(409);

    // Esperado: mensaje claro, se queda en la ruta con los datos.
    await expect(form.getByRole('alert')).toHaveText('Ya existe una marca con ese nombre o slug.');
    await expect(page).toHaveURL(/\/marcas\/nueva$/);
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(existente.name);
    await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();

    // 2. Edición con el slug de otra marca.
    await open(page, `/marcas/${otra.id}/editar`);
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(otra.name, { timeout: 20_000 });
    await form.getByRole('textbox', { name: 'Slug (URL)' }).fill(existente.slug);
    const put = page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === `/v1/admin/brands/${otra.id}`);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await put).status()).toBe(409);
    await expect(form.getByRole('alert')).toHaveText('Ya existe una marca con ese nombre o slug.');
    await expect(page).toHaveURL(new RegExp(`/marcas/${otra.id}/editar$`));
  });
});
