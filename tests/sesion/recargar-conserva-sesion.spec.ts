// spec: specs/sesion-permisos.md
// seed: tests/seed.spec.ts

import { test, expect } from '../fixtures';
import { gotoSignedIn, refreshCookie } from '../support/sesion';

// Login y refresh reales pueden esperar reintentos por la tasa de Supabase (503).
test.describe.configure({ timeout: 240_000 });

test.describe('Persistencia de la sesión', () => {
  test('3.1 Recargar la página conserva la sesión (refresh por cookie)', async ({ page, context }) => {
    await gotoSignedIn(page, '/productos', 'Productos');
    const before = await refreshCookie(context);
    expect(before).toBeDefined();

    // 1. Recargar: la página no tiene token (vive en memoria) y lo pide con la cookie.
    const refresh = page.waitForResponse((r) => r.url().endsWith('/v1/auth/refresh') && r.request().method() === 'POST');
    await page.reload();
    const res = await refresh;
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { role: string; expires_in: number };
    expect(body.role).toBe('admin');
    expect(body.expires_in).toBeGreaterThan(60);

    // Sigue en /productos con datos; la cookie de refresh rotó.
    await expect(page).toHaveURL(/\/productos$/);
    await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible({ timeout: 30_000 });
    const after = await refreshCookie(context);
    expect(after?.value).toBeTruthy();
    expect(after?.value).not.toBe(before?.value);

    // 2. Abrir otra ruta por URL directa (carga completa) también entra.
    await gotoSignedIn(page, '/marcas', 'Marcas');
  });
});
