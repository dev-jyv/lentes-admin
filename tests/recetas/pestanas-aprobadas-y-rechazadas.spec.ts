// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Pestañas Aprobadas y Rechazadas', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await page.goto('/recetas');
    const tabs = page.getByRole('group', { name: 'Estado' });
    await expect(page.getByText(R.R1.customer_email)).toBeVisible();

    await tabs.getByRole('button', { name: 'Aprobadas' }).click();
    await expect(tabs.getByRole('button', { name: 'Aprobadas' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tabs.getByRole('button', { name: 'Pendientes' })).toHaveAttribute('aria-pressed', 'false');
    const r3 = page.getByRole('listitem').filter({ hasText: R.R3.customer_email });
    await expect(r3).toBeVisible();
    await expect(page.getByText(R.R1.customer_email)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Rechazar' })).toHaveCount(0);
    expect(mock.lists().some((c) => c.url.searchParams.get('status') === 'approved')).toBe(true);

    await tabs.getByRole('button', { name: 'Rechazadas' }).click();
    await expect(tabs.getByRole('button', { name: 'Rechazadas' })).toHaveAttribute('aria-pressed', 'true');
    const r4 = page.getByRole('listitem').filter({ hasText: R.R4.customer_email });
    await expect(r4.getByText('Motivo: La foto está borrosa.')).toBeVisible();
    await expect(page.getByText(R.R3.customer_email)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Rechazar' })).toHaveCount(0);
    expect(mock.lists().some((c) => c.url.searchParams.get('status') === 'rejected')).toBe(true);

    await tabs.getByRole('button', { name: 'Pendientes' }).click();
    await expect(page.getByText(R.R1.customer_email)).toBeVisible();
    await expect(page.getByText(R.R2.customer_email)).toBeVisible();
    await expect(page.getByText(R.R4.customer_email)).toHaveCount(0);

    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
