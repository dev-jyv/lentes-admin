// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, problem, P, folio, type MockReply } from '../../pedidos-mock';

const casos: { nombre: string; respuesta: MockReply; mensaje: string }[] = [
  { nombre: '400', respuesta: problem(400, 'Bad Request', 'Solicitud inválida'), mensaje: 'Solicitud inválida' },
  { nombre: '404', respuesta: problem(404, 'Not Found', 'Pedido no encontrado'), mensaje: 'Pedido no encontrado' },
  { nombre: '500 sin cuerpo útil', respuesta: { status: 500 }, mensaje: 'No se pudo cambiar el estado.' },
  { nombre: 'sin red', respuesta: 'abort', mensaje: 'No se pudo conectar con la API.' },
];

test.describe('Errores', () => {
  for (const caso of casos) {
    test(`PATCH con 400, 404, 500 y sin red: ${caso.nombre}`, async ({ page }) => {
      const mock = await mockOrders(page, { patch: () => caso.respuesta });

      // 1. Precondición: GET detalle P2. PATCH simulado con error; pulsar 'Marcar en preparación'.
      await page.goto(`/pedidos/${P.P2.id}`);
      const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
      await expect(titulo).toBeVisible();
      await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();

      const panel = page.getByRole('region', { name: 'Cambiar estado' });
      await panel.getByRole('button', { name: 'Marcar en preparación' }).click();

      // 2. Se muestra el mensaje esperado para el caso
      await expect.poll(() => mock.patches().length).toBe(1);
      expect(mock.patches()[0].body).toEqual({ status: 'preparing' });
      await expect(page.getByText(caso.mensaje, { exact: true })).toBeVisible();

      // El estado visible no cambia y los botones quedan habilitados
      await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();
      await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toHaveCount(0);
      await expect(panel.getByRole('button', { name: 'Marcar en preparación' })).toBeEnabled();
      await expect(panel.getByRole('button', { name: 'Cancelar pedido' })).toBeEnabled();

      expect(mock.unexpected).toEqual([]);
    });
  }
});
