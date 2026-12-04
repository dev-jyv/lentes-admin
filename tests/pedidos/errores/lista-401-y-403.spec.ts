// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, problem } from '../../pedidos-mock';

test.describe('Errores', () => {
  const casos = [
    { status: 403, title: 'Forbidden', mensaje: 'No tienes permisos de administrador.' },
    { status: 401, title: 'Unauthorized', mensaje: 'Tu sesión expiró. Vuelve a iniciar sesión.' },
  ];

  for (const { status, title, mensaje } of casos) {
    test(`Lista: 401 y 403 (${status})`, async ({ page }) => {
      // La lista sin filtro responde el error; la del menu (?status=paid) responde vacia.
      const mock = await mockOrders(page, {
        list: (params) =>
          params.has('status') ? { status: 200, body: { items: [], next_cursor: null } } : problem(status, title, 'detalle del servidor'),
      });

      // 1. Precondicion: GET lista -> error problem+json. Ir a /pedidos.
      await page.goto('/pedidos');

      // El mensaje sale del codigo HTTP, no del detail del problem+json. El interceptor no hace refresh ni redirige.
      await expect(page.getByRole('alert').filter({ hasText: mensaje })).toBeVisible();
      await expect(page).toHaveURL(/\/pedidos$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
      // Sin pedidos (la tabla puede mostrar solo la fila de lista vacía).
      await expect(page.getByRole('link', { name: /^Ver LC-/ })).toHaveCount(0);
      expect(mock.lists().some((c) => !c.url.searchParams.has('status'))).toBe(true);

      expect(mock.unexpected).toEqual([]);
    });
  }
});
