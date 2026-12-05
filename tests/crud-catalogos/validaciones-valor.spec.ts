// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, countRequests } from '../support/crud';

const isCreate = (r: { method(): string; url(): string }) => r.method() === 'POST' && /\/v1\/admin\/catalogs\/[^/]+\/values$/.test(new URL(r.url()).pathname);

test.describe('Catálogos', () => {
  test('Validaciones del formulario: etiqueta, código y muestra de color', async ({ page }) => {
    const writes = countRequests(page, isCreate);
    await open(page, '/catalogos/frame_shape/nuevo');
    const form = page.locator('form');
    const etiqueta = form.getByRole('textbox', { name: 'Etiqueta (máx. 40)' });
    const codigo = form.getByRole('textbox', { name: 'Código' });
    const guardar = form.getByRole('button', { name: 'Guardar' });

    // 1. Vacío.
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('Revisa los campos obligatorios.');
    await expect(etiqueta).toHaveAttribute('aria-invalid', 'true');
    await expect(etiqueta).toHaveAccessibleDescription(/Este campo es obligatorio\./);

    // 2. Código que no empieza con letra.
    await etiqueta.fill(`${PREFIX}Forma ${stamp()}`);
    await codigo.fill('9forma');
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('El código debe empezar con letra y llevar de 2 a 40 minúsculas, números o guiones bajos.');

    // 3. Color nuevo sin muestra, y con una muestra inválida.
    await open(page, '/catalogos/frame_color/nuevo');
    await etiqueta.fill(`${PREFIX}Color ${stamp()}`);
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('Un color nuevo necesita su muestra de color.');
    await form.getByRole('textbox', { name: 'Muestra de color' }).fill('rojo');
    await guardar.click();
    await expect(form.getByRole('alert')).toHaveText('Usa #rrggbb, o conic-gradient(#rrggbb, #rrggbb, …) con 2 a 12 colores.');

    expect(writes.count).toBe(0);

    // 4. Catálogo fijo por enlace directo: no ofrece formulario.
    await open(page, '/catalogos/lens_type/nuevo');
    await expect(page.getByRole('alert')).toHaveText('Tipo de lente y reemplazo no admiten valores nuevos.');
    await expect(page.locator('form')).toHaveCount(0);
  });

  test('Código repetido: la API lo rechaza (400) y se muestra su motivo', async ({ page, crud }) => {
    const existente = await crud.catalogValue('frame_shape');
    await open(page, '/catalogos/frame_shape/nuevo');
    const form = page.locator('form');
    await form.getByRole('textbox', { name: 'Etiqueta (máx. 40)' }).fill(`${PREFIX}Dup ${stamp()}`);
    await form.getByRole('textbox', { name: 'Código' }).fill(existente.code);
    const post = page.waitForResponse((r) => isCreate(r.request()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res = await post;
    // El contrato define 400 (no 409) para un código repetido en catálogos.
    expect(res.status()).toBe(400);
    const { detail } = (await res.json()) as { detail: string };
    expect(detail).toContain(existente.code);

    await expect(form.getByRole('alert')).toHaveText(detail);
    await expect(page).toHaveURL(/\/catalogos\/frame_shape\/nuevo$/);
  });
});
