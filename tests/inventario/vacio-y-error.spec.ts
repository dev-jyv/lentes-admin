// spec: specs/recetas-inventario.md
// seed: tests/seed.spec.ts

import { test, expect } from '../support/ops';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, OPTIONS' };

test.describe('Inventario', () => {
  test('Vacío y error al cargar', async ({ page }) => {
    // Solo se simula el GET de stock bajo (también lo pide el menú, sin umbral).
    const replies: { status: number; body?: object; problem?: boolean }[] = [];
    let current: { status: number; body?: object; problem?: boolean } = { status: 200, body: { items: [] } };
    await page.route(/\/v1\/admin\/inventory\/low-stock(\?.*)?$/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const r = replies.shift() ?? current;
      return route.fulfill({
        status: r.status,
        headers: CORS,
        contentType: r.problem ? 'application/problem+json' : 'application/json',
        body: r.body ? JSON.stringify(r.body) : '',
      });
    });

    // Vacío.
    await page.goto('/inventario');
    await expect(page.getByRole('heading', { level: 1, name: 'Inventario' })).toBeVisible();
    await expect(page.getByText('Nada por reponer con ese umbral.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    const threshold = page.getByRole('spinbutton', { name: 'Umbral' });

    // 500 con detail al cambiar el umbral.
    current = { status: 500, problem: true, body: { type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'Falla simulada de inventario (E2E).' } };
    await threshold.fill('3');
    await threshold.blur();
    await expect(page.getByRole('alert')).toHaveText('Falla simulada de inventario (E2E).');

    // 500 sin cuerpo: mensaje de la pantalla.
    current = { status: 500 };
    await threshold.fill('4');
    await threshold.blur();
    await expect(page.getByRole('alert')).toHaveText('No se pudo cargar el inventario.');

    // Se recupera al volver a cargar bien.
    current = { status: 200, body: { items: [] } };
    await threshold.fill('5');
    await threshold.blur();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('Nada por reponer con ese umbral.')).toBeVisible();
  });
});
