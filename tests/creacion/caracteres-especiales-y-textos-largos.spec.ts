// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoNuevoProducto, productRow } from '../fixtures';

test.describe('Creación', () => {
  test('Caracteres especiales y textos largos', async ({ page, e2eProducts }) => {
    const dialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);
    const form = page.locator('form');

    async function openForm(name: string, description?: string) {
      await gotoNuevoProducto(page);
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');
      await form.getByRole('combobox', { name: 'Tipo de lente' }).selectOption('Esférico');
      await form.getByRole('combobox', { name: 'Reemplazo' }).selectOption('Diario');
      await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('30');
      if (description !== undefined) {
        await form.getByRole('textbox', { name: 'Descripción' }).fill(description);
      }
    }

    // 1. Nombre con acentos, emoji, comillas y <script>alert(1)</script>.
    const stamp1 = String(Date.now());
    const name1 = `E2E-Ñandú "Óptica" 👓 <script>alert(1)</script> ${stamp1}`;
    // 2. Descripción con saltos de línea y HTML.
    const description = 'Línea 1\nLínea 2 <b>negrita</b>\n<img src=x onerror=alert(2)>';
    e2eProducts.track(name1);
    await openForm(name1, description);

    // El slug autogenerado solo contiene a-z, 0-9 y guiones.
    const slug1 = await form.getByRole('textbox', { name: 'Slug (URL)' }).inputValue();
    expect(slug1).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

    const req1 = page.waitForRequest(isCreate);
    const res1 = page.waitForResponse((r) => isCreate(r.request()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    const body1 = (await req1).postDataJSON();
    expect(body1.name).toBe(name1);
    expect(body1.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(body1.description).toBe(description);
    expect((await res1).status()).toBe(201);

    // Esperado: el texto se muestra escapado (literal) en la tabla y en el aviso, y no se ejecuta HTML.
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('status')).toHaveText(`Se guardó «${name1}».`);
    const row1 = productRow(page, name1);
    await expect(row1).toBeVisible();
    await expect(row1).toContainText('<script>alert(1)</script>');
    await expect(row1).toContainText('Ñandú "Óptica" 👓');
    await expect(page.locator('tbody script')).toHaveCount(0);
    expect(dialogs).toEqual([]);

    // 3. Nombre de 200 caracteres (segundo producto).
    const stamp2 = String(Date.now() + 1);
    const prefix = `E2E-${stamp2}-`;
    const name200 = prefix + 'x'.repeat(200 - prefix.length);
    expect(name200).toHaveLength(200);
    e2eProducts.track(name200);
    await openForm(name200);

    const res2Promise = page.waitForResponse((r) => isCreate(r.request()));
    await form.getByRole('button', { name: 'Guardar' }).click();
    const res2 = await res2Promise;
    // El contrato no define el comportamiento: se acepta 201 o 400 y se documenta.
    expect([201, 400]).toContain(res2.status());

    if (res2.status() === 201) {
      await expect(page).toHaveURL(/\/productos$/);
      const created = (await res2.json()) as { name?: string };
      const shown = created.name ?? '';
      await expect(productRow(page, shown)).toBeVisible();
      const truncated = shown.length < name200.length;
      test.info().annotations.push({
        type: 'nombre-200',
        description: truncated
          ? `La API aceptó (201) y TRUNCÓ el nombre de 200 a ${shown.length} caracteres.`
          : 'La API aceptó (201) el nombre de 200 caracteres sin truncarlo.',
      });
    } else {
      test.info().annotations.push({
        type: 'nombre-200',
        description: `La API rechazó (400) el nombre de 200 caracteres: ${await res2.text()}`,
      });
      await expect(form.getByRole('alert')).toBeVisible();
    }

    expect(dialogs).toEqual([]);
  });
});
