// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

// BASE_URL es producción: el PUT se simula siempre y nunca llega a la API real.
const cases: { name: string; status: number | 'abort'; body?: object; message: string }[] = [
  {
    name: '500 sin detail ni title',
    status: 500,
    body: {},
    message: 'No se pudo guardar el producto (¿slug repetido?).',
  },
  {
    name: '404 con detail',
    status: 404,
    body: { title: 'No encontrado', detail: 'El producto no existe (E2E).' },
    message: 'El producto no existe (E2E).',
  },
  { name: 'sin red', status: 'abort', message: 'No se pudo conectar con la API.' },
];

test.describe('Eliminación (retiro lógico)', () => {
  for (const c of cases) {
    test(`Error de la API al retirar: ${c.name}`, async ({ page }) => {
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
      const filas = page.locator('tbody tr');
      await expect(filas.first()).toBeVisible();

      // Primera fila con estado "Activo" (puede ser un producto real: el PUT está simulado).
      const activas = filas.filter({
        has: page.getByRole('cell', { name: 'Activo', exact: true }),
      });
      test.skip((await activas.count()) === 0, 'No hay productos con estado "Activo".');
      const fila = activas.first();
      const nombreFila = (await fila.getByRole('cell').first().innerText()).trim();
      const filaPorNombre = filas.filter({ hasText: nombreFila }).first();

      const form = page.getByRole('region', { name: 'Editar producto' });
      const activo = form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' });

      // 1. Desmarcar "Activo" y guardar con PUT fallando.
      await fila.getByRole('button', { name: 'Editar' }).click();
      await expect(form).toBeVisible();
      await activo.uncheck();
      await expect(activo).not.toBeChecked();
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: mismo mensaje de error que 2.17; 1 PUT; la fila no cambia a "Inactivo".
      await expect(form.getByRole('alert')).toHaveText(c.message);
      expect(puts).toBe(1);
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();
      await expect(
        filaPorNombre.getByRole('cell', { name: 'Activo', exact: true }),
      ).toBeVisible();

      // Cerrar con "Cancelar": la fila sigue "Activo".
      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
      await expect(
        filaPorNombre.getByRole('cell', { name: 'Activo', exact: true }),
      ).toBeVisible();
    });
  }
});
