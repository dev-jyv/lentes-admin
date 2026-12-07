// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test as base, expect, type Route } from '@playwright/test';
import { test } from '../fixtures';
import { API_CORS, API_URL, gotoSignedIn, mockAuthSession, problem } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

// No hay otra cuenta: se simula la sesión que la API arma para una cuenta sin app_metadata.role = "admin".
// El admin toma `role` del cuerpo de la sesión (no decodifica el JWT); el JWT simulado lleva el mismo rol.

base.describe('Cuenta sin rol admin', () => {
  base('7.1 Sesión restaurada sin rol admin → /login?error=forbidden', async ({ page }) => {
    const refresh = await mockAuthSession(page, 'refresh', 'customer');
    let adminCalls = 0;
    page.on('request', (r) => {
      if (r.url().startsWith(`${API_URL}/v1/admin`)) adminCalls++;
    });

    await page.goto('/productos');
    await expect(page).toHaveURL(/\/login\?error=forbidden$/);
    await expect(page.getByRole('alert')).toHaveText('Esta cuenta no tiene permisos de administrador.');
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0);
    expect(refresh.count()).toBe(1);
    expect(adminCalls).toBe(0);
  });

  base('7.2 Login correcto de una cuenta sin rol admin → aviso de permisos', async ({ page }) => {
    await mockAuthSession(page, 'login', 'customer');
    await mockAuthSession(page, 'refresh', 'customer');

    await page.goto('/login');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Correo' }).fill('e2e-auth-cliente@example.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('E2E-AUTH-x');
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(/\/login\?error=forbidden$/);
    await expect(page.getByRole('alert')).toHaveText('Esta cuenta no tiene permisos de administrador.');
    await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toHaveCount(0);
  });

  base('7.3 Rol admin solo en user_metadata no da acceso', async ({ page }) => {
    // La API pone role = "" si app_metadata no dice admin, aunque user_metadata sí lo diga.
    await page.route(`${API_URL}/v1/auth/refresh`, (route: Route) =>
      route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': route.request().headers()['origin'] ?? '*', 'access-control-allow-credentials': 'true' },
        contentType: 'application/json',
        body: JSON.stringify({ access_token: 'x.y.z', expires_in: 3600, email: 'e2e-auth@example.com', role: '' }),
      }),
    );
    await page.goto('/');
    await expect(page).toHaveURL(/\/login\?error=forbidden$/);
  });
});

test.describe('Permisos en pantalla', () => {
  test('7.4 Un 403 de la API en una pantalla muestra el mensaje de permisos', async ({ page }) => {
    await page.route(`${API_URL}/v1/admin/products?**`, (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: API_CORS });
      return route.fulfill({ ...problem(403, 'Forbidden', 'se requiere rol de administrador'), headers: API_CORS });
    });
    await gotoSignedIn(page, '/productos', 'Productos');
    await expect(page.getByRole('alert')).toHaveText('No tienes permisos de administrador.');
    await expect(page.getByRole('link', { name: 'Editar', exact: true })).toHaveCount(0);
  });
});
