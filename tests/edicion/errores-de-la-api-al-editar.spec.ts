// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

// BASE_URL es producción: el PUT se simula siempre y nunca llega a la API real.
// 401: no se tocan /v1/auth/*, así que la sesión guardada (storageState) no se invalida.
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
    test(`Errores de la API al editar: ${c.name}`, async ({ page }) => {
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

      await gotoProductos(page);
      const rows = page.locator('tbody tr');
      await expect(rows.first()).toBeVisible();

      // Primera fila E2E- o, si no hay, la primera (no se escribe nada).
      const texts = (await rows.allInnerTexts()).map((t) => t.trim());
      const found = texts.findIndex((t) => t.startsWith('E2E-'));
      const index = found === -1 ? 0 : found;
      const rowTextBefore = texts[index];

      // 1. Abrir "Editar" y guardar.
      await rows.nth(index).getByRole('button', { name: 'Editar' }).click();
      const form = page.getByRole('region', { name: 'Editar producto' });
      await expect(form).toBeVisible();
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: alerta con el mensaje exacto, 1 PUT, formulario abierto y "Guardar" habilitado.
      await expect(form.getByRole('alert')).toHaveText(c.message);
      expect(puts).toBe(1);
      await expect(form).toBeVisible();
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();
      expect((await rows.nth(index).innerText()).trim()).toBe(rowTextBefore);

      // Cerrar con "Cancelar".
      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
    });
  }
});
