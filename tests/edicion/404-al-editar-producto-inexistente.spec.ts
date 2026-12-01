// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

// BASE_URL es producción: el PUT se simula siempre y nunca llega a la API real.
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
    test(`404 al editar (producto inexistente): ${c.name}`, async ({ page }) => {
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

      await gotoProductos(page);
      const rows = page.locator('tbody tr');
      await expect(rows.first()).toBeVisible();

      // Primera fila E2E- o, si no hay, la primera (no se escribe nada).
      const texts = (await rows.allInnerTexts()).map((t) => t.trim());
      const found = texts.findIndex((t) => t.startsWith('E2E-'));
      const index = found === -1 ? 0 : found;
      const rowTextBefore = texts[index];

      // 1. "Editar" y guardar.
      await rows.nth(index).getByRole('button', { name: 'Editar' }).click();
      const form = page.getByRole('region', { name: 'Editar producto' });
      await expect(form).toBeVisible();
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: alerta con el detail (o el fallback) y el formulario sigue abierto.
      await expect(form.getByRole('alert')).toHaveText(c.message);
      expect(puts).toBe(1);
      await expect(form).toBeVisible();
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();
      expect((await rows.nth(index).innerText()).trim()).toBe(rowTextBefore);

      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
    });
  }
});
