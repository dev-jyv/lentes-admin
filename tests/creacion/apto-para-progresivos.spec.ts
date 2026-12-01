// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Apto para progresivos', async ({ page }) => {
    await gotoProductos(page);
    await page.getByRole('button', { name: 'Nuevo producto' }).click();

    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await form.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');

    const alto = form.getByLabel('Alto de mica');
    const apto = form.locator('#progressive');

    // 1. En armazón, Alto de mica 27, luego 28, luego vacío.
    await alto.fill('27');
    await expect(apto).toHaveText(/Apto para progresivos:\s*No/);

    await alto.fill('28');
    await expect(apto).toHaveText(/Apto para progresivos:\s*Sí/);

    await alto.fill('');
    await expect(apto).toHaveText(/Apto para progresivos:\s*—/);

    // El texto se anuncia (aria-live)
    await expect(apto).toHaveAttribute('aria-live', 'polite');

    // Solo lectura: no se guarda nada
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
