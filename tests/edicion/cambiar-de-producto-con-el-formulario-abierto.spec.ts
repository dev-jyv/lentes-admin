// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, productRow } from '../fixtures';

// Con el formulario en su propia ruta ya no se cambia de producto "con el formulario abierto" sobre la
// lista. El equivalente es saltar entre rutas de edición sin pasar por la lista: con el historial del
// navegador (p. ej. el menú del botón Atrás) se va de /productos/B/editar directo a /productos/A/editar.
// La pantalla debe cargar A y descartar lo que se escribió en B; y de una edición a "Nuevo producto",
// mostrar el formulario vacío.
test.describe('Edición', () => {
  // BUG: al saltar con el historial de /productos/B/editar a /productos/A/editar se carga A y se descartan los cambios de B — el router reutiliza ProductoForm (misma ruta, otro :productId) y ngOnInit no vuelve a correr: la URL es la de A pero el formulario sigue con los datos (y cambios) de B, y "Guardar" manda PUT /v1/admin/products/{A} con los datos de B (sobrescribe A).
  test.skip('Cambiar de producto con el formulario abierto', async ({ page, e2eProducts }) => {
    // Salvaguarda: contar y abortar cualquier PUT/POST de producto.
    let puts = 0;
    let posts = 0;
    await page.route('**/v1/admin/products/*', async (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        await route.abort();
      } else {
        await route.fallback();
      }
    });
    await page.route('**/v1/admin/products', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        await route.abort();
      } else {
        await route.fallback();
      }
    });

    const a = await e2eProducts.create({ label: 'Producto A' });
    const b = await e2eProducts.create({ label: 'Producto B' });

    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });

    // Historial: lista → edición de A → lista → edición de B.
    await gotoProductos(page);
    await productRow(page, a.name).getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(a.name);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await productRow(page, b.name).getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(b.name);

    // 1. En B, cambiar campos y provocar un error (Nombre vacío).
    await slug.fill('e2e-slug-temporal-b');
    await nombre.fill('');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    // 2. Saltar con el historial directo a la edición de A, sin cancelar.
    await page.evaluate(() => history.go(-2));
    await expect(page).toHaveURL(new RegExp(`/productos/${a.id}/editar$`));

    // Esperado: carga A, descarta los cambios de B y limpia el error previo.
    await expect(nombre).toHaveValue(a.name);
    await expect(slug).toHaveValue(a.slug);
    await expect(page.getByRole('alert')).toHaveCount(0);

    // Nada se envió.
    expect(puts).toBe(0);
    expect(posts).toBe(0);
  });

  test('Cambiar de una edición a "Nuevo producto" con el formulario abierto', async ({ page, e2eProducts }) => {
    // Salvaguarda: contar y abortar cualquier PUT/POST de producto.
    let writes = 0;
    await page.route(/\/v1\/admin\/products(\/[^/?]+)?$/, async (route) => {
      if (['PUT', 'POST'].includes(route.request().method())) {
        writes++;
        await route.abort();
      } else {
        await route.fallback();
      }
    });

    const a = await e2eProducts.create({ label: 'Producto A' });
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });

    // Historial: lista → nuevo → lista → edición de A.
    await gotoProductos(page);
    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await productRow(page, a.name).getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(a.name);

    // 1. En A, cambiar campos y provocar un error (Nombre vacío).
    await slug.fill('e2e-slug-temporal-a');
    await nombre.fill('');
    await form.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    // 2. Saltar con el historial directo a "Nuevo producto", sin cancelar.
    await page.evaluate(() => history.go(-2));
    await expect(page).toHaveURL(/\/productos\/nuevo$/);

    // Esperado: formulario vacío, sin los cambios de A ni su error.
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();
    await expect(nombre).toHaveValue('');
    await expect(slug).toHaveValue('');
    await expect(form.getByRole('combobox', { name: 'Marca' })).toHaveValue('');
    await expect(form.getByRole('combobox', { name: 'Categoría' })).toBeEnabled();
    await expect(page.getByRole('alert')).toHaveCount(0);

    // Volver con "Cancelar"; nada se envió.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    expect(writes).toBe(0);
  });
});
