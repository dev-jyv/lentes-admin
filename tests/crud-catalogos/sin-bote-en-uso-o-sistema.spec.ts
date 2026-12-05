// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, reload, rowBySwitch } from '../support/crud';

test.describe('Catálogos', () => {
  test('Un valor de sistema o en uso no muestra el bote; sin uso, sí', async ({ page, crud }) => {
    // 1. Valores de sistema ("Qué incluye": Garantía y Ajuste en óptica).
    await open(page, '/catalogos?catalogo=frame_include');
    const sistema = page.locator('tbody tr').filter({ hasText: 'Sistema' });
    await expect(sistema.first()).toBeVisible({ timeout: 20_000 });
    for (const label of ['Garantía', 'Ajuste en óptica']) {
      const row = rowBySwitch(page, `Activo: ${label}`);
      await expect(row).toContainText('Sistema');
      await expect(row.getByRole('button', { name: `Eliminar ${label}` })).toHaveCount(0);
      await expect(row.getByRole('link', { name: `Editar ${label}` })).toBeVisible();
    }
    // Un catálogo fijo (Tipo de lente): sin "Nuevo valor" ni botes.
    await page.getByRole('button', { name: 'Tipo de lente' }).click();
    await expect(page.getByRole('link', { name: 'Nuevo valor' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Tipo de lente' }).getByRole('button', { name: /^Eliminar / })).toHaveCount(0);

    // 2. Un valor propio en uso por un armazón propio.
    const value = await crud.catalogValue('frame_shape');
    const product = await crud.product(await crud.brand(), { frame: { shape: value.code } });
    await open(page, '/catalogos?catalogo=frame_shape');
    const row = rowBySwitch(page, `Activo: ${value.label}`);
    await expect(row.locator('td[data-label="Productos"]')).toHaveText('1', { timeout: 20_000 });
    await expect(row.getByRole('button', { name: `Eliminar ${value.label}` })).toHaveCount(0);

    // 3. Sin uso (se elimina el armazón): el bote aparece.
    expect((await crud.call('DELETE', `/v1/admin/products/${product.id}`)).status).toBe(204);
    await reload(page);
    await expect(row.locator('td[data-label="Productos"]')).toHaveText('0', { timeout: 20_000 });
    await expect(row.getByRole('button', { name: `Eliminar ${value.label}` })).toBeVisible();
  });
});
