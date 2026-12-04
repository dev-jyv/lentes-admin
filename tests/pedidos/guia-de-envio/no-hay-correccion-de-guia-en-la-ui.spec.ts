// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Guía de envío', () => {
  test('No hay corrección de guía en la UI', async ({ page }) => {
    // 1. Precondicion: GET detalle P4 (shipped con guia). Revisar la pagina.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P4.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P4)}` })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Guía' }).getByText('DHL · E2E-GUIA-001')).toBeVisible();

    // Sin inputs 'Paquetería' / 'Número de guía'
    await expect(page.getByLabel('Paquetería')).toHaveCount(0);
    await expect(page.getByLabel('Número de guía')).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('combobox')).toHaveCount(0);

    // Sin boton 'Corregir/Editar guía'
    await expect(page.getByRole('button', { name: /corregir|editar|modificar/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /corregir|editar|modificar/i })).toHaveCount(0);

    // Ninguna accion reenvia status 'shipped'
    await expect(page.getByRole('button', { name: /marcar enviado|reenviar/i })).toHaveCount(0);
    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await expect(acciones.getByRole('button')).toHaveCount(1);
    await expect(acciones.getByRole('button', { name: 'Marcar entregado' })).toBeVisible();

    // Si en el futuro se agrega la edicion, este escenario debe actualizarse
    // (PATCH solo con tracking_* sin cambiar estado). Hoy: ningun PATCH.
    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
