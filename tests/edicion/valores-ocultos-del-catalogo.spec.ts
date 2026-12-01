// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('Valores ocultos del catálogo', async ({ page }) => {
    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();
    const info = await filas.evaluateAll((trs) =>
      trs.map((tr) => ({
        texto: (tr.textContent ?? '').trim(),
        celdas: Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent ?? '').trim()),
      })),
    );
    const indice = info.findIndex((f) => f.texto.startsWith('E2E-') && f.celdas[1] === 'Armazón');
    test.skip(indice === -1, 'No hay un producto de prueba E2E- de categoría Armazón');

    // Lee la Forma actual del armazón (código y etiqueta) antes de simular que está oculta.
    const form = page.getByRole('region', { name: 'Editar producto' });
    await filas.nth(indice).getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    const forma = form.getByRole('combobox', { name: 'Forma' });
    const codigo = await forma.inputValue();
    test.skip(codigo === '', 'El armazón E2E- no tiene Forma asignada');
    const etiqueta = (await forma.locator('option:checked').innerText()).trim();
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();

    // Precondición simulada: el catálogo responde con esa forma oculta (sin tocar datos reales).
    await page.route(/\/v1\/admin\/catalogs(\?.*)?$/, async (route) => {
      const resp = await route.fetch();
      const json = await resp.json();
      json.frame_shape = json.frame_shape.map((v: { code: string }) =>
        v.code === codigo ? { ...v, active: false } : v,
      );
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

    await gotoProductos(page);
    await expect(filas.first()).toBeVisible();

    // 1. "Editar".
    await filas.nth(indice).getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();

    // Esperado: la forma oculta aparece seleccionada con "(oculto)".
    await expect(forma).toHaveValue(codigo);
    await expect(forma.locator('option:checked')).toHaveText(`${etiqueta} (oculto)`);

    // Se conserva al guardar.
    const put = page.waitForRequest((r) => r.method() === 'PUT' && /\/v1\/admin\/products\/[^/?]+$/.test(r.url()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    await put;
    await expect.poll(() => cuerpo?.frame?.shape).toBe(codigo);
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();

    // En un producto nuevo no se ofrece.
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const nuevo = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(nuevo).toBeVisible();
    await nuevo.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');
    const formaNueva = nuevo.getByRole('combobox', { name: 'Forma' });
    await expect(formaNueva).toBeVisible();
    await expect(formaNueva.locator(`option[value="${codigo}"]`)).toHaveCount(0);
    await expect(formaNueva.getByRole('option', { name: /\(oculto\)/ })).toHaveCount(0);
    await nuevo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(nuevo).toBeHidden();
  });
});
