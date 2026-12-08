// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect } from '../fixtures';
import { API_URL, gotoSignedIn, refreshCookie, refreshStatus } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

test.describe('Cerrar sesión', () => {
  test('4.1 Cerrar sesión invalida la cookie y Atrás no muestra datos', async ({ page, context }) => {
    await gotoSignedIn(page, '/productos', 'Productos');
    await page.getByRole('link', { name: 'Marcas' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Marcas' })).toBeVisible();
    const cookie = await refreshCookie(context);
    expect(cookie).toBeDefined();

    // 1. Cerrar sesión.
    const logout = page.waitForResponse((r) => r.url() === `${API_URL}/v1/auth/logout`);
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    expect((await logout).status()).toBe(204);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();

    // La API borró la cookie del navegador y revocó el refresh token: usarlo después da 401.
    expect(await refreshCookie(context)).toBeUndefined();
    expect(await refreshStatus(cookie!.value)).toBe(401);

    // 2. Atrás (dos veces): vuelve a /login, sin menú ni datos.
    let adminCalls = 0;
    page.on('request', (r) => {
      if (r.url().startsWith(`${API_URL}/v1/admin`)) adminCalls++;
    });
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
    expect(adminCalls).toBe(0);

    // 3. Recargar en /login y abrir una ruta protegida: sigue sin sesión.
    await page.goto('/productos');
    await expect(page).toHaveURL(/\/login$/);
  });
});
