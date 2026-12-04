// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cambios de estado', () => {
  test('Ruta completa paid -> preparing -> shipped -> delivered en una sesión', async ({ page }) => {
    // 1. Precondicion: simulacion con estado en memoria. Ir al detalle de P2 y recorrer
    // 'Marcar en preparación', 'Marcar enviado' (con guia) y 'Marcar entregado'.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P2.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` })).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await expect(acciones.getByRole('button', { name: 'Marcar en preparación' })).toBeVisible();

    // paid -> preparing
    await acciones.getByRole('button', { name: 'Marcar en preparación' }).click();
    await expect(page.getByText('Preparando', { exact: true })).toBeVisible();

    // preparing -> shipped (con guia)
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();
    const enviar = acciones.getByRole('button', { name: 'Marcar enviado' });
    await expect(enviar).toBeDisabled();
    await acciones.getByLabel('Paquetería').fill('DHL');
    await acciones.getByLabel('Número de guía').fill('E2E-GUIA-001');
    await expect(enviar).toBeEnabled();
    await enviar.click();
    await expect(page.getByText('Enviado', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Guía' }).getByText('DHL · E2E-GUIA-001')).toBeVisible();

    // shipped -> delivered
    await acciones.getByRole('button', { name: 'Marcar entregado' }).click();

    // Badge final 'Entregado' sin acciones
    await expect(page.getByText('Entregado', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Cambiar estado' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Marcar / })).toHaveCount(0);

    // Tres PATCH en orden con bodies correctos
    const patches = mock.patches();
    expect(patches.map((c) => c.url.pathname.split('/').pop())).toEqual([P.P2.id, P.P2.id, P.P2.id]);
    expect(patches.map((c) => c.body)).toEqual([
      { status: 'preparing' },
      { status: 'shipped', tracking_carrier: 'DHL', tracking_number: 'E2E-GUIA-001' },
      { status: 'delivered' },
    ]);

    // Ningun PATCH fuera de la simulacion
    expect(mock.unexpected).toEqual([]);
  });
});
