// spec: specs/pedidos.md
// seed: tests/seed-pedidos.spec.ts

import { test, expect } from '../../fixtures';
import { mockOrders, P, folio } from '../../pedidos-mock';

test.describe('Errores', () => {
  test('Seguridad de la simulación: ninguna llamada real a /v1/admin/orders*', async ({ page }) => {
    const mock = await mockOrders(page);

    // Toda petición a /v1/admin/orders* que sale del navegador (sin preflight OPTIONS)
    const observed: string[] = [];
    page.on('request', (req) => {
      if (/\/v1\/admin\/orders(\/[^/?]+)?(\?.*)?$/.test(req.url()) && req.method() !== 'OPTIONS') {
        observed.push(`${req.method()} ${req.url()}`);
      }
    });
    const servers: string[] = [];
    page.on('response', async (res) => {
      if (/\/v1\/admin\/orders/.test(res.url()) && res.request().method() !== 'OPTIONS') {
        const addr = await res.serverAddr();
        if (addr) servers.push(`${res.url()} -> ${addr.ipAddress}`);
      }
    });

    // 1. Precondicion: simulación instalada por defecto. Recorrer lista, filtro, detalle y una transición.
    await page.goto('/pedidos');
    const filas = page.getByRole('table').locator('tbody tr');
    await expect(page.getByRole('table').getByRole('link', { name: `Ver ${folio(P.P2)}` })).toBeVisible();
    await expect(filas.first()).toBeVisible();

    const filtro = page.getByRole('group', { name: 'Filtrar por estado' });
    await filtro.getByRole('button', { name: 'Pagado', exact: true }).click();
    await expect(page).toHaveURL(/estado=paid/);
    await expect(page.getByRole('table').getByRole('link', { name: `Ver ${folio(P.P2)}` })).toBeVisible();

    await page.getByRole('table').getByRole('link', { name: `Ver ${folio(P.P2)}` }).click();
    await expect(page).toHaveURL(new RegExp(`/pedidos/${P.P2.id}$`));
    const titulo = page.getByRole('heading', { level: 1, name: `Pedido ${folio(P.P2)}` });
    await expect(titulo).toBeVisible();

    const panel = page.getByRole('region', { name: 'Cambiar estado' });
    await panel.getByRole('button', { name: 'Marcar en preparación' }).click();
    await expect.poll(() => mock.patches().length).toBe(1);
    await expect(titulo.locator('..').getByText('Preparando', { exact: true })).toBeVisible();

    // Todas las peticiones fueron atendidas por la simulación
    expect(observed.length).toBeGreaterThan(0);
    expect(observed.length).toBe(mock.calls.length);
    expect(observed.some((o) => o.startsWith('PATCH'))).toBe(true);
    // Ninguna respuesta vino de un servidor real (las simuladas no tienen dirección de servidor)
    expect(servers).toEqual([]);

    // Ningún dato real: solo el correo ficticio aparece en la página
    // Solo el contenido de la página: el menú muestra el correo de la sesión de admin (real).
    const texto = await page.locator('main').innerText();
    const correos = texto.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
    for (const c of correos) expect(c === 'cliente.ficticio@example.com', 'correo no ficticio en la página').toBe(true);

    expect(mock.unexpected).toEqual([]);
  });
});
