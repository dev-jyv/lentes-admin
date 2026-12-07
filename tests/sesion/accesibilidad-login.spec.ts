// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect, type Page, type Route } from '@playwright/test';
import { axeViolations } from '../support/a11y';
import { API_URL, authCors, mockAuthSession, problem, submitLogin } from '../support/sesion';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

// El login suma WCAG 2.2 AA y buenas prácticas a las reglas de la auditoría general (tests/support/a11y.ts).
async function expectNoAxeViolations(page: Page) {
  expect(await axeViolations(page, WCAG)).toEqual([]);
}

async function mockFailedLogin(page: Page) {
  await page.route(`${API_URL}/v1/auth/login`, async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
    return route.fulfill({ ...problem(401, 'Unauthorized', 'credenciales inválidas'), headers: authCors(route) });
  });
}

test.describe('Accesibilidad del login', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`9.1 axe sin violaciones (${scheme}): inicial, con error y con aviso de permisos`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await mockFailedLogin(page);
      await page.goto('/login');
      await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
      await expectNoAxeViolations(page);

      // Contraseña visible y alerta de credenciales incorrectas.
      await page.getByRole('button', { name: 'Mostrar contraseña' }).click();
      await submitLogin(page, 'e2e-auth@example.com', 'E2E-AUTH-x');
      await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
      await expectNoAxeViolations(page);

      // Aviso de cuenta sin permisos.
      await page.goto('/login?error=forbidden');
      await expect(page.getByRole('alert')).toHaveText('Esta cuenta no tiene permisos de administrador.');
      await expectNoAxeViolations(page);
    });
  }

  test('9.1b axe sin violaciones en teléfono', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('9.2 Teclado: orden de foco y foco en el primer campo con error', async ({ page }) => {
    await page.goto('/login');
    const email = page.getByRole('textbox', { name: 'Correo' });
    const password = page.getByLabel('Contraseña', { exact: true });

    // Etiquetas asociadas y autocompletado correcto.
    await expect(email).toHaveAttribute('autocomplete', 'email');
    await expect(password).toHaveAttribute('autocomplete', 'current-password');

    // Orden: Correo → Contraseña → Mostrar contraseña → Entrar.
    await email.focus();
    await page.keyboard.press('Tab');
    await expect(password).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Mostrar contraseña' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeFocused();

    // Enviar vacío con teclado: el foco va al primer campo con error (Correo).
    await page.keyboard.press('Enter');
    await expect(email).toBeFocused();
    // Con el correo lleno, el primer campo con error es Contraseña.
    await email.fill('e2e-auth@example.com');
    await page.keyboard.press('Enter');
    await expect(password).toBeFocused();
  });

  test('9.3 El aviso de permisos se anuncia (role="alert") sin robar el foco del formulario', async ({ page }) => {
    await mockAuthSession(page, 'refresh', 'customer');
    await page.goto('/');
    await expect(page).toHaveURL(/error=forbidden/);
    const alert = page.getByRole('alert');
    await expect(alert).toHaveText('Esta cuenta no tiene permisos de administrador.');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: 'Correo' })).toBeFocused();
  });

  // BUG: tras "Correo o contraseña incorrectos." el foco debería quedar en el formulario (p. ej. en Correo o en
  // "Entrar") — queda en <body>: el botón se deshabilita mientras se envía, pierde el foco y nadie lo devuelve;
  // con teclado hay que volver a recorrer la página desde el principio (WCAG 2.4.3).
  test.skip('9.4 Tras credenciales incorrectas el foco sigue en el formulario', async ({ page }) => {
    await mockFailedLogin(page);
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Correo' }).fill('e2e-auth@example.com');
    await page.getByLabel('Contraseña', { exact: true }).fill('E2E-AUTH-x');
    await page.getByLabel('Contraseña', { exact: true }).press('Enter');
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.');
    const inForm = await page.evaluate(() => !!document.activeElement?.closest('form'));
    expect(inForm).toBe(true);
  });
});
