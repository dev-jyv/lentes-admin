// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Meses de garantía dependen de "Garantía"', async ({ page }) => {
    const stamp = Date.now();
    const name = `E2E-Armazón ${stamp}`;
    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);

    // Solo lectura en producción: el POST se intercepta y nunca llega a la API real.
    let captured: Record<string, unknown> | undefined;
    await page.route(
      (url) => /\/v1\/(?:admin\/)?products\/?$/.test(url.pathname),
      async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        captured = route.request().postDataJSON();
        await route.abort();
      },
    );

    await gotoProductos(page);
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form).toBeVisible();
    await form.getByRole('combobox', { name: 'Categoría' }).selectOption('Armazón');
    await expect(form.getByRole('combobox', { name: 'Forma' })).toBeVisible();

    const warranty = form.getByRole('checkbox', { name: 'Garantía', exact: true });
    const months = form.getByRole('spinbutton', { name: /Meses de garantía/ });
    const hint = form.getByText('Marca «Garantía» para capturar los meses.');

    // 1. En armazón con "Garantía" desmarcada, revisar Meses de garantía.
    await expect(warranty).not.toBeChecked();
    await expect(months).toBeDisabled();
    await expect(hint).toBeVisible();

    // 2. Marcar "Garantía".
    await warranty.check();
    await expect(months).toBeEnabled();
    await expect(hint).toHaveCount(0);
    await months.fill('12');

    // 3. Desmarcarla.
    await warranty.uncheck();
    await expect(months).toBeDisabled();
    await expect(hint).toBeVisible();

    // Llenar obligatorios y enviar (interceptado) para verificar warranty_months=null.
    await form.getByRole('combobox', { name: 'Marca' }).selectOption('Karl Lagerfeld');
    await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
    await form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' }).fill('52');
    await form.getByRole('spinbutton', { name: 'Puente (mm)' }).fill('18');
    await form.getByRole('spinbutton', { name: 'Varilla (mm)' }).fill('140');

    const requestPromise = page.waitForRequest(isCreate);
    await form.getByRole('button', { name: 'Guardar' }).click();
    await requestPromise;

    // Contrato: los atributos del armazón van en `frame`; con "Garantía" desmarcada se envía null
    // aunque el campo tuviera 12.
    expect(captured).toBeDefined();
    const frame = (captured as { frame?: Record<string, unknown> }).frame;
    expect(frame).toBeDefined();
    expect(frame).toHaveProperty('warranty_months', null);
  });
});
