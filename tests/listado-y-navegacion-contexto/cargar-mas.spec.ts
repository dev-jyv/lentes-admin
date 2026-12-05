// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

const producto = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  category: 'contact_lens',
  brand: { id: '11111111-1111-4111-8111-111111111111', name: 'Marca Mock', slug: 'marca-mock' },
  name: `Producto Mock ${n}`,
  slug: `producto-mock-${n}`,
  description: null,
  lens_type: null,
  replacement: null,
  pieces_per_box: 6,
  requires_prescription: false,
  from_price_cents: 10000,
  image_url: null,
  frame: null,
  color_count: 0,
  manufacturer: null,
  uv_blocking: null,
  visibility_tint: null,
  package_note: null,
  active: true,
  // Auditoría (AuditInfo, obligatoria en el contrato).
  created_at: '2026-01-01T12:00:00Z',
  created_by_email: 'e2e@example.com',
  updated_at: null,
  updated_by_email: null,
});

test.describe('Listado y navegación (contexto)', () => {
  test('Cargar más', async ({ page }) => {
    // Respuestas simuladas (solo lectura): 50 productos con cursor y 5 más sin cursor.
    const primera = Array.from({ length: 50 }, (_, i) => producto(i + 1));
    const segunda = Array.from({ length: 5 }, (_, i) => producto(i + 51));
    const cursores: Array<string | null> = [];

    await page.route('**/v1/admin/products?*', async (route) => {
      const cursor = new URL(route.request().url()).searchParams.get('cursor');
      cursores.push(cursor);
      const body = cursor
        ? { items: segunda, next_cursor: null }
        : { items: primera, next_cursor: 'cursor-2' };
      await route.fulfill({ json: body });
    });

    await gotoProductos(page);

    const filas = page.locator('table tbody tr');
    const cargarMas = page.getByRole('button', { name: 'Cargar más' });
    await expect(filas).toHaveCount(50);
    await expect(cargarMas).toBeVisible();

    // 1. Pulsar "Cargar más".
    await cargarMas.click();

    // Se anexan los siguientes productos sin duplicar; el botón desaparece.
    await expect(filas).toHaveCount(55);
    await expect(cargarMas).toHaveCount(0);
    await expect(page.getByText('Producto Mock 1 ', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Producto Mock 55')).toBeVisible();
    expect(cursores).toEqual([null, 'cursor-2']);

    const nombres = await filas.locator('td:first-child').allTextContents();
    expect(new Set(nombres).size).toBe(nombres.length);
  });
});
