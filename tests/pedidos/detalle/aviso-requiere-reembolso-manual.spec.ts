// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Detalle', () => {
  test("Aviso 'Requiere reembolso manual'", async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: simular GET detalle -> 200 P10 (paid, refund_required true).
    await page.goto(`/pedidos/${P.P10.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P10)}` })).toBeVisible();

    // 2. Observar el panel lateral.
    const alerta = page.getByRole('alert').filter({ hasText: 'Requiere reembolso manual.' });
    await expect(alerta).toBeVisible();
    await expect(alerta).toContainText(
      'La receta de armazones fue rechazada: reembolsa el pago en Mercado Pago y cancela el pedido.',
    );
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toBeVisible();

    expect(mock.unexpected).toEqual([]);
  });
});
