// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Guía de envío', () => {
  test('Paquetería libre (valor fuera de la lista)', async ({ page }) => {
    // 1. Precondicion: GET detalle P3; PATCH -> 200 P4 con tracking_carrier 'Mensajeria Demo'.
    //    Escribir 'Mensajeria Demo' (no esta en las sugerencias) y guia 'E2E-GUIA-002'; enviar.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P3.id}`);
    await expect(page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P3)}` })).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    // El valor no esta entre las sugerencias del datalist
    const sugerencias = await page.locator('#carriers option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(sugerencias).not.toContain('Mensajeria Demo');

    await acciones.getByLabel('Paquetería').fill('Mensajeria Demo');
    await acciones.getByLabel('Número de guía').fill('E2E-GUIA-002');
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    // Body con tracking_carrier y tracking_number
    await expect.poll(() => mock.patches().length).toBe(1);
    const patch = mock.patches()[0];
    expect(patch.url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P3.id}$`));
    expect(patch.body).toEqual({
      status: 'shipped',
      tracking_carrier: 'Mensajeria Demo',
      tracking_number: 'E2E-GUIA-002',
    });

    // La guia se muestra como 'Mensajeria Demo · E2E-GUIA-002'
    const guia = page.getByRole('region', { name: 'Guía' });
    await expect(guia.getByText('Mensajeria Demo · E2E-GUIA-002')).toBeVisible();

    expect(mock.unexpected).toEqual([]);
  });
});
