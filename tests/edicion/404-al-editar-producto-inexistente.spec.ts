// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoEditarProducto } from '../fixtures';

// El PUT se simula con 404 (el producto desaparece mientras se edita): nunca llega a la API.
const cases: { name: string; body: string; message: string }[] = [
  {
    name: 'problem+json con detail',
    body: JSON.stringify({ title: 'No encontrado', detail: 'Producto inexistente (E2E).' }),
    message: 'Producto inexistente (E2E).',
  },
  {
    name: 'body vacío usa el mensaje por defecto',
    body: '',
    message: 'No se pudo guardar el producto (¿slug repetido?).',
  },
];

test.describe('Edición', () => {
  for (const c of cases) {
    test(`404 al editar (producto inexistente): ${c.name}`, async ({ page, e2eProducts }) => {
      const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': '*',
      };
      let puts = 0;

      // Precondición: interceptar PUT /v1/admin/products/{id} con 404.
      await page.route('**/v1/admin/products/*', async (route) => {
        const method = route.request().method();
        if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (method !== 'PUT') return route.continue();
        puts++;
        return route.fulfill({
          status: 404,
          headers: cors,
          contentType: 'application/problem+json',
          body: c.body,
        });
      });

      const product = await e2eProducts.create();

      // 1. Abrir su edición y guardar.
      await gotoEditarProducto(page, product);
      const form = page.locator('form');
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: alerta con el detail (o el fallback) y se queda en el formulario.
      await expect(form.getByRole('alert')).toHaveText(c.message);
      expect(puts).toBe(1);
      await expect(page).toHaveURL(new RegExp(`/productos/${product.id}/editar$`));
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();

      await form.getByRole('link', { name: 'Cancelar' }).click();
      await expect(page).toHaveURL(/\/productos$/);
    });
  }

  test('404 al abrir la edición de un id que no existe', async ({ page }) => {
    // Un UUID válido que no corresponde a ningún producto: GET /v1/admin/products/{id} responde 404.
    await page.goto('/productos/00000000-0000-4000-8000-00000000e2e0/editar');

    await expect(page.getByRole('heading', { level: 1, name: 'Editar producto' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText('No se encontró el producto: no existe o ya fue eliminado.');
    await expect(page.locator('form')).toHaveCount(0);

    await page.getByRole('link', { name: '← Productos' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
