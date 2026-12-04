// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

const casos = [
  { clave: 'P5', etiqueta: 'Entregado' },
  { clave: 'P6', etiqueta: 'Cancelado' },
  { clave: 'P7', etiqueta: 'Reembolsado' },
  { clave: 'P1', etiqueta: 'Pago pendiente' },
  { clave: 'P8', etiqueta: 'Expirado' },
] as const;

test.describe('Detalle', () => {
  for (const { clave, etiqueta } of casos) {
    test(`Estados sin acciones: entregado, cancelado, reembolsado, pago pendiente, expirado (${clave} ${etiqueta})`, async ({ page }) => {
      const pedido = P[clave];
      const mock = await mockOrders(page);

      // 1. Precondicion: simular GET detalle -> 200 con su estado. Visitar /pedidos/<id>.
      await page.goto(`/pedidos/${pedido.id}`);
      const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(pedido)}` });
      await expect(titulo).toBeVisible();

      // Badge con la etiqueta correcta
      await expect(titulo.locator('..').getByText(etiqueta, { exact: true })).toBeVisible();

      // NO existe la seccion 'Cambiar estado' ni botones de transicion
      await expect(page.getByRole('heading', { name: 'Cambiar estado' })).toHaveCount(0);
      for (const accion of ['Marcar enviado', 'Marcar en preparación', 'Marcar entregado', 'Cancelar pedido']) {
        await expect(page.getByRole('button', { name: accion })).toHaveCount(0);
      }

      expect(mock.patches()).toEqual([]);
      expect(mock.unexpected).toEqual([]);
    });
  }
});
