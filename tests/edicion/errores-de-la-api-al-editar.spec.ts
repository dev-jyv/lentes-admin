// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoEditarProducto, productRow } from '../fixtures';

// El PUT se simula siempre y nunca llega a la API.
// 401: no se tocan /v1/auth/*, así que la sesión del navegador no se invalida.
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

test.describe('Edición', () => {
  for (const c of cases) {
    test(`Errores de la API al editar: ${c.name}`, async ({ page, e2eProducts }) => {
      const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      };
      let puts = 0;

      // Precondición: interceptar PUT /v1/admin/products/{id} con el error simulado.
      await page.route('**/v1/admin/products/*', async (route) => {
        const method = route.request().method();
        if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (method !== 'PUT') return route.continue();
        puts++;
        if (c.status === 'abort') return route.abort('internetdisconnected');
        return route.fulfill({
          status: c.status,
          headers: cors,
          contentType: 'application/problem+json',
          body: JSON.stringify(c.body ?? {}),
        });
      });

      const product = await e2eProducts.create();

      // 1. Abrir la edición, cambiar el nombre y guardar.
      await gotoEditarProducto(page, product);
      const form = page.locator('form');
      await form.getByRole('textbox', { name: 'Nombre' }).fill(`${product.name} cambiado`);
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: alerta con el mensaje exacto, 1 PUT, se queda en el formulario y "Guardar" habilitado.
      await expect(form.getByRole('alert')).toHaveText(c.message);
      expect(puts).toBe(1);
      await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/editar$`));
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();

      // Volver con "Cancelar": el producto conserva su nombre.
      await form.getByRole('link', { name: 'Cancelar' }).click();
      await expect(page).toHaveURL(/\/productos$/);
      await expect(productRow(page, product.name)).toBeVisible();
    });
  }
});
