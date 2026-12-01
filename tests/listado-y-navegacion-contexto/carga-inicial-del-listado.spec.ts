// spec: specs/plan.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Listado y navegación (contexto)', () => {
  test('Carga inicial del listado', async ({ page }) => {
    // 1. Ir a `/productos`.
    await gotoProductos(page);

    // 2. Verificar H1, botón "Nuevo producto", filtro y columnas.
    await expect(page.getByRole('heading', { level: 1, name: 'Productos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nuevo producto' })).toBeVisible();

    const filtro = page.getByRole('combobox', { name: 'Filtrar por categoría' });
    await expect(filtro).toBeVisible();
    await expect(filtro.getByRole('option', { name: 'Todas' })).toBeAttached();

    const tabla = page.getByRole('table');
    for (const columna of ['Producto', 'Categoría', 'Tipo', 'Reemplazo', 'Estado']) {
      await expect(tabla.getByRole('columnheader', { name: columna, exact: true })).toBeVisible();
    }

    // Esperado: filas con datos o estado vacío.
    const filas = tabla.getByRole('rowgroup').last().getByRole('row');
    if ((await filas.count()) === 0) {
      await expect(page.getByText('Aún no hay productos.')).toBeVisible();
      return;
    }

    const primera = filas.first();
    await expect(primera.getByRole('cell').first()).toContainText(' · ');
    await expect(primera.getByRole('cell', { name: /^(Activo|Inactivo)$/ })).toBeVisible();
    await expect(primera.getByRole('link', { name: 'Variantes' })).toBeVisible();
    await expect(primera.getByRole('link', { name: 'Imágenes' })).toBeVisible();
    await expect(primera.getByRole('button', { name: 'Editar' })).toBeVisible();
  });
});
