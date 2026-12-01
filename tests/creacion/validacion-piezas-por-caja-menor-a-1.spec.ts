// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

const MIN_MESSAGE = 'Las piezas por caja deben ser al menos 1.';

test.describe('Creación', () => {
  for (const value of ['0', '-5']) {
    test(`Validación: piezas por caja < 1 (${value})`, async ({ page }) => {
      // Seguridad (BASE_URL es producción): intercepta el POST de creación antes de Guardar.
      let posts = 0;
      await page.route('**/v1/admin/products', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        posts++;
        return route.abort();
      });

      await gotoProductos(page);
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      const form = page.getByRole('region', { name: 'Nuevo producto' });
      await expect(form).toBeVisible();

      // 1. Lente de contacto con Piezas por caja inválido.
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(`E2E-Piezas ${value}`);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');
      await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill(value);

      // 2. Enviar.
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: mensaje de mínimo y no se envía nada.
      await expect(form.getByText(MIN_MESSAGE)).toBeVisible();
      expect(posts).toBe(0);

      await form.getByRole('button', { name: 'Cancelar' }).click();
    });
  }

  test('Validación: piezas por caja < 1 (vacío)', async ({ page }) => {
    // Seguridad (BASE_URL es producción): nunca dejar pasar el POST a la API real.
    const bodies: unknown[] = [];
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      bodies.push(route.request().postDataJSON());
      return route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'about:blank',
          title: 'Bad Request',
          status: 400,
          detail: 'E2E simulado: pieces_per_box inválido.',
        }),
      });
    });

    await gotoProductos(page);
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form).toBeVisible();

    // 1. Lente de contacto con Piezas por caja vacío.
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    await form.getByRole('textbox', { name: 'Nombre' }).fill('E2E-Piezas vacío');
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');
    await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('');

    // 2. Enviar.
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Comportamiento real confirmado (plan 2.12: vacío "no verificado"): el campo vacío se trata
    // como < 1, se muestra el mensaje de mínimo y no se envía el POST.
    await expect(form.getByText(MIN_MESSAGE)).toBeVisible();
    expect(bodies).toHaveLength(0);

    await form.getByRole('button', { name: 'Cancelar' }).click();
  });
});
