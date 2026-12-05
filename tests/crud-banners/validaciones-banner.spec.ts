// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, countRequests } from '../support/crud';

const isCreate = (r: { method(): string; url(): string }) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/home/banners';

test.describe('Banners del home', () => {
  test('Validaciones del formulario según la ubicación', async ({ page }) => {
    const writes = countRequests(page, isCreate);
    await open(page, '/home/banners/nuevo');
    const form = page.locator('form');
    const titulo = form.getByRole('textbox', { name: 'Título (máx. 90)' });
    const alerta = form.getByRole('alert');
    const guardar = form.getByRole('button', { name: 'Guardar' });

    // 1. Barra promocional sin título.
    await guardar.click();
    await expect(alerta).toHaveText('Revisa los campos obligatorios.');
    await expect(titulo).toHaveAttribute('aria-invalid', 'true');
    await expect(titulo).toHaveAccessibleDescription(/Este campo es obligatorio\./);

    // 2. Título más largo que el de la barra (90).
    await titulo.fill(`${PREFIX}${'x'.repeat(90)}`);
    await guardar.click();
    await expect(alerta).toHaveText('El título admite hasta 90 caracteres aquí.');

    // 3. Texto del enlace sin ruta.
    await titulo.fill(`${PREFIX}Promo ${stamp()}`);
    await form.getByRole('textbox', { name: 'Texto del enlace (opcional)' }).fill('Ver más');
    await guardar.click();
    await expect(alerta).toHaveText('El texto y la ruta del enlace van juntos.');

    // 4. Promesa sin ícono.
    await form.getByRole('combobox', { name: 'Ubicación' }).selectOption('promise');
    await expect(form.getByRole('group', { name: 'Ícono' })).toBeVisible();
    await form.getByRole('textbox', { name: 'Título (máx. 60)' }).fill(`${PREFIX}Promesa ${stamp()}`);
    await guardar.click();
    await expect(alerta).toHaveText('Elige el ícono de la promesa.');

    await expect(page).toHaveURL(/\/home\/banners\/nuevo$/);
    expect(writes.count).toBe(0);
  });

  test('Conflicto de la API (409): se muestra su motivo y no se pierde lo capturado', async ({ page }) => {
    // El único 409 real es el de una celda del mosaico ya ocupada, que necesita imágenes (sin almacenamiento local): se simula.
    const detail = 'conflicto: ya hay un banner vigente en esa celda del mosaico; desactívalo o cambia sus fechas';
    await page.route(
      (url) => url.pathname === '/v1/admin/home/banners',
      (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({ status: 409, contentType: 'application/problem+json', json: { title: 'Conflict', status: 409, detail } })
          : route.continue(),
    );
    const title = `${PREFIX}Promo ${stamp()}`;
    await open(page, '/home/banners/nuevo');
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Título (máx. 90)' }).fill(title);
    await form.getByRole('button', { name: 'Guardar' }).click();

    await expect(form.getByRole('alert')).toHaveText(detail);
    await expect(page).toHaveURL(/\/home\/banners\/nuevo$/);
    await expect(form.getByRole('textbox', { name: 'Título (máx. 90)' })).toHaveValue(title);
    await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();
  });
});
