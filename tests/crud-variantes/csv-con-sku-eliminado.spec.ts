// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, rowBySwitch } from '../support/crud';

const HEADER = 'product_slug,sku,sphere,cylinder,axis,addition,dominance,base_curve,diameter,color,price_cents,compare_at_cents,stock,on_demand,active';

test.describe('Variantes', () => {
  test('CSV con el SKU de una variante eliminada: falla esa fila y no se aplica nada', async ({ page, crud }) => {
    const product = await crud.product(await crud.brand());
    const eliminada = await crud.variant(product);
    expect((await crud.call('DELETE', `/v1/admin/variants/${eliminada.id}`)).status).toBe(204);
    const nueva = `${PREFIX}SKU-${stamp()}`;
    const csv = [
      HEADER,
      `${product.slug},${nueva},-2,,,,,8.6,14.2,,20000,,2,false,true`,
      `${product.slug},${eliminada.sku},-1,,,,,8.6,14.2,,20000,,2,false,true`,
    ].join('\n');

    await open(page, `/productos/${product.id}/variantes`);
    await expect(page.getByText('Este producto aún no tiene variantes.')).toBeVisible({ timeout: 20_000 });

    // 1. Elegir el archivo e importar.
    await page.getByLabel('Archivo CSV').setInputFiles({ name: 'variantes.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    const res = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/variants/import');
    await page.getByRole('button', { name: 'Importar' }).click();
    expect((await res).status()).toBe(400);

    // Esperado: error general y la fila 3 (el encabezado es la 1) con el motivo; todo o nada: la fila válida tampoco entra.
    const csvSection = page.getByRole('region', { name: 'Carga masiva por CSV' });
    await expect(csvSection.getByRole('alert')).toHaveText('el archivo tiene 1 error(es); no se aplicó ningún cambio');
    await expect(csvSection.getByRole('listitem')).toHaveText([
      `Fila 3: sku "${eliminada.sku}" pertenece a una variante eliminada; usa otro sku`,
    ]);
    await expect(rowBySwitch(page, `Activa: ${nueva}`)).toHaveCount(0);
    await expect(page.getByText('Este producto aún no tiene variantes.')).toBeVisible();
    const list = await crud.call<{ items: unknown[] }>('GET', `/v1/admin/variants?product_id=${product.id}`);
    expect(list.body.items).toHaveLength(0);
  });
});
