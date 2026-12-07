// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';
import { mockPrescriptions, R } from '../support/ops-recetas-mock';

test.describe('Recetas', () => {
  test('Lista de pendientes', async ({ page }) => {
    const mock = await mockPrescriptions(page);
    await page.goto('/recetas');

    await expect(page.getByRole('heading', { level: 1, name: 'Recetas' })).toBeVisible();
    const tabs = page.getByRole('group', { name: 'Estado' });
    await expect(tabs.getByRole('button', { name: 'Pendientes' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tabs.getByRole('button', { name: 'Aprobadas' })).toHaveAttribute('aria-pressed', 'false');
    await expect(tabs.getByRole('button', { name: 'Rechazadas' })).toHaveAttribute('aria-pressed', 'false');

    // Solo las pendientes (R1 y R2), pedidas con status=pending.
    const r1 = page.getByRole('listitem').filter({ hasText: R.R1.customer_email });
    const r2 = page.getByRole('listitem').filter({ hasText: R.R2.customer_email });
    await expect(r1).toBeVisible();
    await expect(r2).toBeVisible();
    await expect(page.getByText(R.R3.customer_email)).toHaveCount(0);
    await expect(page.getByText(R.R4.customer_email)).toHaveCount(0);
    expect(mock.lists().some((c) => c.url.searchParams.get('status') === 'pending')).toBe(true);
    expect(mock.lists().every((c) => c.url.searchParams.get('status') === 'pending')).toBe(true);

    // R1: lentes de contacto, médico con cédula, fechas y graduación.
    await expect(r1.getByText('Lentes de contacto', { exact: true })).toBeVisible();
    await expect(r1).toContainText(/Dr\(a\)\. Ana Ficticia\s+·\s+Cédula 1234567\s+·\s+emitida 1 nov\.? 2026\s+·\s+vigente hasta 1 nov\.? 2027/);
    await expect(r1).toContainText(/Subida \d{1,2} nov\.? 2026/);
    const grid1 = r1.getByRole('table', { name: 'Graduación' });
    await expect(grid1.getByRole('columnheader')).toHaveText(['Ojo', 'Esf', 'Cil', 'Eje', 'Add']);
    await expect(grid1.getByRole('row', { name: /^OD/ }).getByRole('cell')).toHaveText(['-2.00', '-0.75', '180', '—']);
    await expect(grid1.getByRole('row', { name: /^OI/ }).getByRole('cell')).toHaveText(['+1.25', '—', '—', '—']);
    await expect(r1.getByRole('button', { name: 'Aprobar' })).toBeEnabled();
    await expect(r1.getByRole('button', { name: 'Rechazar' })).toBeEnabled();
    await expect(r1.getByRole('textbox', { name: 'Distancia pupilar (mm)' })).toHaveCount(0);

    // R2: armazones, sin cédula, con adición y distancia pupilar pendiente.
    await expect(r2.getByText('Armazones', { exact: true })).toBeVisible();
    await expect(r2).toContainText(/Dr\(a\)\. Luis Demo\s+·\s+emitida/);
    await expect(r2).not.toContainText('Cédula');
    const grid2 = r2.getByRole('table', { name: 'Graduación' });
    await expect(grid2.getByRole('row', { name: /^OD/ }).getByRole('cell')).toHaveText(['0.00', '—', '—', '+2.00']);
    await expect(grid2.getByRole('row', { name: /^OI/ }).getByRole('cell')).toHaveText(['-0.50', '—', '—', '+2.00']);
    await expect(r2.getByRole('textbox', { name: 'Distancia pupilar (mm)' })).toHaveValue('');
    await expect(r2.getByText('Obligatoria para mandar a laboratorio.')).toBeVisible();

    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(mock.unexpected).toEqual([]);
  });
});
