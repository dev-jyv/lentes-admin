// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect } from '../fixtures';

const LISTADO = /\/v1\/admin\/products\?/;

test.describe('Listado y navegación (contexto)', () => {
  test('Error al cargar el listado', async ({ page }) => {
    // Precondición: la API responde 500 sin detail ni title (problemMessage usa detail ?? title ?? fallback,
    // así que con title la app mostraría el title en vez del mensaje de fallback)
    await page.route(LISTADO, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', status: 500 }),
      }),
    );

    // 1. Entrar a /productos.
    await page.goto('/productos');

    // Esperado: alerta con el mensaje de fallback
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudieron cargar los productos.' })).toBeVisible();
  });

  test('Error al cargar el listado con detail de la API', async ({ page }) => {
    await page.route(LISTADO, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          type: 'about:blank',
          title: 'Internal Server Error',
          status: 500,
          detail: 'Detalle de error simulado E2E',
        }),
      }),
    );

    // 1. Entrar a /productos.
    await page.goto('/productos');

    // Esperado: se muestra el detail de la API
    await expect(page.getByRole('alert').filter({ hasText: 'Detalle de error simulado E2E' })).toBeVisible();
  });

  test('Error al cargar el listado sin red', async ({ page }) => {
    await page.route(LISTADO, (route) => route.abort('internetdisconnected'));

    // 1. Entrar a /productos.
    await page.goto('/productos');

    // Esperado: mensaje de red
    await expect(page.getByRole('alert').filter({ hasText: 'No se pudo conectar con la API.' })).toBeVisible();
  });
});
