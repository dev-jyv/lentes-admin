// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { FILE_HOST, mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Ver archivo de la receta', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    // El archivo (URL prefirmada de R2 en la vida real) se simula en todo el contexto: la pestaña nueva también.
    await page.context().route(`${FILE_HOST}/**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/plain', body: 'Receta ficticia E2E-OPS' }),
    );
    await page.goto('/recetas');

    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    const link = r1.getByRole('link', { name: 'Ver archivo' });
    await expect(link).toHaveAttribute('href', R.R1.file_url!);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    const popupPromise = page.waitForEvent('popup');
    await link.click();
    const popup = await popupPromise;
    await expect(popup).toHaveURL(R.R1.file_url!);
    await expect(popup.getByText('Receta ficticia E2E-OPS')).toBeVisible();
    await popup.close();

    // La receta sin archivo no ofrece el enlace.
    const r2 = page.getByRole('listitem').filter({ hasText: R.R2.customer_email });
    await expect(r2).toBeVisible();
    await expect(r2.getByRole('link', { name: 'Ver archivo' })).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
