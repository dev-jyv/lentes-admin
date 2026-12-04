// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Detalle', () => {
  test('Detalle de pedido pagado: datos, artículos y totales', async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: simular GET /v1/admin/orders/<id P2> -> 200 P2 (paid, paid_at presente). Ir a /pedidos/<id P2>.
    await page.goto(`/pedidos/${P.P2.id}`);
    await expect(page.getByRole('link', { name: '← Pedidos' })).toBeVisible();
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();
    const subtitulo = page.getByText('cliente.ficticio@example.com', { exact: false });
    await expect(subtitulo).toContainText(/creado .+/);
    await expect(subtitulo).toContainText(/pagado .+/);

    // 2. Revisar H2 'Artículos' y la tabla.
    await expect(page.getByRole('heading', { level: 2, name: 'Artículos' })).toBeVisible();
    const tabla = page.getByRole('table');
    for (const col of ['Producto', 'Ojo', 'Cant.', 'Precio']) {
      await expect(tabla.getByRole('columnheader', { name: col })).toBeVisible();
    }
    const fila = tabla.getByRole('row').filter({ hasText: 'Acuvue Oasys' });
    await expect(fila).toHaveCount(1);
    await expect(fila).toContainText('Acuvue Oasys');
    await expect(fila).toContainText('Johnson');
    await expect(fila).toContainText('E2E-SKU-1');
    await expect(fila).toContainText('Esf -2.00 · CB 8.6 · Diám 14.2');
    await expect(fila.getByRole('cell', { name: /Derecho/ })).toBeVisible();
    await expect(fila.getByRole('cell', { name: /2/ }).first()).toBeVisible();
    await expect(fila).toContainText('$550.00');

    // 3. Revisar totales y direccion.
    const totales = page.locator('dl');
    await expect(totales.locator('div', { hasText: 'Subtotal' })).toContainText('$1,100.00');
    await expect(totales.locator('div', { hasText: 'Envío' })).toContainText('$100.00');
    await expect(totales.locator('div', { hasText: /^Total/ })).toContainText('$1,200.00');
    await expect(totales.getByText('Descuento')).toHaveCount(0);

    await expect(page.getByRole('heading', { level: 2, name: 'Envío a' })).toBeVisible();
    const direccion = page.getByRole('region', { name: 'Envío a' });
    await expect(direccion).toContainText('Persona Ficticia');
    await expect(direccion).toContainText('Calle Falsa 123');
    await expect(direccion).toContainText('Colonia Demo, Ciudad Demo');
    await expect(direccion).toContainText('CDMX 00000');
    await expect(direccion).toContainText('Tel. 5500000000');

    await expect(page.getByRole('heading', { level: 2, name: 'Guía' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Recetas' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Antes de mandar a laboratorio' })).toHaveCount(0);
    await expect(page.getByText('Requiere reembolso manual.')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
