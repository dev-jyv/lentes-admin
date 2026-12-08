// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect, type Page } from '../fixtures';
import { gotoSignedIn, refreshCookie } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 300_000 });

// Dos pestañas = dos páginas del mismo contexto (comparten la cookie lentes_rt, que rota en cada refresh).
async function expectSignedIn(page: Page, path: RegExp) {
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible({ timeout: 90_000 });
}

const refreshed = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith('/v1/auth/refresh') && r.request().method() === 'POST');

test.describe('Dos pestañas', () => {
  test('8.1 Con la rotación del refresh, ambas pestañas siguen con sesión al recargar', async ({ page, context }) => {
    // 1. Pestaña A en Productos; pestaña B en Marcas (la B rota la cookie que usó la A).
    await gotoSignedIn(page, '/productos', 'Productos');
    const tabB = await context.newPage();
    await gotoSignedIn(tabB, '/marcas', 'Marcas');
    await expectSignedIn(tabB, /\/marcas$/);

    // 2. Recargar la A (cookie ya rotada por la B) y luego la B.
    const a1 = refreshed(page);
    await page.reload();
    expect((await a1).status()).toBe(200);
    await expectSignedIn(page, /\/productos$/);
    const b1 = refreshed(tabB);
    await tabB.reload();
    expect((await b1).status()).toBe(200);
    await expectSignedIn(tabB, /\/marcas$/);

    // 3. Recargar las dos a la vez: ambos refresh salen con la misma cookie.
    const [a2, b2] = [refreshed(page), refreshed(tabB)];
    await Promise.all([page.reload(), tabB.reload()]);
    expect([(await a2).status(), (await b2).status()]).toEqual([200, 200]);
    await expectSignedIn(page, /\/productos$/);
    await expectSignedIn(tabB, /\/marcas$/);

    // 4. La familia de tokens sigue viva tras el uso concurrente: otra recarga y datos reales en ambas.
    await page.reload();
    await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible({ timeout: 90_000 });
    await tabB.goto('/productos');
    await expect(tabB.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible({ timeout: 90_000 });
    expect(await refreshCookie(context)).toBeDefined();

    // 5. Cerrar sesión en la B. Comportamiento real: la A conserva su access token en memoria (la API
    //    solo revoca el refresh token; el JWT vale hasta que vence) y sigue navegando con datos; al
    //    recargar ya no puede renovar y va a /login.
    await tabB.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(tabB).toHaveURL(/\/login$/);
    await page.getByRole('link', { name: 'Marcas' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Marcas' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
    await tabB.close();
  });
});
