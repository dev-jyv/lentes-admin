// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos, type Page } from '../fixtures';

// Solo lectura: los 500 se simulan con page.route; no se envía ningún formulario.
// producto-form.ts carga en paralelo GET /v1/admin/brands, GET /v1/admin/catalogs (CatalogStore) y, al
// editar, el producto. Sin marcas o sin catálogo no hay con qué llenar el formulario: la página muestra
// la alerta en lugar del formulario.
// - Marcas con error: el catch del Promise.all muestra problemMessage(e, 'productos.formLoadFailed').
// - Catálogos con error: CatalogStore.load() no lanza; el formulario muestra catalogs.error() ('catalogos.loadFailed').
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
    await failWith500(page, '**/v1/admin/brands*');

    await page.goto('/productos/nuevo');
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();

    // Alerta de carga y sin formulario: no se puede crear un producto sin marca.
    await expect(page.getByRole('alert')).toHaveText('No se pudieron cargar las marcas para el formulario. Recarga la página para intentarlo de nuevo.');
    await expect(page.locator('form')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Guardar' })).toHaveCount(0);
    test.info().annotations.push({
      type: 'observado',
      description: 'Sin marcas (500) la página de alta dice que no se pudieron cargar las marcas y no pinta el formulario.',
    });

    // La salida sigue disponible.
    await page.getByRole('link', { name: '← Productos' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Marcas o catálogo no disponibles: catálogos con 500', async ({ page }) => {
    await failWith500(page, '**/v1/admin/catalogs*');

    // La lista sigue cargando sin catálogo (las etiquetas de tipo y reemplazo caen al código legible).
    await gotoProductos(page);

    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();

    // Sin catálogo no hay opciones de tipo, reemplazo, forma…: alerta en lugar de un formulario vacío.
    await expect(page.getByRole('alert')).toHaveText('No se pudieron cargar los catálogos.');
    await expect(page.locator('form')).toHaveCount(0);
    test.info().annotations.push({
      type: 'observado',
      description: 'Sin catálogos (500) la página de alta muestra la alerta del catálogo y no ofrece el formulario.',
    });

    await page.getByRole('link', { name: '← Productos' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
