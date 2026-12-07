// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Rechazar con motivo obligatorio', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await page.goto('/recetas');
    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });

    await r1.getByRole('button', { name: 'Rechazar' }).click();

    // El motivo reemplaza los botones de la tarjeta y recibe el foco.
    const reason = r1.getByRole('textbox', { name: 'Motivo del rechazo (se le muestra al cliente)' });
    await expect(reason).toBeFocused();
    await expect(reason).toHaveValue('');
    await expect(r1.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
    const send = r1.getByRole('button', { name: 'Rechazar' });
    await expect(send).toHaveCount(1);
    await expect(r1.getByRole('button', { name: 'Cancelar' })).toBeVisible();

    // Vacío o solo espacios: no se puede enviar.
    await expect(send).toBeDisabled();
    await reason.fill('   ');
    await expect(send).toBeDisabled();
    expect(mock.patches()).toEqual([]);

    // Con motivo: se manda recortado.
    await reason.fill('  Receta vencida, sube una nueva.  ');
    await expect(send).toBeEnabled();
    await send.click();

    await expect(r1).toHaveCount(0);
    expect(mock.patches()).toHaveLength(1);
    expect(mock.patches()[0].body).toEqual({ status: 'rejected', reject_reason: 'Receta vencida, sube una nueva.' });
    await expect(page.getByRole('heading', { level: 1, name: 'Recetas' })).toBeFocused();
    // La otra receta pendiente sigue con sus botones.
    const r2 = page.getByRole('listitem').filter({ hasText: R.R2.customer_email });
    await expect(r2.getByRole('button', { name: 'Aprobar' })).toBeEnabled();

    await page.getByRole('group', { name: 'Estado' }).getByRole('button', { name: 'Rechazadas' }).click();
    const rejected = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    await expect(rejected.getByText('Motivo: Receta vencida, sube una nueva.')).toBeVisible();

    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(mock.unexpected).toEqual([]);
  });
});
