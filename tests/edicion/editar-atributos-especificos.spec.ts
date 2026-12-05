// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoEditarProducto, productRow, type Locator } from '../fixtures';

const esPut = (r: { url(): string; request(): { method(): string } }) =>
  /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT';

/** Elige una opción distinta de la actual (y no vacía); devuelve su valor y su texto mostrado. */
async function cambiarSelect(sel: Locator) {
  const actual = await sel.inputValue();
  const opciones = await sel
    .locator('option')
    .evaluateAll((os) => os.map((o) => ({ value: (o as HTMLOptionElement).value, label: (o.textContent ?? '').trim() })));
  const nueva = opciones.find((o) => o.value !== actual && o.value !== '');
  if (!nueva) throw new Error('El select no tiene otra opción distinta de la actual');
  await sel.selectOption(nueva.value);
  return nueva;
}

/** Devuelve un número distinto del actual del campo (alternando entre dos valores válidos). */
async function otroNumero(campo: Locator, a: number, b: number) {
  const actual = await campo.inputValue();
  return String(Number(actual) === a ? b : a);
}

test.describe('Edición', () => {
  test('Editar atributos específicos — lente de contacto', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create();
    await gotoEditarProducto(page, product);
    const form = page.locator('form');

    const tipo = form.getByRole('combobox', { name: 'Tipo de lente' });
    const reemplazo = form.getByRole('combobox', { name: 'Reemplazo' });
    const piezas = form.getByRole('spinbutton', { name: 'Piezas por caja' });
    const material = form.getByRole('textbox', { name: 'Material' });
    const fabricante = form.getByRole('textbox', { name: 'Fabricante' });
    const uv = form.getByRole('combobox', { name: 'Bloqueo UV' });
    const tinte = form.getByRole('combobox', { name: 'Tinte de visibilidad' });

    // 1. Cambiar Reemplazo, Piezas por caja, Material, Fabricante, Bloqueo UV, Tinte.
    const nuevoReemplazo = await cambiarSelect(reemplazo);
    const nuevasPiezas = await otroNumero(piezas, 30, 60);
    await piezas.fill(nuevasPiezas);
    const nuevoMaterial = `E2E-Material ${Date.now()}`;
    const nuevoFabricante = `E2E-Fabricante ${Date.now()}`;
    await material.fill(nuevoMaterial);
    await fabricante.fill(nuevoFabricante);
    const nuevoUv = await cambiarSelect(uv);
    const nuevoTinte = await cambiarSelect(tinte);
    const tipoTexto = (await tipo.locator('option:checked').innerText()).trim();

    // 2. Guardar.
    const respuesta = page.waitForResponse(esPut);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await respuesta).ok()).toBe(true);
    await expectSaved(page, product.name);

    // Esperado: bajo la categoría, "tipo · reemplazo" con los nuevos valores.
    const fila = productRow(page, product.name);
    await expect(fila.getByRole('cell').nth(1)).toContainText(`${tipoTexto} · ${nuevoReemplazo.label}`);

    // Reabrir: los cambios persisten.
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(reemplazo).toHaveValue(nuevoReemplazo.value);
    await expect(piezas).toHaveValue(nuevasPiezas);
    await expect(material).toHaveValue(nuevoMaterial);
    await expect(fabricante).toHaveValue(nuevoFabricante);
    await expect(uv).toHaveValue(nuevoUv.value);
    await expect(tinte).toHaveValue(nuevoTinte.value);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Editar atributos específicos — armazón', async ({ page, e2eProducts }) => {
    const product = await e2eProducts.create({ category: 'frame' });
    await gotoEditarProducto(page, product);
    const form = page.locator('form');

    const forma = form.getByRole('combobox', { name: 'Forma' });
    const ancho = form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' });
    const puente = form.getByRole('spinbutton', { name: 'Puente (mm)' });
    const varilla = form.getByRole('spinbutton', { name: 'Varilla (mm)' });
    const incluye = form.getByRole('group', { name: 'Qué incluye' });
    const meses = form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' });

    // 1. Cambiar Forma, medidas y casillas de "Qué incluye".
    const nuevaForma = await cambiarSelect(forma);
    const nuevoAncho = await otroNumero(ancho, 50, 52);
    const nuevoPuente = await otroNumero(puente, 18, 20);
    const nuevaVarilla = await otroNumero(varilla, 140, 145);
    await ancho.fill(nuevoAncho);
    await puente.fill(nuevoPuente);
    await varilla.fill(nuevaVarilla);

    const cajas = await incluye.getByRole('checkbox').all();
    expect(cajas.length).toBeGreaterThan(0);
    const esperadas: boolean[] = [];
    for (const caja of cajas) {
      if (await caja.isChecked()) await caja.uncheck();
      else await caja.check();
      esperadas.push(await caja.isChecked());
    }
    const garantiaMarcada = await incluye.getByRole('checkbox', { name: 'Garantía' }).isChecked();
    if (garantiaMarcada) await meses.fill('24');

    // 2. Guardar.
    const respuesta = page.waitForResponse(esPut);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await respuesta).ok()).toBe(true);
    await expectSaved(page, product.name);

    // Esperado: bajo la categoría, la nueva Forma.
    const fila = productRow(page, product.name);
    await expect(fila.getByRole('cell').nth(1)).toHaveText(new RegExp(`^\\s*Armazón\\s*${nuevaForma.label}\\s*$`));

    // Reabrir: los cambios persisten.
    await fila.getByRole('link', { name: 'Editar' }).click();
    await expect(forma).toHaveValue(nuevaForma.value);
    await expect(ancho).toHaveValue(nuevoAncho);
    await expect(puente).toHaveValue(nuevoPuente);
    await expect(varilla).toHaveValue(nuevaVarilla);
    const cajasDespues = await incluye.getByRole('checkbox').all();
    for (const [i, caja] of cajasDespues.entries()) {
      if (esperadas[i]) await expect(caja).toBeChecked();
      else await expect(caja).not.toBeChecked();
    }
    if (garantiaMarcada) await expect(meses).toHaveValue('24');
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
