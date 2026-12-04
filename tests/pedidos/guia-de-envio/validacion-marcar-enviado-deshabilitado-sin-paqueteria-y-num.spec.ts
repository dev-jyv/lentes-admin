// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Guía de envío', () => {
  test("Validación: 'Marcar enviado' deshabilitado sin paquetería y número", async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: GET detalle P3 (preparing). Pulsar 'Marcar enviado' para abrir el formulario.
    await page.goto(`/pedidos/${P.P3.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P3)}` })).toBeVisible();
    await page.getByRole('button', { name: 'Marcar enviado' }).click();

    const carrier = page.getByLabel('Paquetería');
    const tracking = page.getByLabel('Número de guía');
    const confirmar = page.getByRole('button', { name: 'Marcar enviado' });
    await expect(carrier).toBeVisible();
    await expect(tracking).toBeVisible();
    await expect(confirmar).toBeDisabled();

    // 2. Llenar solo Paqueteria 'DHL'.
    await carrier.fill('DHL');
    await expect(confirmar).toBeDisabled();

    // 3. Vaciar Paqueteria y llenar solo Numero de guia.
    await carrier.fill('');
    await tracking.fill('E2E-GUIA-001');
    await expect(confirmar).toBeDisabled();

    // 4. Escribir solo espacios en ambos campos.
    await carrier.fill('   ');
    await tracking.fill('   ');
    await expect(confirmar).toBeDisabled();

    // 5. Llenar ambos con valores validos.
    await carrier.fill('DHL');
    await tracking.fill('E2E-GUIA-001');
    await expect(confirmar).toBeEnabled();
    expect(mock.patches()).toEqual([]);

    expect(mock.unexpected).toEqual([]);
  });
});
