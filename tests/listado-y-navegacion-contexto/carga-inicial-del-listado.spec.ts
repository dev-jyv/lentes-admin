// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts
import { test, expect, gotoProductos } from '../fixtures';

test.describe('Listado y navegación (contexto)', () => {
  test('Carga inicial del listado', async ({ page }) => {
    // 1. Ir a `/productos`.
    await gotoProductos(page);

    // 2. Verificar H1, enlace "Nuevo producto", filtro y columnas.
    await expect(page.getByRole('heading', { level: 1, name: 'Productos' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Nuevo producto' })).toHaveAttribute('href', '/productos/nuevo');

    const filtro = page.getByRole('combobox', { name: 'Filtrar por categoría' });
    await expect(filtro).toBeVisible();
    await expect(filtro.getByRole('option', { name: 'Todas' })).toBeAttached();

    const tabla = page.getByRole('table');
    for (const columna of ['Producto', 'Categoría', 'Creado por', 'Modificado por', 'Estado']) {
      await expect(tabla.getByRole('columnheader', { name: columna, exact: true })).toBeVisible();
    }
    // La columna de acciones tiene nombre solo para lectores de pantalla.
    await expect(tabla.getByRole('columnheader', { name: 'Acciones', exact: true })).toBeAttached();

    // Esperado: filas con datos o estado vacío.
    const filas = tabla.getByRole('rowgroup').last().getByRole('row');
    if ((await filas.count()) === 0) {
      await expect(page.getByText('Aún no hay productos.')).toBeVisible();
      return;
    }

    // Producto "Nombre · Marca" con "Variantes" e "Imágenes" debajo; interruptor de estado; "Editar" y "Eliminar".
    const primera = filas.first();
    const producto = primera.getByRole('cell').first();
    await expect(producto).toContainText(' · ');
    await expect(producto.getByRole('link', { name: 'Variantes' })).toBeVisible();
    await expect(producto.getByRole('link', { name: 'Imágenes' })).toBeVisible();
    const interruptor = primera.getByRole('switch', { name: /^Activo: / });
    await expect(interruptor).toBeVisible();
    await expect(interruptor).toHaveText(/^(Activo|Inactivo)$/);
    await expect(primera.getByRole('link', { name: 'Editar' })).toHaveAttribute('href', /^\/productos\/[^/]+\/editar$/);
    await expect(primera.getByRole('button', { name: /^Eliminar / })).toBeVisible();
  });
});
