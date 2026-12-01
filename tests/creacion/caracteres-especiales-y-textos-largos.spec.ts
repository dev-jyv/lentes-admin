// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos, type Page } from '../fixtures';

test.describe('Creación', () => {
  test('Caracteres especiales y textos largos', async ({ page }) => {
    // BASE_URL es producción y los productos no se pueden borrar: se registran para retirarlos al final.
    const stamps: string[] = [];
    const dialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    const isCreate = (r: { method(): string; url(): string }) =>
      r.method() === 'POST' && /\/v1\/(?:admin\/)?products\/?$/.test(new URL(r.url()).pathname);

    async function openForm(name: string, description?: string) {
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      const form = page.getByRole('region', { name: 'Nuevo producto' });
      await expect(form).toBeVisible();
      await form.getByRole('combobox', { name: 'Marca' }).selectOption({ index: 1 });
      await form.getByRole('textbox', { name: 'Nombre' }).fill(name);
      await expect(form.getByRole('textbox', { name: 'Slug (URL)' })).not.toHaveValue('');
      await form.getByRole('combobox', { name: 'Tipo de lente' }).selectOption('Esférico');
      await form.getByRole('combobox', { name: 'Reemplazo' }).selectOption('Diario');
      await form.getByRole('spinbutton', { name: 'Piezas por caja' }).fill('30');
      if (description !== undefined) {
        await form.getByRole('textbox', { name: 'Descripción' }).fill(description);
      }
      return form;
    }

    try {
      await gotoProductos(page);

      // 1. Nombre con acentos, emoji, comillas y <script>alert(1)</script>.
      const stamp1 = String(Date.now());
      const name1 = `E2E-Ñandú "Óptica" 👓 <script>alert(1)</script> ${stamp1}`;
      // 2. Descripción con saltos de línea y HTML.
      const description = 'Línea 1\nLínea 2 <b>negrita</b>\n<img src=x onerror=alert(2)>';
      stamps.push(stamp1);
      const form1 = await openForm(name1, description);

      // El slug autogenerado solo contiene a-z, 0-9 y guiones.
      const slug1 = await form1.getByRole('textbox', { name: 'Slug (URL)' }).inputValue();
      expect(slug1).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

      const req1 = page.waitForRequest(isCreate);
      const res1 = page.waitForResponse((r) => isCreate(r.request()));
      await form1.getByRole('button', { name: 'Guardar' }).click();
      const body1 = (await req1).postDataJSON();
      expect(body1.name).toBe(name1);
      expect(body1.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(body1.description).toBe(description);
      expect((await res1).status()).toBe(201);
      await expect(form1).toBeHidden();

      // Esperado: el texto se muestra escapado (literal) en la tabla y no se ejecuta HTML.
      const row1 = page.getByRole('row', { name: new RegExp(stamp1) });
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
      stamps.push(stamp2);
      const form2 = await openForm(name200);

      const res2Promise = page.waitForResponse((r) => isCreate(r.request()));
      await form2.getByRole('button', { name: 'Guardar' }).click();
      const res2 = await res2Promise;
      // El contrato no define el comportamiento: se acepta 201 o 400 y se documenta.
      expect([201, 400]).toContain(res2.status());

      if (res2.status() === 201) {
        await expect(form2).toBeHidden();
        const row2 = page.getByRole('row', { name: new RegExp(stamp2) });
        await expect(row2).toBeVisible();
        const created = (await res2.json()) as { name?: string };
        const shown = created.name ?? '';
        const truncated = shown.length < name200.length;
        test.info().annotations.push({
          type: 'nombre-200',
          description: truncated
            ? `La API aceptó (201) y TRUNCÓ el nombre de 200 a ${shown.length} caracteres.`
            : 'La API aceptó (201) el nombre de 200 caracteres sin truncarlo.',
        });
      } else {
        stamps.splice(stamps.indexOf(stamp2), 1);
        test.info().annotations.push({
          type: 'nombre-200',
          description: `La API rechazó (400) el nombre de 200 caracteres: ${await res2.text()}`,
        });
        await expect(form2.getByRole('alert')).toBeVisible();
      }

      expect(dialogs).toEqual([]);
    } finally {
      await retire(page, stamps);
    }
  });
});

/** Retira (desactiva) los productos E2E creados: "Editar" → desmarcar "Activo" → "Guardar". */
async function retire(page: Page, stamps: string[]) {
  if (!stamps.length) return;
  await gotoProductos(page);
  for (const stamp of stamps) {
    const row = page.getByRole('row', { name: new RegExp(stamp) });
    if (!(await row.count())) continue;
    await row.getByRole('button', { name: 'Editar' }).click();
    const edit = page.getByRole('region', { name: 'Editar producto' });
    await edit.getByRole('checkbox', { name: 'Activo (visible en la tienda)' }).uncheck();
    await edit.getByRole('button', { name: 'Guardar' }).click();
    await expect(row.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
  }
}
