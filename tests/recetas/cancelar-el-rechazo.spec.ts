// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Cancelar el rechazo', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await page.goto('/recetas');
    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    const reason = r1.getByRole('textbox', { name: 'Motivo del rechazo (se le muestra al cliente)' });

    await r1.getByRole('button', { name: 'Rechazar' }).click();
    await expect(reason).toBeFocused();
    await reason.fill('Motivo que no se envía');

    await r1.getByRole('button', { name: 'Cancelar' }).click();

    // Vuelven los botones y el foco regresa a "Rechazar" de esa receta (WCAG 2.4.3).
    await expect(reason).toHaveCount(0);
    await expect(r1.getByRole('button', { name: 'Aprobar' })).toBeVisible();
    await expect(r1.getByRole('button', { name: 'Rechazar' })).toBeFocused();
    expect(mock.patches()).toEqual([]);

    // Al reabrir, el motivo anterior no se conserva.
    await r1.getByRole('button', { name: 'Rechazar' }).click();
    await expect(reason).toHaveValue('');
    await expect(r1.getByRole('button', { name: 'Rechazar' })).toBeDisabled();

    // Con teclado: Enter en Cancelar también devuelve el foco.
    await r1.getByRole('button', { name: 'Cancelar' }).focus();
    await page.keyboard.press('Enter');
    await expect(r1.getByRole('button', { name: 'Rechazar' })).toBeFocused();

    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
