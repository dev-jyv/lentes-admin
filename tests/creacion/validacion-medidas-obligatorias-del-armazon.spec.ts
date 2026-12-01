// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

const MEASURES = [
  { label: 'Ancho de lente', value: '52' },
  { label: 'Puente', value: '18' },
  { label: 'Varilla', value: '140' },
];

test.describe('Creación', () => {
  for (const empty of MEASURES) {
    test(`Validación: medidas obligatorias del armazón (sin ${empty.label})`, async ({ page }) => {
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

      // 1. Armazón con Marca, Nombre y Slug, dejando vacía una medida.
      await form.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');
      await expect(form.getByRole('combobox', { name: 'Forma' })).toBeVisible();
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(`E2E-Medidas sin ${empty.label}`);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');

      for (const m of MEASURES) {
        const field = form.getByRole('spinbutton', { name: m.label });
        if (m.label === empty.label) await field.fill('');
        else await field.fill(m.value);
      }

      // 2. "Guardar".
      await form.getByRole('button', { name: 'Guardar' }).click();

      // Esperado: mensaje de medidas y no se envía nada.
      await expect(form.getByText('Captura las tres medidas del armazón.')).toBeVisible();
      expect(posts).toBe(0);

      await form.getByRole('button', { name: 'Cancelar' }).click();
    });
  }
});
