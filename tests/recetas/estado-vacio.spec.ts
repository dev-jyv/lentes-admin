// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Estado vacío', async ({ page }) => {
    const mock = await mockPrescriptions(page, { items: [] });
    await page.goto('/recetas');

    await expect(page.getByRole('heading', { level: 1, name: 'Recetas' })).toBeVisible();
    await expect(page.getByText('No hay recetas en este estado.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);

    for (const tab of ['Aprobadas', 'Rechazadas']) {
      await page.getByRole('group', { name: 'Estado' }).getByRole('button', { name: tab }).click();
      await expect(page.getByRole('group', { name: 'Estado' }).getByRole('button', { name: tab })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('No hay recetas en este estado.')).toBeVisible();
    }
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(mock.unexpected).toEqual([]);
  });
});
