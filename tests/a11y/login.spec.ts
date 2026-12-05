// spec: specs/a11y.md
// Sin sesión: no usa el fixture de tests/fixtures.ts. No envía credenciales reales.

import { test, expect } from '@playwright/test';
import { auditScreen } from '../support/a11y';

test.use({ video: 'off', trace: 'off' });
// Cada prueba recorre varias pantallas en tres modos.
test.describe.configure({ timeout: 240_000 });

test.describe('Accesibilidad: login', () => {
  test('0.1 Login vacío y con error', async ({ page }) => {
    await auditScreen(page, 'Login', async () => {
      await page.goto('/login');
      await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible({ timeout: 20_000 });
    });
    await auditScreen(page, 'Login con error', async () => {
      // Respuesta simulada: las credenciales falsas nunca llegan a la API.
      await page.route(/\/v1\/auth\/login$/, (route) =>
        route.fulfill({ status: 401, contentType: 'application/problem+json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'about:blank', title: 'Unauthorized', status: 401 }) }),
      );
      await page.goto('/login');
      await page.getByRole('textbox', { name: 'Correo' }).fill('e2e-a11y@example.com');
      await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
    });
  });
});
