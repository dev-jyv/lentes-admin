// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos, type Page } from '../fixtures';

// Solo lectura: los 500 se simulan con page.route; no se envía ningún formulario.
// productos.ts carga en paralelo GET /v1/admin/brands, GET /v1/admin/catalogs (CatalogStore) y la lista de productos.
// - Marcas con error: el catch del Promise.all muestra problemMessage(e, 'productos.loadFailed').
// - Catálogos con error: CatalogStore.load() no lanza; productos.ts muestra catalogs.error() ('catalogos.loadFailed').
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

async function failWith500(page: Page, glob: string) {
  await page.route(glob, async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (method !== 'GET') return route.continue();
    return route.fulfill({
      status: 500,
      headers: cors,
      contentType: 'application/problem+json',
      body: JSON.stringify({}),
    });
  });
}

test.describe('Creación', () => {
  test('Marcas o catálogo no disponibles: marcas con 500', async ({ page }) => {
    // listBrands() llama a /v1/brands (endpoint público), no a /v1/admin/brands.
    await failWith500(page, '**/v1/brands*');

    // La alerta aparece junto a la tabla (los productos cargan aparte), por lo que gotoProductos sigue siendo válido.
    await gotoProductos(page);

    // Alerta de carga.
    const alert = page.getByRole('alert').first();
    await expect(alert).toHaveText('No se pudieron cargar los productos.');

    // Abrir el formulario: la marca queda solo con "Elegir…".
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form).toBeVisible();
    const brand = form.getByRole('combobox', { name: 'Marca' });
    await expect(brand.getByRole('option')).toHaveCount(1);
    await expect(brand.getByRole('option').first()).toHaveText(/Elegir/);
    test.info().annotations.push({
      type: 'observado',
      description: 'Sin marcas (500) el combo Marca solo ofrece "Elegir…"; no se puede crear un producto sin marca.',
    });

    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });

  test('Marcas o catálogo no disponibles: catálogos con 500', async ({ page }) => {
    await failWith500(page, '**/v1/admin/catalogs*');

    await gotoProductos(page);

    await expect(page.getByRole('alert').first()).toHaveText('No se pudieron cargar los catálogos.');

    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form).toBeVisible();

    // Los combos de catálogo quedan sin opciones; la marca sí carga.
    await expect(form.getByRole('combobox', { name: 'Tipo de lente' }).getByRole('option')).toHaveCount(0);
    await expect(form.getByRole('combobox', { name: 'Reemplazo' }).getByRole('option')).toHaveCount(0);
    await expect(form.getByRole('combobox', { name: 'Marca' }).getByRole('option').nth(1)).toBeAttached();
    test.info().annotations.push({
      type: 'observado',
      description: 'Sin catálogos (500) Tipo de lente y Reemplazo quedan vacíos y las etiquetas de la tabla caen al código legible.',
    });

    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
