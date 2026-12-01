// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('Slug duplicado al editar', async ({ page }) => {
    const isUpdate = (r: { request(): { method(): string }; url(): string }) =>
      r.request().method() === 'PUT' && /\/v1\/admin\/products\/[^/?]+$/.test(new URL(r.url()).pathname);

    await gotoProductos(page);
    const rows = page.locator('tbody tr');
    await expect(rows.first()).toBeVisible();

    // Producción: solo se edita una fila de prueba "E2E-".
    const texts = (await rows.allInnerTexts()).map((t) => t.trim());
    const targetIndex = texts.findIndex((t) => t.startsWith('E2E-'));
    test.skip(targetIndex === -1, 'No hay productos de prueba E2E- para editar');

    // Otro producto: otra fila E2E- si existe; si no, cualquier otra fila.
    let otherIndex = texts.findIndex((t, i) => i !== targetIndex && t.startsWith('E2E-'));
    if (otherIndex === -1) otherIndex = texts.findIndex((_, i) => i !== targetIndex);
    test.skip(otherIndex === -1, 'No hay otro producto cuyo slug usar');

    const form = page.getByRole('region', { name: 'Editar producto' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });

    // Precondición: leer el slug del otro producto.
    await rows.nth(otherIndex).getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    const otherSlug = await slug.inputValue();
    expect(otherSlug).not.toBe('');
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();

    const rowTextBefore = texts[targetIndex];
    let originalSlug = '';
    let saved = false;

    try {
      // 1. "Editar" y poner el slug de otro producto existente.
      await rows.nth(targetIndex).getByRole('button', { name: 'Editar' }).click();
      await expect(form).toBeVisible();
      originalSlug = await slug.inputValue();
      test.skip(originalSlug === otherSlug, 'Ambos productos comparten slug');
      await slug.fill(otherSlug);

      // 2. "Guardar".
      const responsePromise = page.waitForResponse(isUpdate);
      await form.getByRole('button', { name: 'Guardar' }).click();
      const response = await responsePromise;
      saved = response.ok();

      // Esperado: 409.
      expect(response.status()).toBe(409);

      // Alerta con el detail de la API o el mensaje por defecto.
      const problem = (await response.json().catch(() => null)) as { detail?: string; title?: string } | null;
      const expectedMessage =
        problem?.detail ?? problem?.title ?? 'No se pudo guardar el producto (¿slug repetido?).';
      await expect(form.getByRole('alert')).toHaveText(expectedMessage);

      // El formulario sigue abierto y "Guardar" se rehabilita.
      await expect(form).toBeVisible();
      await expect(slug).toHaveValue(otherSlug);
      await expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled();

      // La fila no cambia.
      expect((await rows.nth(targetIndex).innerText()).trim()).toBe(rowTextBefore);

      await form.getByRole('button', { name: 'Cancelar' }).click();
      await expect(form).toBeHidden();
    } finally {
      // Salvaguarda: si la API aceptó el cambio, restaurar el slug original.
      if (saved && originalSlug) {
        await gotoProductos(page);
        await expect(rows.first()).toBeVisible();
        await rows.nth(targetIndex).getByRole('button', { name: 'Editar' }).click();
        await expect(form).toBeVisible();
        await slug.fill(originalSlug);
        await form.getByRole('button', { name: 'Guardar' }).click();
        await expect(form).toBeHidden();
      }
    }
  });
});
