// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect, adjustPanel, gotoInventario, registerAdjustment, stockRow } from '../support/ops';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

test.describe('Inventario', () => {
  test('Errores de la API y doble envío', async ({ page, ops }) => {
    const product = await ops.product();
    const v = await ops.variant(product, { stock: 1 });
    type Mode = { status: number; body?: object } | 'abort' | 'hold';
    const modes: Mode[] = [
      { status: 409, body: { type: 'about:blank', title: 'Conflict', status: 409, detail: 'conflicto: quedaría por debajo de lo apartado (E2E)' } },
      { status: 500 },
      'abort',
      'hold',
    ];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let posts = 0;
    await page.route(`**/v1/admin/variants/${v.id}/stock-adjustments`, async (route) => {
      const method = route.request().method();
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (method !== 'POST') return route.continue();
      posts++;
      const mode = modes.shift() ?? 'hold';
      if (mode === 'abort') return route.abort('internetdisconnected');
      if (mode === 'hold') {
        // El POST real sale hasta que la prueba lo libere.
        await gate;
        return route.continue();
      }
      return route.fulfill({
        status: mode.status,
        headers: CORS,
        contentType: 'application/problem+json',
        body: mode.body ? JSON.stringify(mode.body) : '',
      });
    });

    await gotoInventario(page, 2);
    await stockRow(page, v.sku).getByRole('button', { name: 'Ajustar' }).click();
    const panel = adjustPanel(page, v.sku);
    const quantity = panel.getByRole('spinbutton', { name: 'Cantidad (+ suma, − resta)' });
    const register = panel.getByRole('button', { name: 'Registrar ajuste' });

    for (const message of [
      'conflicto: quedaría por debajo de lo apartado (E2E)',
      'No se pudo registrar el ajuste.',
      'No se pudo conectar con la API.',
    ]) {
      await registerAdjustment(panel, { quantity: '1' });
      await expect(panel.getByRole('alert')).toHaveText(message);
      await expect(panel.getByRole('status')).toHaveCount(0);
      await expect(quantity).toHaveValue('1');
      await expect(register).toBeEnabled();
    }
    expect(posts).toBe(3);

    // Doble clic con el POST real retenido: un solo envío.
    await register.dblclick();
    await expect(register).toBeDisabled();
    await expect(register).toHaveAttribute('aria-busy', 'true');
    await expect.poll(() => posts).toBe(4);
    release();
    await expect(panel.getByRole('status')).toHaveText('Listo. Existencia: 2.', { timeout: 20_000 });
    await expect(register).toBeEnabled();
    expect(posts).toBe(4);

    const history = await ops.history(v.id);
    expect(history.filter((a) => a.reason !== 'initial')).toHaveLength(1);
    expect((await ops.getVariant(v.id))?.stock).toBe(2);
  });
});
