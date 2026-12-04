// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Detalle', () => {
  test('Detalle no ofrece ningún estado fuera de order-flow', async ({ page }) => {
    const mock = await mockOrders(page);

    const casos = [
      { pedido: P.P2, acciones: ['Marcar en preparación', 'Cancelar pedido'] },
      { pedido: P.P3, acciones: ['Marcar enviado', 'Cancelar pedido'] },
      { pedido: P.P4, acciones: ['Marcar entregado'] },
    ];
    const prohibidos = ['Pago pendiente', 'Expirado', 'Reembolsado', 'Pagado'];

    // 1. Precondicion: simular GET detalle para P2 (paid), P3 (preparing), P4 (shipped).
    for (const { pedido, acciones } of casos) {
      await page.goto(`/pedidos/${pedido.id}`);
      await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(pedido)}` })).toBeVisible();

      // 2. Listar los botones de 'Cambiar estado' en cada uno.
      const panel = page.getByRole('region', { name: 'Cambiar estado' });
      await expect(panel).toBeVisible();
      const botones = panel.getByRole('button');
      await expect(botones).toHaveText(acciones);
      await expect(botones).toHaveCount(acciones.length);

      for (const nombre of prohibidos) {
        await expect(panel.getByRole('button', { name: nombre })).toHaveCount(0);
      }
    }

    expect(mock.patches()).toEqual([]);
    expect(mock.unexpected).toEqual([]);
  });
});
