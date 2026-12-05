// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoEditarProducto } from '../fixtures';

test.describe('Edición', () => {
  test('Valores ocultos del catálogo', async ({ page, e2eProducts }) => {
    // Precondición: un armazón con Forma "Aviador"; el catálogo se simula con esa forma oculta
    // (sin tocar el catálogo real).
    const codigo = 'aviator';
    const etiqueta = 'Aviador';
    const product = await e2eProducts.create({ category: 'frame', frame: { shape: codigo } });

    await page.route(/\/v1\/admin\/catalogs(\?.*)?$/, async (route) => {
      const resp = await route.fetch();
      const json = await resp.json();
      json.frame_shape = json.frame_shape.map((v: { code: string }) => (v.code === codigo ? { ...v, active: false } : v));
      await route.fulfill({ response: resp, json });
    });

    // Evita escribir: captura el PUT y lo aborta.
    let cuerpo: { frame?: { shape?: string } } | null = null;
    await page.route(/\/v1\/admin\/products\/[^/?]+$/, async (route) => {
      if (route.request().method() === 'PUT') {
        cuerpo = route.request().postDataJSON();
        await route.abort();
      } else {
        await route.continue();
      }
    });

    // 1. "Editar".
    await gotoEditarProducto(page, product);
    const form = page.locator('form');
    const forma = form.getByRole('combobox', { name: 'Forma' });

    // Esperado: la forma oculta aparece seleccionada con "(oculto)".
    await expect(forma).toHaveValue(codigo);
    await expect(forma.locator('option:checked')).toHaveText(`${etiqueta} (oculto)`);

    // Se conserva al guardar.
    const put = page.waitForRequest((r) => r.method() === 'PUT' && /\/v1\/admin\/products\/[^/?]+$/.test(r.url()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    await put;
    await expect.poll(() => cuerpo?.frame?.shape).toBe(codigo);

    // En un producto nuevo no se ofrece.
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible();
    await form.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');
    await expect(forma).toBeVisible();
    await expect(forma.locator(`option[value="${codigo}"]`)).toHaveCount(0);
    await expect(forma.getByRole('option', { name: /\(oculto\)/ })).toHaveCount(0);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
