// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect, type Route } from '@playwright/test';
import { API_URL, authCors, credentials, fakeSession, problem, realAuthWithRetry, REAL_PASSWORD_PLACEHOLDER, submitLogin } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

test.describe('Login', () => {
  test('1.1 Login correcto', async ({ page, context }) => {
    const { email } = credentials();
    // Login real: la contraseña de .env se pone en la red, no en la página.
    await realAuthWithRetry(page);

    // 1. Abrir /login sin cookie.
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();

    // 2. Entrar con la cuenta admin.
    const login = page.waitForResponse((r) => r.url().endsWith('/v1/auth/login') && r.request().method() === 'POST');
    await submitLogin(page, email, REAL_PASSWORD_PLACEHOLDER);
    expect((await login).status()).toBe(200);

    // Llega al Resumen con el correo en la barra lateral y la cookie httpOnly de refresh guardada.
    await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible({ timeout: 90_000 });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('complementary').getByText(email)).toBeVisible();
    const cookie = (await context.cookies()).find((c) => c.name === 'lentes_rt');
    expect(cookie?.httpOnly).toBe(true);

    // El access token no queda en almacenamiento del navegador (solo en memoria).
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toMatch(/eyJ/);

    // Limpieza: cierra la sesión creada (revoca el refresh token en la API).
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  // BUG: tras un login correcto desde /login abierto directamente (marcador, enlace), el panel debería entrar
  // con la sesión recién creada — el guard llama por primera vez a whenReady(), que hace OTRO
  // POST /v1/auth/refresh (rota la cookie sin necesidad) y, si ese falla (p. ej. 503 por la tasa de Supabase),
  // descarta la sesión recién creada y regresa a /login sin ningún aviso, con las credenciales correctas.
  test.skip('1.1b Un fallo del refresh justo después del login no descarta la sesión recién creada', async ({ page }) => {
    let refreshes = 0;
    await page.route(`${API_URL}/v1/auth/login`, (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
      return route.fulfill({ status: 200, headers: authCors(route), contentType: 'application/json', body: JSON.stringify(fakeSession('admin')) });
    });
    await page.route(`${API_URL}/v1/auth/refresh`, (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
      refreshes++;
      return route.fulfill({ ...problem(503, 'Service Unavailable', 'servicio de autenticación no disponible'), headers: authCors(route) });
    });
    await page.goto('/login');
    await submitLogin(page, 'e2e-auth-admin@example.com', 'E2E-AUTH-x');
    await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
    expect(refreshes).toBe(0);
  });
});
