// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, expectSaved, gotoEditarProducto, productRow } from '../fixtures';

const esPut = (r: { url(): string; method(): string }) =>
  /\/v1\/admin\/products\/[^/?]+$/.test(r.url()) && r.method() === 'PUT';

test.describe('Edición', () => {
  test('Vaciar campos opcionales — lente de contacto', async ({ page, e2eProducts }) => {
    // Precondición: un lente con los opcionales llenos.
    const product = await e2eProducts.create({
      description: 'E2E-Descripción a vaciar',
      material: 'E2E-Material a vaciar',
      manufacturer: 'E2E-Fabricante a vaciar',
      package_note: 'E2E-Nota a vaciar',
    });

    await gotoEditarProducto(page, product);
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    const material = form.getByRole('textbox', { name: 'Material' });
    const fabricante = form.getByRole('textbox', { name: 'Fabricante' });
    const nota = form.getByRole('textbox', { name: /^Nota de empaque/ });
    await expect(descripcion).toHaveValue('E2E-Descripción a vaciar');
    await expect(material).toHaveValue('E2E-Material a vaciar');
    await expect(fabricante).toHaveValue('E2E-Fabricante a vaciar');
    await expect(nota).toHaveValue('E2E-Nota a vaciar');

    // 1. Vaciar Descripción, Material, Fabricante y Nota de empaque.
    await descripcion.fill('');
    await material.fill('');
    await fabricante.fill('');
    await nota.fill('');

    // 2. Guardar.
    const peticion = page.waitForRequest(esPut);
    await form.getByRole('button', { name: 'Guardar' }).click();
    const request = await peticion;
    const cuerpo = request.postDataJSON();
    expect((await request.response())?.ok()).toBe(true);
    await expectSaved(page, product.name);

    // Esperado: los vaciados van como null y los no tocados conservan su valor.
    expect(cuerpo.description).toBeNull();
    expect(cuerpo.material).toBeNull();
    expect(cuerpo.manufacturer).toBeNull();
    expect(cuerpo.package_note).toBeNull();
    expect(cuerpo.name).toBe(product.name);
    expect(cuerpo.slug).toBe(product.slug);
    expect(cuerpo.category).toBe('contact_lens');
    expect(cuerpo.brand_id).toBe(product.brand.id);
    expect(cuerpo.pieces_per_box).toBeGreaterThanOrEqual(1);

    // Reabrir: los campos vaciados aparecen vacíos.
    await productRow(page, product.name).getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(product.name);
    await expect(descripcion).toHaveValue('');
    await expect(material).toHaveValue('');
    await expect(fabricante).toHaveValue('');
    await expect(nota).toHaveValue('');
    await expect(slug).toHaveValue(product.slug);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });

  test('Vaciar campos opcionales — armazón', async ({ page, e2eProducts }) => {
    // Precondición: un armazón con descripción, alto de mica y peso.
    const product = await e2eProducts.create({
      category: 'frame',
      description: 'E2E-Descripción a vaciar',
      frame: { lens_height_mm: 40, weight_g: 20 },
    });

    await gotoEditarProducto(page, product);
    const form = page.locator('form');
    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug' });
    const descripcion = form.getByRole('textbox', { name: 'Descripción' });
    const ancho = form.getByRole('spinbutton', { name: 'Ancho de lente (mm)' });
    const puente = form.getByRole('spinbutton', { name: 'Puente (mm)' });
    const varilla = form.getByRole('spinbutton', { name: 'Varilla (mm)' });
    const alto = form.getByRole('spinbutton', { name: /^Alto de mica/ });
    const peso = form.getByRole('spinbutton', { name: /^Peso/ });
    await expect(descripcion).toHaveValue('E2E-Descripción a vaciar');
    await expect(alto).toHaveValue('40');
    await expect(peso).toHaveValue('20');
    const anchoValor = await ancho.inputValue();
    const puenteValor = await puente.inputValue();
    const varillaValor = await varilla.inputValue();

    // 1. Vaciar Descripción, Alto de mica y Peso.
    await descripcion.fill('');
    await alto.fill('');
    await peso.fill('');

    // 2. Guardar.
    const peticion = page.waitForRequest(esPut);
    await form.getByRole('button', { name: 'Guardar' }).click();
    const request = await peticion;
    const cuerpo = request.postDataJSON();
    expect((await request.response())?.ok()).toBe(true);
    await expectSaved(page, product.name);

    // Esperado: los vaciados van como null y los no tocados conservan su valor.
    expect(cuerpo.description).toBeNull();
    expect(cuerpo.frame.lens_height_mm).toBeNull();
    expect(cuerpo.frame.weight_g).toBeNull();
    expect(cuerpo.name).toBe(product.name);
    expect(cuerpo.slug).toBe(product.slug);
    expect(cuerpo.category).toBe('frame');
    expect(cuerpo.brand_id).toBe(product.brand.id);
    expect(String(cuerpo.frame.lens_width_mm)).toBe(anchoValor);
    expect(String(cuerpo.frame.bridge_mm)).toBe(puenteValor);
    expect(String(cuerpo.frame.temple_mm)).toBe(varillaValor);

    // Reabrir: los campos vaciados aparecen vacíos.
    await productRow(page, product.name).getByRole('link', { name: 'Editar' }).click();
    await expect(nombre).toHaveValue(product.name);
    await expect(descripcion).toHaveValue('');
    await expect(alto).toHaveValue('');
    await expect(peso).toHaveValue('');
    await expect(ancho).toHaveValue(anchoValor);
    await expect(puente).toHaveValue(puenteValor);
    await expect(varilla).toHaveValue(varillaValor);
    await expect(slug).toHaveValue(product.slug);
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
