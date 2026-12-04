// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio, problem } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('409 por bloqueos de laboratorio (receta/PD)', async ({ page }) => {
    const detail = 'Falta receta de armazones aprobada y distancia pupilar.';
    const mock = await mockOrders(page, {
      patch: () => problem(409, 'Conflict', detail),
    });

    // 1. Precondicion: GET detalle P9 (lab_blockers con 2 motivos); PATCH -> 409. Pulsar 'Marcar en preparación'.
    await page.goto(`/pedidos/${P.P9.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P9)}` });
    await expect(titulo).toBeVisible();
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();

    const bloqueos = page.locator('section[aria-labelledby="lab"]').getByRole('listitem');
    await expect(bloqueos).toHaveText(['Falta receta de armazones aprobada', 'Falta distancia pupilar']);

    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    // La UI no bloquea el botón en cliente (hallazgo 4)
    await panel.getByRole('button', { name: 'Marcar en preparación' }).click();

    // PATCH {"status":"preparing"} enviado
    await expect.poll(() => mock.patches().length).toBe(1);
    expect(mock.patches()[0].url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P9.id}$`));
    expect(mock.patches()[0].body).toEqual({ status: 'preparing' });

    // Se muestra el detail del 409, la lista de bloqueos sigue visible y el estado sigue 'Pagado'
    await expect(panel.getByRole('alert')).toHaveText(detail);
    await expect(page.getByRole('heading', { level: 2, name: 'Antes de mandar a laboratorio' })).toBeVisible();
    await expect(bloqueos).toHaveText(['Falta receta de armazones aprobada', 'Falta distancia pupilar']);
    await expect(titulo.locator('..').getByText('Pagado', { exact: true })).toBeVisible();
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toHaveCount(0);

    expect(mock.unexpected).toEqual([]);
  });
});
