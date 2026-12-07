// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect } from '@playwright/test';

test.describe('Login', () => {
  test('1.4 Mostrar y ocultar la contraseña', async ({ page }) => {
    await page.goto('/login');
    const password = page.getByLabel('Contraseña', { exact: true });
    await password.fill('E2E-AUTH-secreta');

    // Oculta por defecto; botón con nombre accesible y aria-pressed.
    await expect(password).toHaveAttribute('type', 'password');
    const show = page.getByRole('button', { name: 'Mostrar contraseña' });
    await expect(show).toHaveAttribute('aria-pressed', 'false');

    // 1. Mostrar.
    await show.click();
    await expect(password).toHaveAttribute('type', 'text');
    const hide = page.getByRole('button', { name: 'Ocultar contraseña' });
    await expect(hide).toHaveAttribute('aria-pressed', 'true');
    await expect(password).toHaveValue('E2E-AUTH-secreta');

    // 2. Ocultar con teclado (Espacio sobre el botón): vuelve a password y conserva el valor.
    await hide.focus();
    await page.keyboard.press('Space');
    await expect(password).toHaveAttribute('type', 'password');
    await expect(page.getByRole('button', { name: 'Mostrar contraseña' })).toHaveAttribute('aria-pressed', 'false');
    await expect(password).toHaveValue('E2E-AUTH-secreta');

    // El botón es type="button": alternar no envía el formulario.
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
