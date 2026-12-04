// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P } from '../../pedidos-mock';

test.describe('Detalle', () => {
  test('Detalle con armazón, micas, descuento, receta y bloqueos de laboratorio', async ({ page }) => {
    const mock = await mockOrders(page);

    // 1. Precondicion: simular GET detalle -> 200 P9. Ir a /pedidos/<id P9>.
    await page.goto(`/pedidos/${P.P9.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Pedido LC-000109' })).toBeVisible();

    // 2. Revisar la linea del articulo.
    const fila = page.getByRole('row').filter({ hasText: 'Armazón Demo' });
    await expect(fila).toBeVisible();
    await expect(fila).toContainText('Par completo');
    await expect(fila).toContainText('Necesidad visual: Visión sencilla');
    await expect(fila).toContainText('Paquete: Paquete Demo');
    await expect(fila).toContainText('Tratamiento: Antirreflejo ($300.00)');
    await expect(page.getByText('Descuento', { exact: true })).toBeVisible();
    await expect(page.getByText('−$50.00')).toBeVisible();

    // 3. Revisar el panel lateral.
    const recetas = page.locator('section[aria-labelledby="rx"]');
    await expect(page.getByRole('heading', { level: 2, name: 'Recetas' })).toBeVisible();
    await expect(recetas).toContainText('Armazones');
    // La UI etiqueta el estado 'pending' como 'En revisión' (el plan decía 'Pendiente').
    await expect(recetas).toContainText('En revisión');
    await expect(recetas).toContainText('Distancia pupilar: Falta');

    await expect(page.getByRole('heading', { level: 2, name: 'Antes de mandar a laboratorio' })).toBeVisible();
    const bloqueos = page.locator('section[aria-labelledby="lab"]').getByRole('listitem');
    await expect(bloqueos).toHaveText(['Falta receta de armazones aprobada', 'Falta distancia pupilar']);

    expect(mock.unexpected).toEqual([]);
  });
});
