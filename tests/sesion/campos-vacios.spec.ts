// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect } from '@playwright/test';
import { API_URL } from '../support/sesion';

test.describe('Login', () => {
  test('1.3 Campos vacíos o correo inválido: no se envía y el foco va al primer campo con error', async ({ page }) => {
    let logins = 0;
    page.on('request', (r) => {
      if (r.url() === `${API_URL}/v1/auth/login` && r.method() === 'POST') logins++;
    });
    await page.goto('/login');
    const email = page.getByRole('textbox', { name: 'Correo' });
    const password = page.getByLabel('Contraseña', { exact: true });
    const submit = page.getByRole('button', { name: 'Entrar' });

    // Los dos campos son obligatorios (atributo `required`, validación nativa del navegador).
    await expect(email).toHaveAttribute('required', '');
    await expect(password).toHaveAttribute('required', '');

    // 1. Todo vacío → foco en Correo.
    await submit.click();
    await expect(email).toBeFocused();
    expect(await email.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);

    // 2. Solo correo → foco en Contraseña.
    await email.fill('admin@example.com');
    await submit.click();
    await expect(password).toBeFocused();
    expect(await password.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);

    // 3. Correo con formato inválido → foco de vuelta en Correo.
    await email.fill('no-es-un-correo');
    await password.fill('E2E-AUTH-x');
    await submit.click();
    await expect(email).toBeFocused();
    expect(await email.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true);

    // 4. Enter desde un campo vacío tampoco envía.
    await email.fill('');
    await password.press('Enter');
    await expect(email).toBeFocused();

    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page).toHaveURL(/\/login$/);
    expect(logins).toBe(0);
  });
});
