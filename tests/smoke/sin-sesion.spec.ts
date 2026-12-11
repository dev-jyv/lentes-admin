// Humo sin sesión: lo que se sirve antes del login. Solo lectura; seguro contra producción.
import { test, expect } from '@playwright/test';

test.describe('Humo · sin sesión', () => {
  test('index.html trae el <title> de la marca antes de que arranque Angular', async ({ request }) => {
    const res = await request.get('/');
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html.match(/<title>([^<]*)<\/title>/)?.[1]).toBe('Blinka · Admin');
    expect(html).not.toMatch(/\bpupila\b/i);
  });

  test('Una ruta profunda sirve la SPA (sin 404 del Worker)', async ({ request }) => {
    const res = await request.get('/productos');
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain('<title>Blinka · Admin</title>');
  });

  test('/login carga con la marca Blinka y sin errores', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Las del ErrorHandler de Angular van a console.error. Sin sesión, el 401 del refresh es esperado (recurso fallido).
    page.on('console', (m) => {
      if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`);
    });

    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
    await expect(page).toHaveTitle('Iniciar sesión · Blinka Admin');
    await expect(page.getByText('blinka', { exact: true }).first()).toBeVisible();
    await expect(page.getByLabel('Correo', { exact: true })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/\bpupila\b/i);
    expect(errors).toEqual([]);
  });

  test('Sin sesión, una ruta protegida manda a /login', async ({ page }) => {
    await page.goto('/pedidos');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeVisible();
  });
});
