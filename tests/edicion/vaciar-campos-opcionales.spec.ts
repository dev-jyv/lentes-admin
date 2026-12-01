// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos, type Page } from '../fixtures';

const esPut = (r: { url(): string; request(): { method(): string } }) =>
  /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.request().method() === 'PUT';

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
  test('Vaciar campos opcionales — lente de contacto', async ({ page }) => {
    const { filas, indice } = await abrirPrimeraFilaE2E(page, 'Lente de contacto');
    test.skip(indice === -1, 'No hay un producto de prueba E2E- de categoría Lente de contacto');

    const fila = filas.nth(indice);
    await fila.getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();

    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    const material = form.getByRole('textbox', { name: 'Material' });
    const fabricante = form.getByRole('textbox', { name: 'Fabricante' });
    const nota = form.getByRole('textbox', { name: /^Nota de empaque/ });
    const guardar = form.getByRole('button', { name: 'Guardar' });
    await expect(nombre).toHaveValue(/^E2E-/);

    // Precondición: llenar los campos y guardar.
    await descripcion.fill('E2E-Descripción a vaciar');
    await material.fill('E2E-Material a vaciar');
    await fabricante.fill('E2E-Fabricante a vaciar');
    await nota.fill('E2E-Nota a vaciar');
    const preparacion = page.waitForResponse(esPut);
    await guardar.click();
    expect((await preparacion).ok()).toBe(true);
    await expect(form).toBeHidden();

    // 1. Vaciar Descripción, Material, Fabricante y Nota de empaque.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    const nombreValor = await nombre.inputValue();
    const slugValor = await slug.inputValue();
    await descripcion.fill('');
    await material.fill('');
    await fabricante.fill('');
    await nota.fill('');

    // 2. Guardar.
    const peticion = page.waitForRequest(
      (r) => /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.method() === 'PUT',
    );
    const respuesta = page.waitForResponse(esPut);
    await guardar.click();
    const cuerpo = (await peticion).postDataJSON();
    expect((await respuesta).ok()).toBe(true);
    await expect(form).toBeHidden();

    // Esperado: los vaciados van como null y los no tocados conservan su valor.
    expect(cuerpo.description).toBeNull();
    expect(cuerpo.material).toBeNull();
    expect(cuerpo.manufacturer).toBeNull();
    expect(cuerpo.package_note).toBeNull();
    expect(cuerpo.name).toBe(nombreValor);
    expect(cuerpo.slug).toBe(slugValor);
    expect(cuerpo.category).toBe('contact_lens');
    expect(cuerpo.brand_id).toBeTruthy();
    expect(cuerpo.pieces_per_box).toBeGreaterThanOrEqual(1);

    // Reabrir: los campos vaciados aparecen vacíos.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(descripcion).toHaveValue('');
    await expect(material).toHaveValue('');
    await expect(fabricante).toHaveValue('');
    await expect(nota).toHaveValue('');
    await expect(nombre).toHaveValue(nombreValor);
    await expect(slug).toHaveValue(slugValor);
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });

  test('Vaciar campos opcionales — armazón', async ({ page }) => {
    const { filas, indice } = await abrirPrimeraFilaE2E(page, 'Armazón');
    test.skip(indice === -1, 'No hay un producto de prueba E2E- de categoría Armazón');

    const fila = filas.nth(indice);
    await fila.getByRole('button', { name: 'Editar' }).click();
    const form = page.getByRole('region', { name: 'Editar producto' });
    await expect(form).toBeVisible();

    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    const ancho = form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' });
    const puente = form.getByRole('spinbutton', { name: 'Puente (mm)' });
    const varilla = form.getByRole('spinbutton', { name: 'Varilla (mm)' });
    const alto = form.getByRole('spinbutton', { name: /^Alto de mica/ });
    const peso = form.getByRole('spinbutton', { name: /^Peso/ });
    const guardar = form.getByRole('button', { name: 'Guardar' });
    await expect(nombre).toHaveValue(/^E2E-/);

    // Precondición: llenar los campos y guardar.
    await descripcion.fill('E2E-Descripción a vaciar');
    await alto.fill('40');
    await peso.fill('20');
    const preparacion = page.waitForResponse(esPut);
    await guardar.click();
    expect((await preparacion).ok()).toBe(true);
    await expect(form).toBeHidden();

    // 1. Vaciar Descripción, Alto de mica y Peso.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    const nombreValor = await nombre.inputValue();
    const slugValor = await slug.inputValue();
    const anchoValor = await ancho.inputValue();
    const puenteValor = await puente.inputValue();
    const varillaValor = await varilla.inputValue();
    await descripcion.fill('');
    await alto.fill('');
    await peso.fill('');

    // 2. Guardar.
    const peticion = page.waitForRequest(
      (r) => /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.method() === 'PUT',
    );
    const respuesta = page.waitForResponse(esPut);
    await guardar.click();
    const cuerpo = (await peticion).postDataJSON();
    expect((await respuesta).ok()).toBe(true);
    await expect(form).toBeHidden();

    // Esperado: los vaciados van como null y los no tocados conservan su valor.
    expect(cuerpo.description).toBeNull();
    expect(cuerpo.frame.lens_height_mm).toBeNull();
    expect(cuerpo.frame.weight_g).toBeNull();
    expect(cuerpo.name).toBe(nombreValor);
    expect(cuerpo.slug).toBe(slugValor);
    expect(cuerpo.category).toBe('frame');
    expect(cuerpo.brand_id).toBeTruthy();
    expect(String(cuerpo.frame.lens_width_mm)).toBe(anchoValor);
    expect(String(cuerpo.frame.bridge_mm)).toBe(puenteValor);
    expect(String(cuerpo.frame.temple_mm)).toBe(varillaValor);

    // Reabrir: los campos vaciados aparecen vacíos.
    await fila.getByRole('button', { name: 'Editar' }).click();
    await expect(form).toBeVisible();
    await expect(descripcion).toHaveValue('');
    await expect(alto).toHaveValue('');
    await expect(peso).toHaveValue('');
    await expect(ancho).toHaveValue(anchoValor);
    await expect(puente).toHaveValue(puenteValor);
    await expect(varilla).toHaveValue(varillaValor);
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
