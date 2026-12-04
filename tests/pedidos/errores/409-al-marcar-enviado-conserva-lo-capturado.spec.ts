// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, problem, P, folio } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('409 al marcar enviado conserva lo capturado', async ({ page }) => {
    // 1. Precondicion: GET detalle P3; PATCH -> 409 {detail:'Transición no válida.'}. Abrir 'Marcar enviado', capturar DHL / E2E-GUIA-001 y enviar.
    const mock = await mockOrders(page, {
      patch: () => problem(409, 'Conflict', 'Transición no válida.'),
    });
    await page.goto(`/pedidos/${P.P3.id}`);
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P3)}` });
    await expect(titulo).toBeVisible();

    const acciones = page.getByRole('region', { name: 'Cambiar estado' });
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    const paqueteria = acciones.getByLabel('Paquetería');
    const guiaInput = acciones.getByLabel('Número de guía');
    await paqueteria.fill('DHL');
    await guiaInput.fill('E2E-GUIA-001');
    await acciones.getByRole('button', { name: 'Marcar enviado' }).click();

    // Se muestra el error y el formulario sigue abierto con los valores capturados
    await expect.poll(() => mock.patches().length).toBe(1);
    await expect(acciones.getByRole('alert')).toHaveText('Transición no válida.');
    await expect(paqueteria).toBeVisible();
    await expect(guiaInput).toBeVisible();
    await expect(paqueteria).toHaveValue('DHL');
    await expect(guiaInput).toHaveValue('E2E-GUIA-001');
    await expect(acciones.getByRole('button', { name: 'Marcar enviado' })).toBeEnabled();
    // El estado visible no cambia
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toBeVisible();

    expect(mock.unexpected).toEqual([]);
  });
});
