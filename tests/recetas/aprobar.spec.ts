// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Aprobar una receta pendiente', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await page.goto('/recetas');
    const h1 = page.getByRole('heading', { level: 1, name: 'Recetas' });
    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    const r2 = page.getByRole('listitem').filter({ hasText: R.R2.customer_email });

    await r1.getByRole('button', { name: 'Aprobar' }).click();

    // PATCH solo con el estado; la receta sale de la lista y el foco va al título de la vista.
    await expect(r1).toHaveCount(0);
    expect(mock.patches()).toHaveLength(1);
    expect(mock.patches()[0].url.pathname).toBe(`/v1/admin/prescriptions/${R.R1.id}`);
    expect(mock.patches()[0].body).toEqual({ status: 'approved' });
    await expect(h1).toBeFocused();
    await expect(r2).toBeVisible();

    // Aprobar la última deja el estado vacío.
    await r2.getByRole('button', { name: 'Aprobar' }).click();
    await expect(page.getByText('No hay recetas en este estado.')).toBeVisible();
    await expect(h1).toBeFocused();
    expect(mock.patches()).toHaveLength(2);

    // Ahora están en Aprobadas.
    await page.getByRole('group', { name: 'Estado' }).getByRole('button', { name: 'Aprobadas' }).click();
    await expect(page.getByText(R.R1.customer_email)).toBeVisible();
    await expect(page.getByText(R.R2.customer_email)).toBeVisible();

    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(mock.unexpected).toEqual([]);
  });
});
