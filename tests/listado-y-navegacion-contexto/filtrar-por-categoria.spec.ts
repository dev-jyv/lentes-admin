// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Listado y navegación (contexto)', () => {
  test('Filtrar por categoría', async ({ page }) => {
    await gotoProductos(page);

    const filtro = page.getByLabel('Filtrar por categoría');
    const categorias = page.locator('table tbody tr td:nth-child(2)');
    await expect(categorias.first()).toBeVisible();

    // 1. En "Filtrar por categoría" elegir una categoría.
    await filtro.selectOption('Armazón');
    await expect(categorias.first()).toHaveText('Armazón');
    await expect(categorias.filter({ hasNotText: 'Armazón' })).toHaveCount(0);

    // 2. Volver a "Todas".
    await filtro.selectOption('Todas');
    await expect(categorias.filter({ hasText: 'Lente de contacto' }).first()).toBeVisible();
    await expect(categorias.filter({ hasText: 'Armazón' }).first()).toBeVisible();
  });
});
