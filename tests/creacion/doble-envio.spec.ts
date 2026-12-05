// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoNuevoProducto, type Route } from '../fixtures';

test.describe('Creación', () => {
  test('Doble envío', async ({ page }) => {
    // El POST de creación se simula (no llega a la API): basta con contar cuántos salen.
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    };
    const name = `E2E-Doble ${Date.now()}`;
    let posts = 0;

    await page.route('**/v1/admin/products', async (route: Route) => {
      const request = route.request();
      const method = request.method();
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (method !== 'POST') return route.continue();
      posts++;
      const body = request.postDataJSON();
      // Petición en vuelo ~1 s para que el segundo clic caiga mientras tanto.
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return route.fulfill({
        status: 201,
        headers: cors,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '00000000-0000-4000-8000-0000000d0b1e',
          category: body.category ?? 'contact_lens',
          brand: { id: body.brand_id, name: 'Marca mock', slug: 'marca-mock' },
          name: body.name,
          slug: body.slug,
          description: null,
          lens_type: body.lens_type ?? null,
          replacement: body.replacement ?? null,
          pieces_per_box: body.pieces_per_box ?? null,
          frame: null,
          color_count: 0,
          material: null,
          manufacturer: null,
          uv_blocking: null,
          visibility_tint: null,
          package_note: null,
          requires_prescription: false,
          from_price_cents: null,
          image_url: null,
          active: body.active ?? true,
        }),
      });
    });

    // 1. Llenar el formulario y hacer doble clic rápido en "Guardar".
    await gotoNuevoProducto(page);
    const form = page.locator('form');
    await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');

    const submit = form.locator('button[type="submit"]');
    await submit.dblclick();

    // Durante la petición: "Guardando…", deshabilitado y aria-busy.
    const busy = form.getByRole('button', { name: 'Guardando…' });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute('aria-busy', 'true');

    // Vuelve a la lista con un solo aviso de guardado y una sola petición.
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('status')).toHaveText(`Se guardó «${name}».`);
    expect(posts).toBe(1);
  });
});
