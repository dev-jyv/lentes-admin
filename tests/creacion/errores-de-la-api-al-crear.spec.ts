// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

// Todas las respuestas se simulan: el POST nunca llega a la API real (BASE_URL es producción).
// Nota 401: el interceptor (api.interceptor.ts) solo agrega el Bearer y no hace refresh ni redirige;
// problemMessage() convierte 401 en errors.sessionExpired. No se tocan /v1/auth/*, así que la sesión
// guardada (storageState) no se invalida.
const cases: { name: string; status: number | 'abort'; body?: object; message: string }[] = [
  {
    name: '400 con detail',
    status: 400,
    body: { title: 'Solicitud inválida', detail: 'El campo nombre no es válido (E2E).' },
    message: 'El campo nombre no es válido (E2E).',
  },
  {
    name: '500 sin detail ni title',
    status: 500,
    body: {},
    message: 'No se pudo guardar el producto (¿slug repetido?).',
  },
  { name: 'sin red', status: 'abort', message: 'No se pudo conectar con la API.' },
  { name: '401', status: 401, body: {}, message: 'Tu sesión expiró. Vuelve a iniciar sesión.' },
  { name: '403', status: 403, body: {}, message: 'No tienes permisos de administrador.' },
];

test.describe('Creación', () => {
  for (const c of cases) {
    test(`Errores de la API al crear: ${c.name}`, async ({ page }) => {
      const name = `E2E-Error ${Date.now()}`;
      const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      };
      let posts = 0;

      await page.route('**/v1/admin/products', async (route) => {
        const method = route.request().method();
        if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (method !== 'POST') return route.continue();
        posts++;
        if (c.status === 'abort') return route.abort('internetdisconnected');
        return route.fulfill({
          status: c.status,
          headers: cors,
          contentType: 'application/problem+json',
          body: JSON.stringify(c.body ?? {}),
        });
      });

      await gotoProductos(page);
      await expect(page.locator('tbody tr').first()).toBeVisible();
      const rowCount = await page.locator('tbody tr').count();

      // Abrir el formulario de creación (lente de contacto por defecto) y llenarlo.
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      const form = page.getByRole('region', { name: 'Nuevo producto' });
      await expect(form).toBeVisible();
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
      const slug = await form.getByRole('textbox', { name: 'Slug (URL)' }).inputValue();
      expect(slug).not.toBe('');

      // Guardar y recibir la respuesta simulada.
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Se muestra el mensaje esperado.
      await expect(form.getByRole('alert')).toHaveText(c.message);
      expect(posts).toBe(1);

      // El formulario se conserva y "Guardar" se rehabilita.
      await expect(form).toBeVisible();
      await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(name);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).toHaveValue(slug);
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();
      await expect(page.locator('tbody tr')).toHaveCount(rowCount);

      // Cerrar con "Cancelar".
      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
    });
  }
});
