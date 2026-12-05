// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoEditarProducto, productRow } from '../fixtures';

const esPutProducto = (r: { url(): string; request(): { method(): string } }) =>
  /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT';

test.describe('Edición', () => {
  test('Ediciones concurrentes', async ({ page, context, e2eProducts }) => {
    const product = await e2eProducts.create();
    const stamp = Date.now();
    const descripcionA = `E2E concurrente A ${stamp}`;
    const descripcionB = `E2E concurrente B ${stamp}`;

    // 1. Abrir el mismo producto en dos pestañas.
    const page2 = await context.newPage();
    await gotoEditarProducto(page, product);
    await gotoEditarProducto(page2, product);
    const form1 = page.locator('form');
    const form2 = page2.locator('form');

    // 2. Guardar en una y luego en la otra.
    await form1.getByRole('textbox', { name: 'Descripción' }).fill(descripcionA);
    const respuestaA = page.waitForResponse(esPutProducto);
    await form1.getByRole('button', { name: 'Guardar' }).click();
    const resA = await respuestaA;
    expect(resA.ok()).toBe(true);
    await expectSaved(page, product.name);

    // La pestaña 2 sigue con los datos viejos.
    await form2.getByRole('textbox', { name: 'Descripción' }).fill(descripcionB);
    const respuestaB = page2.waitForResponse(esPutProducto);
    await form2.getByRole('button', { name: 'Guardar' }).click();
    const resB = await respuestaB;
    expect(resB.ok()).toBe(true);
    await expectSaved(page2, product.name);

    // Ningún conflicto de versión.
    expect([409, 412]).not.toContain(resA.status());
    expect([409, 412]).not.toContain(resB.status());

    // Esperado: la última escritura gana.
    await productRow(page2, product.name).getByRole('link', { name: 'Editar' }).click();
    await expect(form2.getByRole('textbox', { name: 'Descripción' })).toHaveValue(descripcionB);

    test.info().annotations.push({
      type: 'comportamiento',
      description:
        'No hay control de concurrencia: el PUT reemplaza el recurso sin versión ni ETag; la última escritura gana y la primera se pierde sin aviso (sin 409/412).',
    });

    await form2.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page2).toHaveURL(/\/productos$/);
    await page2.close();
  });
});
