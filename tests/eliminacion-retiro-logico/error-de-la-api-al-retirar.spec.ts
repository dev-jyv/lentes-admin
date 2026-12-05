// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, productRow } from '../fixtures';

// Las escrituras se simulan siempre y nunca llegan a la API (el error de guardar desde el formulario lo
// cubre "Errores de la API al editar").
type Case = { name: string; method: 'PATCH' | 'DELETE'; status: number | 'abort'; body?: object; message: string };
const cases: Case[] = [
  { name: 'desactivar: 500 sin detail ni title', method: 'PATCH', status: 500, body: {}, message: 'No se pudo desactivar el producto.' },
  {
    name: 'desactivar: 404 con detail',
    method: 'PATCH',
    status: 404,
    body: { title: 'No encontrado', detail: 'El producto no existe (E2E).' },
    message: 'El producto no existe (E2E).',
  },
  { name: 'desactivar: sin red', method: 'PATCH', status: 'abort', message: 'No se pudo conectar con la API.' },
  { name: 'eliminar: 500 sin detail ni title', method: 'DELETE', status: 500, body: {}, message: 'No se pudo eliminar el producto.' },
  { name: 'eliminar: sin red', method: 'DELETE', status: 'abort', message: 'No se pudo conectar con la API.' },
];

test.describe('Eliminación (retiro lógico)', () => {
  for (const c of cases) {
    test(`Error de la API al retirar: ${c.name}`, async ({ page, e2eProducts }) => {
      const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      };
      let writes = 0;

      // Precondición: interceptar PATCH/DELETE /v1/admin/products/{id} con el error simulado.
      await page.route('**/v1/admin/products/*', async (route) => {
        const method = route.request().method();
        if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (method !== c.method) return route.continue();
        writes++;
        if (c.status === 'abort') return route.abort('internetdisconnected');
        return route.fulfill({
          status: c.status,
          headers: cors,
          contentType: 'application/problem+json',
          body: JSON.stringify(c.body ?? {}),
        });
      });

      const product = await e2eProducts.create({ active: true });
      await gotoProductos(page);
      const fila = productRow(page, product.name);
      const interruptor = fila.getByRole('switch', { name: `Activo: ${product.name}` });
      const eliminar = fila.getByRole('button', { name: `Eliminar ${product.name}` });

      // 1. Desactivar o eliminar y confirmar, con la API fallando.
      if (c.method === 'PATCH') {
        await interruptor.click();
        await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click();
      } else {
        await eliminar.click();
        await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
      }

      // Esperado: alerta con el mensaje, una sola petición y la fila sin cambios.
      await expect(page.getByRole('alert')).toHaveText(c.message);
      expect(writes).toBe(1);
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(fila).toBeVisible();
      await expect(interruptor).toBeChecked();
      await expect(page.getByRole('status')).toHaveText('');

      // Los controles de la fila vuelven a estar disponibles.
      await expect(interruptor).toBeEnabled();
      await expect(eliminar).toBeEnabled();
    });
  }
});
