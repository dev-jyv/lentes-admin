// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, type Page } from '../fixtures';

const esPutProducto = (r: { url(): string; request(): { method(): string } }) =>
  /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT';

async function abrirEdicion(page: Page, indice: number) {
  await gotoProductos(page);
  const filas = page.locator('tbody tr');
  await expect(filas.first()).toBeVisible();
  await filas.nth(indice).getByRole('button', { name: 'Editar' }).click();
  const form = page.getByRole('region', { name: 'Editar producto' });
  await expect(form).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(/^E2E-/);
  return form;
}

test.describe('Edición', () => {
  test('Ediciones concurrentes', async ({ page, context }) => {
    await gotoProductos(page);
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();

    // Producción: solo se edita la primera fila de prueba "E2E-".
    const textos = (await filas.allInnerTexts()).map((t) => t.trim());
    const indice = textos.findIndex((t) => t.startsWith('E2E-'));
    test.skip(indice === -1, 'No hay productos de prueba E2E- para editar');

    const stamp = Date.now();
    const descripcionA = `E2E concurrente A ${stamp}`;
    const descripcionB = `E2E concurrente B ${stamp}`;

    // 1. Abrir el mismo producto en dos pestañas.
    const page2 = await context.newPage();
    const form1 = await abrirEdicion(page, indice);
    const form2 = await abrirEdicion(page2, indice);

    // 2. Guardar en una y luego en la otra.
    await form1.getByRole('textbox', { name: 'Descripción' }).fill(descripcionA);
    const respuestaA = page.waitForResponse(esPutProducto);
    await form1.getByRole('button', { name: 'Guardar' }).click();
    const resA = await respuestaA;
    expect(resA.ok()).toBe(true);
    await expect(form1).toBeHidden();

    // La pestaña 2 sigue con los datos viejos.
    await form2.getByRole('textbox', { name: 'Descripción' }).fill(descripcionB);
    const respuestaB = page2.waitForResponse(esPutProducto);
    await form2.getByRole('button', { name: 'Guardar' }).click();
    const resB = await respuestaB;
    expect(resB.ok()).toBe(true);
    await expect(form2).toBeHidden();

    // Ningún conflicto de versión.
    expect([409, 412]).not.toContain(resA.status());
    expect([409, 412]).not.toContain(resB.status());

    // Esperado: la última escritura gana.
    const formFinal = await abrirEdicion(page, indice);
    await expect(formFinal.getByRole('textbox', { name: 'Descripción' })).toHaveValue(descripcionB);

    test.info().annotations.push({
      type: 'comportamiento',
      description:
        'No hay control de concurrencia: el PUT reemplaza el recurso sin versión ni ETag; la última escritura gana y la primera se pierde sin aviso (sin 409/412).',
    });

    await formFinal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(formFinal).toBeHidden();
    await page2.close();
  });
});
