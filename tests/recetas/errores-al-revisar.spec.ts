// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, problem, R, type RxReply } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Errores al revisar: 409 y 500', async ({ page }) => {
    const replies: RxReply[] = [
      problem(409, 'Conflict', 'La receta está vencida: no se puede aprobar.'),
      { status: 409, problem: true, body: { type: 'about:blank', title: 'Conflict', status: 409 } },
      { status: 500 },
    ];
    const mock = await mockPrescriptions(page, { patch: () => replies.shift() ?? problem(500, 'E2E: sin respuesta') });
    await page.goto('/recetas');
    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    const approve = r1.getByRole('button', { name: 'Aprobar' });

    // 1. Aprobar con 409 (receta vencida): se muestra el detail y la receta sigue.
    await approve.click();
    await expect(page.getByRole('alert')).toHaveText('La receta está vencida: no se puede aprobar.');
    await expect(r1).toBeVisible();
    await expect(approve).toBeEnabled();

    // 2. Rechazar con 409 sin detail: se muestra el title y el motivo escrito se conserva.
    await r1.getByRole('button', { name: 'Rechazar' }).click();
    const reason = r1.getByRole('textbox', { name: 'Motivo del rechazo (se le muestra al cliente)' });
    await reason.fill('Ya fue revisada en otra pestaña');
    await r1.getByRole('button', { name: 'Rechazar' }).click();
    await expect(page.getByRole('alert')).toHaveText('Conflict');
    await expect(reason).toHaveValue('Ya fue revisada en otra pestaña');
    await expect(r1.getByRole('button', { name: 'Rechazar' })).toBeEnabled();
    await r1.getByRole('button', { name: 'Cancelar' }).click();

    // 3. Aprobar con 500 sin cuerpo: mensaje genérico de la pantalla.
    await approve.click();
    await expect(page.getByRole('alert')).toHaveText('No se pudo guardar la revisión.');
    await expect(r1).toBeVisible();
    await expect(approve).toBeEnabled();

    expect(mock.patches()).toHaveLength(3);
    expect(mock.patches()[1].body).toEqual({ status: 'rejected', reject_reason: 'Ya fue revisada en otra pestaña' });
    expect(mock.unexpected).toEqual([]);
  });
});
