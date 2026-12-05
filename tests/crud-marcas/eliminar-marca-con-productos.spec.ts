// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, rowBySwitch } from '../support/crud';

test.describe('Marcas', () => {
  test('Eliminar una marca con productos: 409 y aviso de qué hacer', async ({ page, crud }) => {
    const brand = await crud.brand();
    await crud.product(brand);

    await open(page, '/marcas');
    const row = rowBySwitch(page, `Activa: ${brand.name}`);
    await expect(row).toBeVisible({ timeout: 20_000 });

    // 1. Eliminar y confirmar.
    await row.getByRole('button', { name: `Eliminar ${brand.name}` }).click();
    const del = page.waitForResponse((r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/v1/admin/brands/${brand.id}`);
    await page.getByRole('dialog', { name: '¿Eliminar la marca?' }).getByRole('button', { name: 'Eliminar', exact: true }).click();
    expect((await del).status()).toBe(409);

    // Esperado: alerta con la explicación (no el detalle técnico); la fila sigue y no se anuncia éxito.
    await expect(page.getByRole('alert')).toHaveText(
      `No se puede eliminar «${brand.name}» porque tiene productos. Elimínalos o cámbialos de marca primero; si solo quieres ocultarla de la tienda, desactívala.`,
    );
    await expect(row).toBeVisible();
    await expect(page.getByRole('status').first()).toHaveText('');
    await expect(row.getByRole('button', { name: `Eliminar ${brand.name}` })).toBeFocused();

    // Sigue existiendo en la API.
    expect((await crud.call('GET', `/v1/admin/brands/${brand.id}`)).status).toBe(200);
  });
});
