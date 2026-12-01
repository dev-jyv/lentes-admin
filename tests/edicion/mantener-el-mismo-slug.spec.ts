// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Edición', () => {
  test('Mantener el mismo slug', async ({ page }) => {
    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Producción: solo se edita la primera fila de prueba "E2E-".
    const textos = (await filas.allInnerTexts()).map((t) => t.trim());
    const indice = textos.findIndex((t) => t.startsWith('E2E-'));
    test.skip(indice === -1, 'No hay productos de prueba E2E- para editar');
    const nombreAntes = ((await filas.nth(indice).locator('td').first().textContent()) ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const inactivoAntes = /Inactivo/.test(textos[indice]);
    const totalAntes = textos.length;

    await filas.nth(indice).getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();

    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });
    const slugAntes = await slug.inputValue();
    expect(slugAntes).not.toBe('');

    // 1. "Editar" y guardar sin cambiar el slug.
    const respuesta = page.waitForResponse(
      (r) => /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT',
    );
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res = await respuesta;

    // Esperado: se guarda sin 409.
    expect(res.status()).not.toBe(409);
    expect(res.ok()).toBe(true);
    expect(res.request().postDataJSON().slug).toBe(slugAntes);

    await expect(form).toBeHidden();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(filas).toHaveCount(totalAntes);
    // Se compara nombre y estado (las etiquetas del catálogo pueden cargar después).
    await expect(filas.nth(indice).locator('td').first()).toHaveText(nombreAntes);
    if (inactivoAntes) {
      await expect(filas.nth(indice)).toContainText('Inactivo');
    } else {
      await expect(filas.nth(indice)).not.toContainText('Inactivo');
    }
  });
});
