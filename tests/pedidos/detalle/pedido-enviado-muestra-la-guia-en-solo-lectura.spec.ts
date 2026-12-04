// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Detalle', () => {
  test('Pedido enviado muestra la guía en solo lectura', async ({ page }) => {
    // 1. Precondicion: simular GET detalle -> 200 P4 (shipped, DHL, E2E-GUIA-001). Ir a /pedidos/<id P4>
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P4.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P4)}` })).toBeVisible();

    // 2. Revisar la seccion 'Guía'.
    const guia = page.getByRole('region', { name: 'Guía' });
    await expect(guia).toBeVisible();
    await expect(guia.getByText('DHL · E2E-GUIA-001')).toBeVisible();

    // No hay campos editables de paqueteria ni numero de guia
    await expect(guia.getByRole('textbox')).toHaveCount(0);
    await expect(guia.getByRole('combobox')).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('combobox')).toHaveCount(0);

    // La unica accion de 'Cambiar estado' es 'Marcar entregado'
    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await expect(acciones).toBeVisible();
    await expect(acciones.getByRole('button')).toHaveCount(1);
    await expect(acciones.getByRole('button', { name: 'Marcar entregado' })).toBeVisible();

    // Solo lectura: no se envió ningún PATCH
    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
