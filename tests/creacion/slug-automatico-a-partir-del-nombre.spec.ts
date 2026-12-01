// spec: specs/plan.md
// seed: tests/seed.spec.ts

import { test, expect, gotoProductos } from '../fixtures';

test.describe('Creación', () => {
  test('Slug automático a partir del nombre', async ({ page }) => {
    await gotoProductos(page);

    // 1. Abrir "Nuevo producto".
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const form = page.getByRole('region', { name: 'Nuevo producto' });
    await expect(form).toBeVisible();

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
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await expect(form).toBeHidden();
  });
});
