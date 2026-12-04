// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, type MockReply } from '../../pedidos-mock';

test.describe('Errores', () => {
  const casos: { nombre: string; reply: MockReply; mensaje: string }[] = [
    {
      nombre: '1. GET detalle -> 500 problem+json sin detail ni title',
      reply: { status: 500, problem: true, body: {} },
      mensaje: 'No se pudo cargar el pedido.',
    },
    {
      nombre: '2. GET detalle abortado (sin red)',
      reply: 'abort',
      mensaje: 'No se pudo conectar con la API.',
    },
  ];

  for (const caso of casos) {
    test(`Detalle: 500 y sin red (${caso.nombre})`, async ({ page }) => {
      const mock = await mockOrders(page, { detail: () => caso.reply });

      // Precondicion: GET detalle simulado con error. Ir a /pedidos/<id>.
      await page.goto(`/pedidos/${P.P2.id}`);

      // expect: alerta con el mensaje esperado
      await expect(page.getByRole('alert').filter({ hasText: caso.mensaje })).toBeVisible();

      // expect: sin acciones de cambio de estado
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 2, name: 'Cambiar estado' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Marcar en preparación' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);

      expect(mock.patches()).toEqual([]);
      expect(mock.unexpected).toEqual([]);
    });
  }
});
