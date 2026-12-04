// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cambios de estado', () => {
  test('Botones deshabilitados mientras la petición está en curso (doble clic)', async ({ page }) => {
    // 1. Precondicion: GET detalle P2; PATCH simulado retenido (en vuelo) hasta que el test lo libere -> 200 P3.
    let liberar!: () => void;
    const puerta = new Promise<void>((resolve) => (liberar = resolve));
    const mock = await mockOrders(page, {
      patch: async (_id, body) => {
        await puerta;
        return { status: 200, body: { ...P.P2, ...body } };
      },
    });

    await page.goto(`/pedidos/${P.P2.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();

    // Hacer doble clic en 'Marcar en preparación'.
    const preparar = page.getByRole('button', { name: 'Marcar en preparación' });
    const cancelar = page.getByRole('button', { name: 'Cancelar pedido' });
    await preparar.dblclick();

    // Los botones de accion quedan deshabilitados durante la peticion
    await expect(preparar).toBeDisabled();
    await expect(cancelar).toBeDisabled();
    await expect.poll(() => mock.patches().length).toBe(1);

    liberar();

    // Se envia un solo PATCH y el estado final es 'Preparando'
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar enviado' })).toBeEnabled();
    expect(mock.patches()).toHaveLength(1);
    expect(mock.patches()[0].body).toEqual({ status: 'preparing' });
    await expect(page.getByRole('alert')).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
