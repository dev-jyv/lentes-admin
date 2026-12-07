// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect, type Route } from '@playwright/test';
import { API_URL, authCors, problem } from '../support/sesion';

test.describe('Login', () => {
  test('1.5 Doble envío: un solo POST mientras el primero está en vuelo', async ({ page }) => {
    // Login simulado (no llega a la API): lento y con 401, para quedarse en /login y contar los POST.
    let posts = 0;
    await page.route(`${API_URL}/v1/auth/login`, async (route: Route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
      posts++;
      await new Promise((r) => setTimeout(r, 1_500));
      return route.fulfill({ ...problem(401, 'Unauthorized', 'credenciales inválidas'), headers: authCors(route) });
    });

    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Correo' }).fill('e2e-auth@example.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('E2E-AUTH-x');
    const submit = page.getByRole('button', { name: 'Entrar' });

    // 1. Doble clic y Enter mientras se envía.
    await submit.dblclick();
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveAttribute('aria-busy', 'true');
    await page.getByLabel('Contraseña', { exact: true }).press('Enter');

    // Termina con un solo aviso, el botón habilitado otra vez y un solo POST.
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
    await expect(submit).toBeEnabled();
    await expect(submit).toHaveAttribute('aria-busy', 'false');
    expect(posts).toBe(1);
  });
});
