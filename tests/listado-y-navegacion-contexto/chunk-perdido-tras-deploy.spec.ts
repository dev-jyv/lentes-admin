import { test, expect, gotoProductos } from '../fixtures';

// Tras un deploy, quien tenía el panel abierto pide chunks del build anterior que ya no existen. El SPA
// responde index.html y el navegador lo rechaza como módulo. La app debe recargar una vez hacia la
// sección pedida en vez de quedarse en blanco.
test.describe('Listado y navegación (contexto)', () => {
  test('Chunk perdido tras un deploy: recarga y abre la sección', async ({ page }) => {
    await gotoProductos(page);

    // Simula el deploy: el siguiente chunk responde index.html (lo que hace Cloudflare con un archivo que no existe).
    const html = await (await page.request.get('/')).text();
    let simulated = 0;
    await page.route('**/chunk-*.js', async (route) => {
      simulated++;
      await route.fulfill({ status: 200, contentType: 'text/html', body: html });
      await page.unroute('**/chunk-*.js');
    });

    let loads = 0;
    page.on('load', () => loads++);

    await page.getByRole('navigation').first().getByRole('link', { name: 'Marcas' }).click();

    await expect(page).toHaveURL(/\/marcas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Marcas' })).toBeVisible({ timeout: 20_000 });
    expect(simulated).toBe(1);
    expect(loads).toBe(1);
  });
});
