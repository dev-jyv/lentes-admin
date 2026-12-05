// spec: specs/a11y.md
// Solo lectura: no ajusta existencias ni guarda banners.

import { test, expect } from '../fixtures';
import { mockOrders } from '../pedidos-mock';
import { auditScreen, MODES, mockPrescriptions, settle } from '../support/a11y';

test.use({ video: 'off', trace: 'off' });
// Cada prueba recorre varias pantallas en tres modos.
test.describe.configure({ timeout: 240_000 });

test.describe('Accesibilidad: análisis, tienda y navegación', () => {
  test('2.1 Inventario y panel de ajuste', async ({ page }) => {
    await auditScreen(page, 'Inventario', async () => {
      await page.goto('/inventario');
      await settle(page, 'Inventario');
    });
    await auditScreen(page, 'Inventario, ajuste abierto', async () => {
      await page.goto('/inventario?umbral=1000');
      await settle(page, 'Inventario');
      const adjust = page.getByRole('button', { name: 'Ajustar' }).first();
      // Sin variantes con existencia baja no hay nada que ajustar en esta base.
      test.skip(!(await adjust.isVisible()), 'Sin variantes en inventario para abrir el ajuste.');
      await adjust.click();
      await expect(page.getByRole('heading', { level: 2, name: /Ajustar existencia/ })).toBeVisible();
      await page.waitForLoadState('networkidle');
    });
  });

  test('2.2 Reportes', async ({ page }) => {
    await auditScreen(page, 'Reportes', async () => {
      await page.goto('/reportes');
      await settle(page, 'Reportes');
    });
  });

  test('2.3 Home y editor de banners', async ({ page }) => {
    await auditScreen(page, 'Home', async () => {
      await page.goto('/home');
      await settle(page, 'Home');
    });
    await auditScreen(page, 'Nuevo banner', async () => {
      await page.goto('/home/banners/nuevo');
      await settle(page, 'Nuevo banner');
    });
    await page.goto('/home');
    const edit = page.getByRole('link', { name: /^Editar / }).first();
    if (await edit.isVisible({ timeout: 10_000 }).catch(() => false)) {
      const href = (await edit.getAttribute('href'))!;
      await auditScreen(page, 'Editar banner', async () => {
        await page.goto(href);
        await settle(page, 'Editar banner');
      });
    }
  });

  test('2.4 Menú "Más" abierto en teléfono', async ({ page }) => {
    await mockOrders(page);
    await mockPrescriptions(page);
    await auditScreen(
      page,
      'Menú Más',
      async () => {
        await page.goto('/');
        await settle(page, 'Resumen');
        await page.getByRole('button', { name: 'Más' }).click();
        await expect(page.getByRole('navigation', { name: 'Más secciones' })).toBeVisible();
      },
      MODES.filter((m) => m.width < 1024),
    );
  });
});
