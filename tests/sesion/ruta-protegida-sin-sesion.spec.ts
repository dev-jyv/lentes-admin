// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect } from '@playwright/test';
import { API_URL, credentials, realAuthWithRetry, REAL_PASSWORD_PLACEHOLDER, submitLogin } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

test.describe('Rutas protegidas', () => {
  test('2.1 Sin sesión, una ruta protegida lleva a /login sin pedir datos', async ({ page }) => {
    const adminCalls: string[] = [];
    page.on('request', (r) => {
      if (r.url().startsWith(`${API_URL}/v1/admin`)) adminCalls.push(r.url());
    });
    for (const path of ['/productos', '/pedidos/00000000-0000-4000-8000-000000000001', '/marcas/nueva', '/', '/ruta-que-no-existe']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
    }
    // Sin sesión no se pinta el menú ni sale ninguna petición de datos.
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0);
    expect(adminCalls).toEqual([]);
  });

  test('2.2 Tras iniciar sesión desde una ruta protegida, va al Resumen (no vuelve a la ruta pedida)', async ({ page }) => {
    // Comportamiento real documentado: /login no guarda la ruta de origen (sin ?returnUrl) y el login
    // siempre navega a "/". Ver hallazgos en el plan.
    await realAuthWithRetry(page);
    await page.goto('/productos');
    await expect(page).toHaveURL(/\/login$/);

    await submitLogin(page, credentials().email, REAL_PASSWORD_PLACEHOLDER);

    await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible({ timeout: 90_000 });
    await expect(page).toHaveURL(/\/$/);

    // Limpieza: cierra la sesión creada.
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
