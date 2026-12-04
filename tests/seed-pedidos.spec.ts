import { test, expect } from './fixtures';
import { mockOrders } from './pedidos-mock';

// Seed de Pedidos: sesión de admin real (fixture) y API de pedidos SIMULADA antes de navegar, para que
// ni la exploración ni los tests vean pedidos o clientes reales de producción.
test.describe('Pedidos', () => {
  test('seed', async ({ page }) => {
    await mockOrders(page);
    await page.goto('/pedidos');
    await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
    await expect(page.getByText('cliente.ficticio@example.com').first()).toBeVisible();
  });
});
