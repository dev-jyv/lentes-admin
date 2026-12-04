// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Guía de envío', () => {
  test('Cancelar el formulario de guía', async ({ page }) => {
    // 1. Precondicion: GET detalle P3. Abrir 'Marcar enviado', escribir datos y pulsar 'Cancelar'.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P3.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P3)}` })).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    await acciones.getByLabel('Paquetería').fill('DHL');
    await acciones.getByLabel('Número de guía').fill('E2E-GUIA-003');
    await expect(acciones.getByLabel('Número de guía')).toHaveValue('E2E-GUIA-003');

    await acciones.getByRole('button', { name: 'Cancelar', exact: true }).click();

    // El formulario se cierra y reaparecen 'Marcar enviado' y 'Cancelar pedido'
    await expect(acciones.getByLabel('Paquetería')).toHaveCount(0);
    await expect(acciones.getByLabel('Número de guía')).toHaveCount(0);
    await expect(acciones.getByRole('button', { name: 'Marcar enviado' })).toBeVisible();
    await expect(acciones.getByRole('button', { name: 'Cancelar pedido' })).toBeVisible();

    // El estado sigue 'Preparando'
    await expect(page.getByText('Preparando', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('region', { name: 'Guía' })).toHaveCount(0);

    // No se envia PATCH
    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
