// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';
import type { AdminPrescription } from '../../src/app/api/generated/model';

test.describe('Recetas', () => {
  test('Doble clic no repite la petición', async ({ page }) => {
    // El PATCH queda retenido hasta que la prueba lo libere.
    let release!: () => void;
    let gate = new Promise<void>((resolve) => (release = resolve));
    const reviewed = new Set<string>();
    const mock = await mockPrescriptions(page, {
      list: (status) => ({
        status: 200,
        body: { items: [R.R1, R.R2].filter((r) => status === 'pending' && !reviewed.has(r.id)) },
      }),
      patch: async (id, body) => {
        await gate;
        reviewed.add(id);
        const base = [R.R1, R.R2].find((r) => r.id === id)!;
        return { status: 200, body: { ...base, ...body } as AdminPrescription };
      },
    });
    await page.goto('/recetas');
    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    const r2 = page.getByRole('listitem').filter({ hasText: R.R2.customer_email });

    // Aprobar: doble clic → un solo PATCH; el botón queda deshabilitado mientras tanto.
    await r1.getByRole('button', { name: 'Aprobar' }).dblclick();
    await expect(r1.getByRole('button', { name: 'Aprobar' })).toBeDisabled();
    await expect(r2.getByRole('button', { name: 'Aprobar' })).toBeDisabled();
    await expect.poll(() => mock.patches().length).toBe(1);
    release();
    await expect(r1).toHaveCount(0);
    expect(mock.patches()).toHaveLength(1);

    // Rechazar: doble clic en el envío del motivo → un solo PATCH.
    gate = new Promise<void>((resolve) => (release = resolve));
    await r2.getByRole('button', { name: 'Rechazar' }).click();
    await r2.getByRole('textbox', { name: 'Motivo del rechazo (se le muestra al cliente)' }).fill('Ilegible');
    await r2.getByRole('button', { name: 'Rechazar' }).dblclick();
    await expect(r2.getByRole('button', { name: 'Rechazar' })).toBeDisabled();
    await expect.poll(() => mock.patches().length).toBe(2);
    release();
    await expect(page.getByText('No hay recetas en este estado.')).toBeVisible();

    expect(mock.patches()).toHaveLength(2);
    expect(mock.patches().map((p) => p.body)).toEqual([{ status: 'approved' }, { status: 'rejected', reject_reason: 'Ilegible' }]);
    expect(mock.unexpected).toEqual([]);
  });
});
