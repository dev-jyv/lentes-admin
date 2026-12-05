// spec: specs/a11y.md
// Pedidos y recetas son simulados (no existen en local y en producción son datos de clientes reales).

import { test, expect } from '../fixtures';
import { mockOrders, P, folio } from '../pedidos-mock';
import { auditScreen, mockPrescriptions, settle } from '../support/a11y';

// Sin video ni trace: la suite solo mide la página; el mensaje de axe ya dice qué nodo falla.
test.use({ video: 'off', trace: 'off' });
// Cada prueba recorre varias pantallas en tres modos.
test.describe.configure({ timeout: 240_000 });

test.describe('Accesibilidad: ventas', () => {
  test.beforeEach(async ({ page }) => {
    await mockOrders(page);
    await mockPrescriptions(page);
  });

  test('1.1 Resumen', async ({ page }) => {
    await auditScreen(page, 'Resumen', async () => {
      await page.goto('/');
      await settle(page, 'Resumen');
    });
  });

  test('1.2 Pedidos: lista', async ({ page }) => {
    await auditScreen(page, 'Pedidos', async () => {
      await page.goto('/pedidos');
      await settle(page, 'Pedidos');
      await expect(page.getByText(folio(P.P2)).filter({ visible: true }).first()).toBeVisible();
    });
  });

  for (const [name, order] of [
    ['pagado', P.P2],
    ['armazón con receta y bloqueos de laboratorio', P.P9],
    ['requiere reembolso', P.P10],
    ['enviado con guía', P.P4],
  ] as const) {
    test(`1.3 Pedido: detalle ${name}`, async ({ page }) => {
      await auditScreen(page, `Pedido ${name}`, async () => {
        await page.goto(`/pedidos/${order.id}`);
        await settle(page, `Pedido ${folio(order)}`);
      });
    });
  }

  test('1.4 Pedido: captura de guía y confirmación de cancelación', async ({ page }) => {
    await auditScreen(page, 'Pedido, guía', async () => {
      await page.goto(`/pedidos/${P.P3.id}`);
      await settle(page, `Pedido ${folio(P.P3)}`);
      await page.getByRole('button', { name: 'Marcar enviado' }).click();
      await expect(page.getByRole('combobox', { name: 'Paquetería' })).toBeFocused();
    });
    await auditScreen(page, 'Pedido, cancelar', async () => {
      await page.goto(`/pedidos/${P.P2.id}`);
      await settle(page, `Pedido ${folio(P.P2)}`);
      await page.getByRole('button', { name: 'Cancelar pedido' }).click();
      await expect(page.getByRole('button', { name: 'Sí, cancelar' })).toBeFocused();
    });
  });

  test('1.5 Recetas: pendientes, rechazo abierto y rechazadas', async ({ page }) => {
    await auditScreen(page, 'Recetas pendientes', async () => {
      await page.goto('/recetas');
      await settle(page, 'Recetas');
      await expect(page.getByText('cliente.1@example.com')).toBeVisible();
    });
    await auditScreen(page, 'Recetas, motivo de rechazo', async () => {
      await page.goto('/recetas');
      await settle(page, 'Recetas');
      await page.getByRole('button', { name: 'Rechazar' }).first().click();
      await expect(page.getByRole('textbox', { name: 'Motivo del rechazo (se le muestra al cliente)' })).toBeFocused();
    });
    await auditScreen(page, 'Recetas rechazadas', async () => {
      await page.goto('/recetas');
      await settle(page, 'Recetas');
      await page.getByRole('button', { name: 'Rechazadas' }).click();
      await expect(page.getByText('Motivo: La foto no se lee.')).toBeVisible();
    });
  });
});
