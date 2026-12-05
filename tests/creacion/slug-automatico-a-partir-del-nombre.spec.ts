// spec: specs/productos-crud.md
// seed: tests/seed.spec.ts

import { test, expect, gotoNuevoProducto } from '../fixtures';

test.describe('Creación', () => {
  test('Slug automático a partir del nombre', async ({ page }) => {
    // 1. Abrir "Nuevo producto".
    await gotoNuevoProducto(page);
    const form = page.locator('form');

    const nombre = form.getByRole('textbox', { name: 'Nombre' });
    const slug = form.getByRole('textbox', { name: 'Slug (URL)' });

    // 2. Nombre "Acuvue Oasys 1-Day".
    await nombre.pressSequentially('Acuvue Oasys 1-Day');
    await expect(slug).toHaveValue('acuvue-oasys-1-day');

    // Acentos, ñ y símbolos
    await nombre.fill('Ñandú Óptica & Más!');
    await expect(slug).toHaveValue('nandu-optica-mas');

    // Espacios múltiples colapsados; sin guiones al inicio o al final
    await nombre.fill('  --Hola   Mundo--  ');
    await expect(slug).toHaveValue('hola-mundo');

    // Solo símbolos: slug vacío
    await nombre.fill('!!! ???');
    await expect(slug).toHaveValue('');

    // Solo lectura: cerrar sin guardar
    await form.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/productos$/);
  });
});
