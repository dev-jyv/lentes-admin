// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, rowBySwitch } from '../support/crud';

// Apartar piezas requiere un pedido sin pagar (checkout con Mercado Pago y captcha), que la API local no tiene
// habilitado (503). Se simula: la lista trae la variante con 1 pieza apartada y el DELETE responde el 409 de la API.
const DETAIL = 'conflicto: la variante tiene 1 pieza(s) apartada(s) por pedidos sin pagar';

test.describe('Variantes', () => {
  test('Eliminar una variante con piezas apartadas: 409 y la fila se queda', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const variant = await crud.variant(product, { stock: 3 });

    await page.route(
      (url) => url.pathname === '/v1/admin/variants' && url.searchParams.get('product_id') === product.id,
      async (route) => {
        const response = await route.fetch();
        const json = (await response.json()) as { items: { id: string; reserved: number }[] };
        json.items = json.items.map((v) => (v.id === variant.id ? { ...v, reserved: 1 } : v));
        await route.fulfill({ response, json });
      },
    );
    await page.route(
      (url) => url.pathname === `/v1/admin/variants/${variant.id}`,
      (route) =>
        route.request().method() === 'DELETE'
          ? route.fulfill({ status: 409, contentType: 'application/problem+json', json: { type: 'about:blank', title: 'Conflict', status: 409, detail: DETAIL } })
          : route.continue(),
    );

    await open(page, `/productos/${product.id}/variantes`);
    const row = rowBySwitch(page, `Activa: ${variant.sku}`);
    await expect(row).toContainText('1 apartada', { timeout: 20_000 });

    // 1. Eliminar y confirmar.
    await row.getByRole('button', { name: `Eliminar ${variant.sku}` }).click();
    const del = page.waitForResponse((r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/v1/admin/variants/${variant.id}`);
    await page.getByRole('dialog', { name: '¿Eliminar la variante?' }).getByRole('button', { name: 'Eliminar', exact: true }).click();
    expect((await del).status()).toBe(409);

    // Esperado: alerta con el motivo, la fila sigue, sin aviso de éxito; el foco vuelve al bote.
    await expect(page.getByRole('alert')).toHaveText(DETAIL);
    await expect(row).toBeVisible();
    await expect(page.getByRole('status').first()).toHaveText('');
    await expect(row.getByRole('button', { name: `Eliminar ${variant.sku}` })).toBeFocused();

    // En la API real no se tocó.
    expect((await crud.call('GET', `/v1/admin/variants/${variant.id}`)).status).toBe(200);
  });
});
