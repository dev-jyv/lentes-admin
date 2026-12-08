// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Distancia pupilar de una receta de armazones', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await page.goto('/recetas');
    const r2 = page.getByRole('listitem').filter({ hasText: R.R2.customer_email });
    // Campo de texto con teclado decimal (admite coma), no spinbutton.
    const pd = r2.getByRole('textbox', { name: 'Distancia pupilar (mm)' });
    const save = r2.getByRole('button', { name: 'Guardar' });
    await expect(pd).toHaveAttribute('inputmode', 'decimal');

    // Sin valor: el error queda junto al campo (aria-invalid y descrito por él) y no hay PATCH.
    await save.click();
    await expect(r2.getByRole('alert')).toHaveText('Captura la distancia pupilar.');
    await expect(pd).toHaveAttribute('aria-invalid', 'true');
    await expect(pd).toHaveAccessibleDescription(/Captura la distancia pupilar\./);
    expect(mock.patches()).toEqual([]);

    // Fuera de rango (40–80): otro error en el mismo lugar; al escribir de nuevo se limpia.
    await pd.fill('90');
    await save.click();
    await expect(r2.getByRole('alert')).toHaveText('La distancia pupilar debe estar entre 40 y 80 mm.');
    expect(mock.patches()).toEqual([]);
    await pd.fill('62,5');
    await expect(r2.getByRole('alert')).toHaveCount(0);
    await expect(pd).not.toHaveAttribute('aria-invalid', 'true');

    // Con valor (coma decimal): PATCH solo con pd_mm; la receta sigue pendiente, se anuncia y el aviso de
    // obligatoria desaparece.
    await save.click();
    await expect.poll(() => mock.patches().length).toBe(1);
    expect(mock.patches()[0].url.pathname).toBe(`/v1/admin/prescriptions/${R.R2.id}`);
    expect(mock.patches()[0].body).toEqual({ pd_mm: 62.5 });
    await expect(page.getByRole('status').filter({ hasText: `Se guardó la distancia pupilar de ${R.R2.customer_email}.` })).toBeAttached();
    await expect(r2.getByText('Obligatoria para mandar a laboratorio.')).toHaveCount(0);
    await expect(pd).toHaveValue('62.5');
    await expect(r2.getByRole('button', { name: 'Aprobar' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(mock.unexpected).toEqual([]);
  });
});
