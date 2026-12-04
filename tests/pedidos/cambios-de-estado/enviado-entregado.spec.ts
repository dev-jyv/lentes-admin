// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cambios de estado', () => {
  test('Enviado -> Entregado', async ({ page }) => {
    // 1. Precondicion: GET detalle P4 (shipped); PATCH -> 200 P5 (delivered, conserva guia). Pulsar 'Marcar entregado'.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P4.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P4)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Enviado', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Marcar entregado' }).click();

    // Body {"status":"delivered"}
    await expect.poll(() => mock.patches().length).toBe(1);
    expect(mock.patches()[0].method).toBe('PATCH');
    expect(mock.patches()[0].url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P4.id}$`));
    expect(mock.patches()[0].body).toEqual({ status: 'delivered' });

    // Badge 'Entregado'; desaparece 'Cambiar estado'; la guia sigue visible
    await expect(titulo.locator('..').getByText('Entregado', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cambiar estado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Marcar entregado' })).toHaveCount(0);
    const guia = page.getByRole('region', { name: 'Guía' });
    await expect(guia.getByText('DHL · E2E-GUIA-001')).toBeVisible();

    expect(mock.patches()).toHaveLength(1);
    expect(mock.unexpected).toEqual([]);
  });
});
