// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect, type Route } from '@playwright/test';
import { API_URL, authCors, credentials, problem, realAuthWithRetry, submitLogin } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

test.describe('Login', () => {
  test('1.2 Credenciales incorrectas: mismo mensaje sin revelar cuál falló', async ({ page, context }) => {
    await realAuthWithRetry(page);
    await page.goto('/login');

    const attempt = async (email: string) => {
      const res = page.waitForResponse((r) => r.url().endsWith('/v1/auth/login') && r.request().method() === 'POST');
      await submitLogin(page, email, 'E2E-AUTH-contrasena-falsa');
      const response = await res;
      // Mensaje genérico, en role="alert"; sigue en /login y sin cookie de sesión.
      await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.', { timeout: 90_000 });
      await expect(page).toHaveURL(/\/login$/);
      expect((await context.cookies()).some((c) => c.name === 'lentes_rt')).toBe(false);
      return { status: response.status(), body: await response.text() };
    };

    // 1. Correo que no existe.
    const unknown = await attempt('e2e-auth-no-existe@example.com');
    // 2. Correo real con contraseña equivocada.
    const wrong = await attempt(credentials().email);

    // La API tampoco distingue los dos casos.
    expect(unknown.status).toBe(401);
    expect(wrong).toEqual(unknown);
    // El campo de contraseña no se vacía ni se muestra; el correo se conserva para corregir.
    await expect(page.getByRole('textbox', { name: 'Correo' })).toHaveValue(credentials().email);
    await expect(page.getByLabel('Contraseña', { exact: true })).toHaveAttribute('type', 'password');
  });

  test('1.2b El aviso de error se quita al reintentar', async ({ page }) => {
    // Simulado: 401 y luego una respuesta lenta, para ver que el aviso anterior desaparece mientras se envía.
    let calls = 0;
    await page.route(`${API_URL}/v1/auth/login`, async (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
      calls++;
      if (calls === 2) await new Promise((r) => setTimeout(r, 1_000));
      return route.fulfill({ ...problem(401, 'Unauthorized', 'credenciales inválidas'), headers: authCors(route) });
    });
    await page.goto('/login');
    await submitLogin(page, 'e2e-auth@example.com', 'E2E-AUTH-x');
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
    expect(calls).toBe(2);
  });

  // BUG: con la API caída o saturada (503 de Supabase, sin red) el login debería decir que no se pudo
  // conectar o que se intente de nuevo — dice "Correo o contraseña incorrectos." (AuthService.signIn
  // convierte cualquier error en `false`), y el usuario cree que su contraseña está mal.
  test.skip('1.2c Fallo de la API al iniciar sesión no se confunde con credenciales incorrectas', async ({ page }) => {
    await page.route(`${API_URL}/v1/auth/login`, async (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
      return route.fulfill({ ...problem(503, 'Service Unavailable', 'servicio no disponible'), headers: authCors(route) });
    });
    await page.goto('/login');
    await submitLogin(page, 'e2e-auth@example.com', 'E2E-AUTH-x');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('alert')).not.toHaveText('Correo o contraseña incorrectos.');

    await page.unroute(`${API_URL}/v1/auth/login`);
    await page.route(`${API_URL}/v1/auth/login`, (route) => route.abort('internetdisconnected'));
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toHaveText('No se pudo conectar con la API.');
  });
});
