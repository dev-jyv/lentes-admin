// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, type Locator, type Page } from '../fixtures';

const esPut = (r: { url(): string; request(): { method(): string } }) =>
  /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT';

/** Elige una opción distinta de la actual (y no vacía); devuelve su valor y su texto mostrado. */
async function cambiarSelect(sel: Locator) {
  const actual = await sel.inputValue();
  const opciones = await sel
    .locator('option')
    .evaluateAll((os) =>
      os.map((o) => ({ value: (o as HTMLOptionElement).value, label: (o.textContent ?? '').trim() })),
    );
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

async function abrirPrimeraFilaE2E(page: Page, categoria: string) {
  await gotoProductos(page);
  const filas = page.locator('tbody tr');
  await expect(filas.first()).toBeVisible();
  const filasInfo = await filas.evaluateAll((trs) =>
    trs.map((tr) => ({
      texto: (tr.textContent ?? '').trim(),
      celdas: Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent ?? '').trim()),
    })),
  );
  const indice = filasInfo.findIndex(
    (f) => f.texto.startsWith('E2E-') && f.celdas[1] === categoria,
  );
  return { filas, indice };
}

test.describe('Edición', () => {
  test('Editar atributos específicos — lente de contacto', async ({ page }) => {
    const { filas, indice } = await abrirPrimeraFilaE2E(page, 'Lente de contacto');
    test.skip(indice === -1, 'No hay un producto de prueba E2E- de categoría Lente de contacto');

    const fila = filas.nth(indice);
    await fila.getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(/^E2E-/);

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

    // 3. Guardar.
    const respuesta = page.waitForResponse(esPut);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await respuesta).ok()).toBe(true);
    await expect(form).toBeHidden();

    // Esperado: columnas Tipo y Reemplazo con los nuevos valores.
    await expect(fila.getByRole('cell', { name: tipoTexto, exact: true })).toBeVisible();
    await expect(fila.getByRole('cell', { name: nuevoReemplazo.label, exact: true })).toBeVisible();

    // Reabrir: los cambios persisten.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(reemplazo).toHaveValue(nuevoReemplazo.value);
    await expect(piezas).toHaveValue(nuevasPiezas);
    await expect(material).toHaveValue(nuevoMaterial);
    await expect(fabricante).toHaveValue(nuevoFabricante);
    await expect(uv).toHaveValue(nuevoUv.value);
    await expect(tinte).toHaveValue(nuevoTinte.value);
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });

  test('Editar atributos específicos — armazón', async ({ page }) => {
    const { filas, indice } = await abrirPrimeraFilaE2E(page, 'Armazón');
    test.skip(indice === -1, 'No hay un producto de prueba E2E- de categoría Armazón');

    const fila = filas.nth(indice);
    await fila.getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();
    await expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveValue(/^E2E-/);

    const forma = form.getByRole('combobox', { name: 'Forma' });
    const ancho = form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' });
    const puente = form.getByRole('spinbutton', { name: 'Puente (mm)' });
    const varilla = form.getByRole('spinbutton', { name: 'Varilla (mm)' });
    const incluye = form.getByRole('group', { name: 'Qué incluye' });
    const meses = form.getByRole('spinbutton', { name: 'Meses de garantía (1–60)' });

    // 2. Cambiar Forma, medidas y casillas de "Qué incluye".
    const nuevaForma = await cambiarSelect(forma);
    const nuevoAncho = await otroNumero(ancho, 50, 52);
    const nuevoPuente = await otroNumero(puente, 18, 20);
    const nuevaVarilla = await otroNumero(varilla, 140, 145);
    await ancho.fill(nuevoAncho);
    await puente.fill(nuevoPuente);
    await varilla.fill(nuevaVarilla);

    const cajas = await incluye.getByRole('checkbox').all();
    expect(cajas).toHaveLength(7);
    const esperadas: boolean[] = [];
    for (const caja of cajas) {
      if (await caja.isChecked()) await caja.uncheck();
      else await caja.check();
      esperadas.push(await caja.isChecked());
    }
    const garantiaMarcada = await incluye.getByRole('checkbox', { name: 'Garantía' }).isChecked();
    if (garantiaMarcada) await meses.fill('24');
    const formaTexto = (await forma.locator('option:checked').innerText()).trim();

    // 3. Guardar.
    const respuesta = page.waitForResponse(esPut);
    await form.getByRole('button', { name: 'Guardar' }).click();
    expect((await respuesta).ok()).toBe(true);
    await expect(form).toBeHidden();

    // Esperado: columna Tipo (Forma) con el nuevo valor.
    await expect(fila.getByRole('cell', { name: formaTexto, exact: true })).toBeVisible();

    // Reabrir: los cambios persisten.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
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
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
