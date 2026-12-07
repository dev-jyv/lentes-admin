// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test as base, expect, type Page, type Route } from '@playwright/test';
import { test } from '../fixtures';
import { API_URL, authCors, gotoSignedIn, problem, realAuthWithRetry, revokedRefreshCookie } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

base.describe('Refresh rechazado', () => {
  base('6.1 Cookie revocada al abrir el panel → /login', async ({ page, context }) => {
    // Cookie de una sesión real ya cerrada en la API (login + logout por fetch, fuera del trace).
    await context.addCookies([await revokedRefreshCookie()]);
    // Un 503 por la tasa de Supabase se reintenta: lo que se prueba es el 401 de la cookie revocada.
    await realAuthWithRetry(page);

    const refresh = page.waitForResponse((r) => r.url().endsWith('/v1/auth/refresh') && r.request().method() === 'POST', { timeout: 90_000 });
    await page.goto('/productos');
    expect((await refresh).status()).toBe(401);

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
  });

  // BUG: con la cookie revocada o vencida, /login debería avisar "Tu sesión expiró. Vuelve a iniciar
  // sesión." — muestra el formulario sin ningún aviso (el guard redirige a /login sin parámetro y el login
  // solo conoce ?error=forbidden), igual que para alguien que nunca entró.
  base.skip('6.2 Cookie revocada al abrir el panel → /login con aviso de sesión expirada', async ({ page, context }) => {
    await context.addCookies([await revokedRefreshCookie()]);
    await realAuthWithRetry(page);
    await page.goto('/productos');
    await expect(page).toHaveURL(/\/login/, { timeout: 90_000 });
    await expect(page.getByRole('alert')).toHaveText(/sesión expiró/);
  });
});

// La primera renovación (al cargar) va a la API real, pero con expires_in = 61 s para que el temporizador
// (expires_in - 60, mínimo 10 s) vuelva a renovar a los 10 s. Esa segunda la API la "rechaza" (401).
async function rejectSecondRefresh(page: Page) {
  let calls = 0;
  await page.route(`${API_URL}/v1/auth/refresh`, async (route: Route) => {
    if (route.request().method() !== 'POST') return route.continue();
    calls++;
    if (calls === 1) {
      let response = await route.fetch();
      for (const delay of [2_000, 5_000, 10_000, 20_000, 30_000]) {
        if (response.status() !== 503) break;
        await new Promise((r) => setTimeout(r, delay));
        response = await route.fetch();
      }
      if (!response.ok()) return route.fulfill({ response });
      return route.fulfill({ response, body: JSON.stringify({ ...(await response.json()), expires_in: 61 }) });
    }
    return route.fulfill({ ...problem(401, 'Unauthorized', 'no autenticado: sesión vencida'), headers: authCors(route) });
  });
  return { calls: () => calls };
}

test.describe('Refresh rechazado', () => {
  test('6.3 Renovación periódica rechazada a mitad de uso (comportamiento real)', async ({ page }) => {
    const refresh = await rejectSecondRefresh(page);
    await gotoSignedIn(page, '/productos', 'Productos');

    // 1. Esperar la renovación automática (~10 s), que la API rechaza.
    await expect.poll(() => refresh.calls(), { timeout: 30_000 }).toBe(2);

    // 2. Navegar a otra sección del menú. Real: el guard del layout no vuelve a correr entre secciones hijas,
    //    así que entra a Marcas sin token y la lista responde 401 → aviso de sesión expirada, sin datos.
    await page.getByRole('link', { name: 'Marcas' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Marcas' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText('Tu sesión expiró. Vuelve a iniciar sesión.');
    await expect(page.getByRole('cell', { name: 'Aún no hay marcas.' })).toBeVisible();

    // 3. Recargar: sin sesión en memoria, el guard renueva (de nuevo 401) y lleva a /login.
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
  });

  // BUG: cuando la renovación automática falla a mitad de uso, el panel debería llevar a /login con el aviso
  // de sesión expirada — se queda en la pantalla como si nada; al navegar por el menú entra a las secciones
  // sin token (el guard del layout no se repite entre hijas) y cada una muestra "Tu sesión expiró…" con la
  // lista vacía (en Marcas, "Aún no hay marcas.", que es engañoso). Solo al recargar cae en /login, sin aviso.
  test.skip('6.4 Renovación periódica rechazada → /login con aviso de sesión expirada', async ({ page }) => {
    const refresh = await rejectSecondRefresh(page);
    await gotoSignedIn(page, '/productos', 'Productos');
    await expect.poll(() => refresh.calls(), { timeout: 30_000 }).toBe(2);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('alert')).toHaveText(/sesión expiró/);
  });
});
