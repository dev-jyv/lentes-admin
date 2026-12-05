// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import { test, expect, open, PREFIX, stamp, adminEmail, notice } from '../support/crud';

// Una tarjeta del megamenú lleva imagen, y la API local no tiene almacenamiento (503). Se simulan la URL prefirmada,
// la subida a R2 y el alta; la lista de /home recibe la tarjeta simulada para comprobar que aparece en su megamenú.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

test.describe('Banners del home', () => {
  test('Alta desde "Agregar tarjeta" llega con su megamenú', async ({ page }) => {
    const title = `${PREFIX}Tarjeta ${stamp()}`;
    const key = `home/banners/e2e-crud-${stamp()}.png`;
    let created: Record<string, unknown> | null = null;

    await page.route('https://r2.e2e-crud.invalid/**', (route) => route.fulfill({ status: 200 }));
    await page.route(
      (url) => url.pathname === '/v1/admin/home/banners/image-url',
      (route) => route.fulfill({ json: { upload_url: 'https://r2.e2e-crud.invalid/put', r2_key: key, expires_in: 300 } }),
    );
    await page.route(
      (url) => url.pathname === '/v1/admin/home/banners',
      async (route) => {
        const req = route.request();
        if (req.method() === 'POST') {
          const now = new Date().toISOString();
          created = {
            ...req.postDataJSON(), id: '00000000-0000-4000-8000-00000000e2ec', position: 99, image_url: null,
            created_at: now, created_by_email: adminEmail(), updated_at: null, updated_by_email: null,
          };
          return route.fulfill({ status: 201, json: created });
        }
        const response = await route.fetch();
        const json = (await response.json()) as { items: unknown[] };
        if (created) json.items.push(created);
        return route.fulfill({ response, json });
      },
    );

    // 1. En "Megamenú", "Agregar tarjeta a Armazón".
    await open(page, '/home');
    await page.getByRole('link', { name: 'Agregar tarjeta a Armazón' }).click();
    await expect(page).toHaveURL(/\/home\/banners\/nuevo\?placement=menu_card&menu=frame$/);

    // Esperado: ubicación y megamenú ya elegidos; pide título, ruta e imagen.
    const form = page.locator('form');
    await expect(form.getByRole('combobox', { name: 'Ubicación' })).toHaveValue('menu_card');
    await expect(form.getByRole('combobox', { name: 'Megamenú' })).toHaveValue('frame');

    // 2. Llenar y guardar.
    await form.getByRole('textbox', { name: 'Título (máx. 40)' }).fill(title);
    await form.getByRole('textbox', { name: 'Ruta interna' }).fill('/armazones');
    await form.getByLabel('Imagen (JPG, PNG o WebP, máx. 5 MB)').setInputFiles({ name: 'tarjeta.png', mimeType: 'image/png', buffer: PNG });
    await expect(form.getByRole('img', { name: 'Vista previa del banner' })).toBeVisible();
    await form.getByRole('textbox', { name: 'Descripción de la imagen' }).fill('Armazón de prueba');
    await form.getByRole('checkbox', { name: 'Activo' }).uncheck();
    const post = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/v1/admin/home/banners');
    await form.getByRole('button', { name: 'Guardar' }).click();

    // Esperado: la API recibe la tarjeta con su megamenú e imagen; vuelve a /home y aparece en la tabla "Armazón".
    expect((await post).postDataJSON()).toMatchObject({
      placement: 'menu_card', menu: 'frame', title, cta_href: '/armazones', image_key: key, image_alt: 'Armazón de prueba',
    });
    await expect(page).toHaveURL(/\/home$/);
    await expect(notice(page)).toHaveText(`Se guardó «${title}».`);
    const menu = page.getByRole('table', { name: 'Armazón' });
    await expect(menu.getByRole('switch', { name: `Activo: ${title}`, exact: true })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Lente de contacto' }).getByText(title)).toHaveCount(0);
  });
});
