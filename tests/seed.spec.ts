import { test, expect } from '@playwright/test';

// Punto de partida de los agentes de Playwright (planner, generator, healer).
// Hace login por la UI con APP_USER/APP_PASSWORD de .env y deja el panel en "Resumen".
test.describe('Test group', () => {
  test('seed', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Correo', { exact: true }).fill(process.env.APP_USER!);
    await page.getByLabel('Contraseña', { exact: true }).fill(process.env.APP_PASSWORD!);
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
  });
});
