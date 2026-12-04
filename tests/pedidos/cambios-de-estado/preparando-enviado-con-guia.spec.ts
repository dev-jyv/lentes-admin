// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Cambios de estado', () => {
  test('Preparando -> Enviado con guía', async ({ page }) => {
    // 1. Precondicion: GET detalle P3 (preparing); PATCH -> 200 P4 (shipped, DHL, E2E-GUIA-001). Ir al detalle y pulsar 'Marcar enviado'.
    const mock = await mockOrders(page);
    await page.goto(`/pedidos/${P.P3.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P3)}` });
    await expect(titulo).toBeVisible();
    // El badge de estado está junto al H1, no dentro.
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    const paqueteria = acciones.getByLabel('Paquetería');
    const guiaInput = acciones.getByLabel('Número de guía');
    await expect(paqueteria).toBeVisible();
    await expect(guiaInput).toBeVisible();

    // Sugerencias de paqueteria
    const sugerencias = ['Estafeta', 'DHL', 'FedEx', 'Paquetexpress', 'Redpack', 'Correos de México'];
    const opciones = page.locator('#carriers option');
    await expect(opciones).toHaveCount(sugerencias.length);
    for (const [i, nombre] of sugerencias.entries()) {
      await expect(opciones.nth(i)).toHaveAttribute('value', nombre);
    }

    await expect(acciones.getByRole('button', { name: 'Marcar enviado' })).toBeVisible();
    await expect(acciones.getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible();
    // Ya no se ven las otras acciones
    await expect(acciones.getByRole('button')).toHaveCount(2);
    await expect(acciones.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);

    // 2. Escribir '  DHL ' en Paqueteria y ' E2E-GUIA-001  ' en Numero de guia y pulsar 'Marcar enviado'.
    await paqueteria.fill('  DHL ');
    await guiaInput.fill(' E2E-GUIA-001  ');
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    // PATCH con valores recortados
    await expect.poll(() => mock.patches().length).toBe(1);
    const patch = mock.patches()[0];
    expect(patch.url.pathname).toMatch(new RegExp(`/v1/admin/orders/${P.P3.id}$`));
    expect(patch.body).toEqual({ status: 'shipped', tracking_carrier: 'DHL', tracking_number: 'E2E-GUIA-001' });

    // Badge 'Enviado', seccion 'Guía', formulario cerrado, solo 'Marcar entregado'
    await expect(titulo.locator('..').getByText('Enviado', { exact: true })).toBeVisible();
    const guia = page.getByRole('region', { name: 'Guía' });
    await expect(guia).toBeVisible();
    await expect(guia.getByText('DHL · E2E-GUIA-001')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(acciones.getByRole('button')).toHaveCount(1);
    await expect(acciones.getByRole('button', { name: 'Marcar entregado' })).toBeVisible();

    expect(mock.unexpected).toEqual([]);
  });
});
