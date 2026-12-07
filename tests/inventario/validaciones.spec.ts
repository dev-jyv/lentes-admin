// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, gotoInventario, registerAdjustment, stockRow } from '../support/ops';

test.describe('Inventario', () => {
  test('Validaciones del ajuste', async ({ page, ops }) => {
    const product = await ops.product();
    const v = await ops.variant(product, { stock: 2 });
    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes(`/v1/admin/variants/${v.id}/stock-adjustments`)) posts++;
    });
    await gotoInventario(page, 2);
    await stockRow(page, v.sku).getByRole('button', { name: 'Ajustar' }).click();
    const panel = adjustPanel(page, v.sku);
    const alert = panel.getByRole('alert');
    const quantity = panel.getByRole('spinbutton', { name: 'Cantidad (+ suma, − resta)' });

    // Sin cantidad: el error se asocia a la cantidad (aria-invalid y aria-describedby).
    await registerAdjustment(panel, {});
    await expect(alert).toHaveText('Captura una cantidad entera.');
    await expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await expect(quantity).toHaveAccessibleDescription('Captura una cantidad entera.');
    // Cero.
    await registerAdjustment(panel, { quantity: '0' });
    await expect(alert).toHaveText('El ajuste no puede ser 0.');
    // Decimal: el campo es type=number con step=1, así que la validación nativa del navegador bloquea el envío
    // (globo "valor válido") antes que la de la pantalla; no sale ningún POST.
    await registerAdjustment(panel, { quantity: '1.5' });
    expect(await quantity.evaluate((el: HTMLInputElement) => el.validity.stepMismatch)).toBe(true);
    await expect(panel.getByRole('status')).toHaveCount(0);
    // Dejaría la existencia negativa.
    await registerAdjustment(panel, { quantity: '-3' });
    await expect(alert).toHaveText('La existencia no puede quedar negativa (hay 2).');

    // "Otro" exige nota (y la etiqueta lo dice).
    await expect(panel.getByText('(obligatoria)')).toHaveCount(0);
    await registerAdjustment(panel, { quantity: '1', reason: 'Otro (explicar en la nota)' });
    await expect(panel.getByRole('textbox', { name: 'Nota (obligatoria)' })).toBeVisible();
    await expect(alert).toHaveText('Explica el motivo en la nota.');
    // Ahora el error es de la nota: se marca ella y la cantidad ya no.
    const note = panel.getByRole('textbox', { name: 'Nota (obligatoria)' });
    await expect(note).toHaveAttribute('aria-invalid', 'true');
    await expect(note).toHaveAccessibleDescription('Explica el motivo en la nota.');
    await expect(quantity).not.toHaveAttribute('aria-invalid', 'true');
    await registerAdjustment(panel, { note: '   ' });
    await expect(alert).toHaveText('Explica el motivo en la nota.');

    await expect(panel.getByRole('status')).toHaveCount(0);
    expect(posts).toBe(0);
    expect((await ops.getVariant(v.id))?.stock).toBe(2);

    // Bajar exactamente a 0 sí se permite.
    await registerAdjustment(panel, { quantity: '-2', reason: 'Corrección por conteo', note: '' });
    await expect(panel.getByRole('status')).toHaveText('Listo. Existencia: 0.');
    await expect(alert).toHaveCount(0);
    await expect(quantity).not.toHaveAttribute('aria-invalid', 'true');
    expect(posts).toBe(1);
    expect((await ops.getVariant(v.id))?.stock).toBe(0);
  });
});
