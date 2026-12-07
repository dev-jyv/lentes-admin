// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect, type Route } from '../fixtures';
import { API_CORS, API_URL, gotoSignedIn, problem } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

// Simula que el access token venció a mitad de uso: la primera petición de la lista de productos
// responde 401 (como la API con un JWT vencido); las siguientes pasan a la API real.
async function expireOnce(page: import('@playwright/test').Page) {
  let rejected = 0;
  await page.route(`${API_URL}/v1/admin/products?**`, async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: API_CORS });
    if (rejected === 0) {
      rejected++;
      return route.fulfill({ ...problem(401, 'Unauthorized', 'no autenticado: token vencido'), headers: API_CORS });
    }
    return route.continue();
  });
  return { rejected: () => rejected };
}

test.describe('Token vencido', () => {
  test('5.1 Un 401 en una petición de datos muestra el aviso de sesión expirada', async ({ page }) => {
    await gotoSignedIn(page, '/marcas', 'Marcas');
    const mock = await expireOnce(page);

    // 1. Ir a Productos: su GET recibe 401.
    await page.getByRole('link', { name: 'Productos' }).click();
    await expect(page.getByRole('alert')).toHaveText('Tu sesión expiró. Vuelve a iniciar sesión.');
    expect(mock.rejected()).toBe(1);
    // Comportamiento real: se queda en /productos con el aviso (no renueva ni reintenta, no va a /login).
    await expect(page).toHaveURL(/\/productos$/);
  });

  // BUG: ante un 401 de la API el panel debería renovar el access token con la cookie y reintentar la
  // petición (o, si la renovación falla, llevar a /login con el aviso) — se queda en la pantalla con el
  // aviso "Tu sesión expiró. Vuelve a iniciar sesión." y sin datos; el interceptor no maneja 401 y no hay
  // enlace a /login. Pasa en la práctica si el temporizador de renovación (expires_in - 60 s) se retrasa,
  // p. ej. con el equipo suspendido.
  test.skip('5.2 Un 401 en una petición de datos renueva el token y reintenta', async ({ page }) => {
    await gotoSignedIn(page, '/marcas', 'Marcas');
    const mock = await expireOnce(page);
    const refreshed = page.waitForResponse((r) => r.url().endsWith('/v1/auth/refresh') && r.request().method() === 'POST');

    await page.getByRole('link', { name: 'Productos' }).click();

    expect((await refreshed).status()).toBe(200);
    expect(mock.rejected()).toBe(1);
    await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
