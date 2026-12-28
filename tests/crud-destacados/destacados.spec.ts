// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import type { Page } from '@playwright/test';
import { test as base, expect, open, type Crud, type Product } from '../support/crud';

type Category = 'frame' | 'contact_lens';
const CATEGORIES: Category[] = ['frame', 'contact_lens'];
const featuredIds = async (crud: Crud, category: Category) =>
  (await crud.call<{ items: Product[] }>('GET', `/v1/admin/home/featured?category=${category}`)).body.items.map((p) => p.id);
const setFeatured = (crud: Crud, category: Category, product_ids: string[]) =>
  crud.call('PUT', '/v1/admin/home/featured', { category, product_ids });

// Los destacados son una lista única por categoría, compartida con los datos existentes: cada prueba parte de una lista
// vacía y al terminar se restaura la que había. Por eso nunca corre contra un admin o una API desplegados: vaciaría
// los destacados de la tienda real.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
const isLocal = (url: string | undefined) => !url || LOCAL.includes(new URL(url).hostname);
const test = base.extend<{ cleanFeatured: void }>({
  cleanFeatured: [
    async ({ crud }, use) => {
      if (!isLocal(process.env.BASE_URL) || !isLocal(process.env.API_URL)) {
        throw new Error('Los destacados solo se prueban en local: define BASE_URL y API_URL locales (ver specs/README.md).');
      }
      const before = new Map<Category, string[]>();
      for (const c of CATEGORIES) before.set(c, await featuredIds(crud, c));
      try {
        for (const c of CATEGORIES) expect((await setFeatured(crud, c, [])).status).toBe(200);
        await use();
      } finally {
        // Se intenta restaurar todas antes de comprobar ninguna.
        const restored: [Category, number][] = [];
        for (const c of CATEGORIES) restored.push([c, await setFeatured(crud, c, before.get(c)!).then((r) => r.status, () => 0)]);
        expect(restored, 'restaurar destacados').toEqual(CATEGORIES.map((c) => [c, 200]));
      }
    },
    { auto: true },
  ],
});

const section = (page: Page) => page.getByRole('region', { name: 'Productos destacados' });
const rows = (page: Page) => section(page).locator('ol > li');
const save = (page: Page) => section(page).getByRole('button', { name: 'Guardar destacados' });
const SAVED = 'Destacados guardados. La tienda los muestra en menos de un minuto.';

/** Lente activo con una variante en venta: aparece en la búsqueda pública que usa la pantalla. */
async function sellable(crud: Crud, brandOf?: Product): Promise<Product> {
  const brand = brandOf ? { ...brandOf.brand } : await crud.brand();
  const product = await crud.product(brand as Awaited<ReturnType<Crud['brand']>>, { active: true });
  await crud.variant(product, { stock: 5 });
  return product;
}

async function openLenses(page: Page) {
  await open(page, '/home');
  const loaded = page.waitForResponse((r) => r.url().includes('/v1/admin/home/featured?category=contact_lens'));
  await section(page).getByLabel('Categoría').selectOption('contact_lens');
  await loaded;
}

async function searchFor(page: Page, text: string) {
  await section(page).getByLabel('Buscar producto').fill(text);
  await section(page).getByRole('button', { name: 'Buscar', exact: true }).click();
}
const result = (page: Page, name: string) => section(page).locator('ul > li').filter({ hasText: name });

test.describe('Destacados del home', () => {
  test('Buscar, agregar y guardar; persiste al recargar y no toca la otra categoría', async ({ page, crud }) => {
    const p = await sellable(crud);
    await openLenses(page);
    await expect(rows(page)).toHaveText(['Sin destacados.']);

    await searchFor(page, p.name);
    const add = result(page, p.name).getByRole('button', { name: 'Agregar' });
    await add.click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText(p.name);
    await expect(add, 'no se puede agregar dos veces').toBeDisabled();
    expect(await featuredIds(crud, 'contact_lens'), 'sin guardar no cambia la API').toEqual([]);

    const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/v1/admin/home/featured'));
    await save(page).click();
    expect((await put).postDataJSON()).toEqual({ category: 'contact_lens', product_ids: [p.id] });
    await expect(section(page).getByRole('status')).toHaveText(SAVED);
    expect(await featuredIds(crud, 'contact_lens')).toEqual([p.id]);
    expect(await featuredIds(crud, 'frame')).toEqual([]);

    await openLenses(page);
    await expect(rows(page)).toContainText([p.name]);
  });

  test('Reordenar y quitar solo se aplican al guardar', async ({ page, crud }) => {
    const a = await sellable(crud);
    const b = await sellable(crud, a);
    const c = await sellable(crud, a);
    await setFeatured(crud, 'contact_lens', [a.id, b.id, c.id]);
    await openLenses(page);
    await expect(rows(page)).toContainText([a.name, b.name, c.name]);
    await expect(section(page).getByRole('button', { name: `Subir ${a.name}` })).toBeDisabled();
    await expect(section(page).getByRole('button', { name: `Bajar ${c.name}` })).toBeDisabled();

    await section(page).getByRole('button', { name: `Subir ${c.name}` }).click();
    await expect(rows(page)).toContainText([a.name, c.name, b.name]);
    await rows(page).filter({ hasText: a.name }).getByRole('button', { name: 'Quitar' }).click();
    await expect(rows(page)).toContainText([c.name, b.name]);
    expect(await featuredIds(crud, 'contact_lens')).toEqual([a.id, b.id, c.id]);

    await save(page).click();
    await expect(section(page).getByRole('status')).toHaveText(SAVED);
    expect(await featuredIds(crud, 'contact_lens')).toEqual([c.id, b.id]);
  });

  test('Quitar todos y guardar deja la lista vacía', async ({ page, crud }) => {
    const a = await sellable(crud);
    await setFeatured(crud, 'contact_lens', [a.id]);
    await openLenses(page);
    await rows(page).filter({ hasText: a.name }).getByRole('button', { name: 'Quitar' }).click();
    await expect(rows(page)).toHaveText(['Sin destacados.']);
    await save(page).click();
    await expect(section(page).getByRole('status')).toHaveText(SAVED);
    expect(await featuredIds(crud, 'contact_lens')).toEqual([]);
  });

  test('Con 8 destacados ya no deja agregar; al quitar uno, sí', async ({ page, crud }) => {
    const first = await sellable(crud);
    const all = [first];
    while (all.length < 9) all.push(await sellable(crud, first));
    await setFeatured(crud, 'contact_lens', all.slice(0, 8).map((p) => p.id));
    // La API también lo impide.
    expect((await setFeatured(crud, 'contact_lens', all.map((p) => p.id))).status).toBe(409);

    await openLenses(page);
    await expect(rows(page)).toHaveCount(8);
    const ninth = all[8];
    await searchFor(page, ninth.name);
    const add = result(page, ninth.name).getByRole('button', { name: 'Agregar' });
    await expect(add).toBeDisabled();
    await rows(page).filter({ hasText: all[0].name }).getByRole('button', { name: 'Quitar' }).click();
    await expect(add).toBeEnabled();
    await add.click();
    await save(page).click();
    await expect(section(page).getByRole('status')).toHaveText(SAVED);
    expect(await featuredIds(crud, 'contact_lens')).toEqual(all.slice(1).map((p) => p.id));
  });

  test('Un destacado que se desactiva sigue en la lista, marcado «no se muestra»', async ({ page, crud }) => {
    const p = await sellable(crud);
    await setFeatured(crud, 'contact_lens', [p.id]);
    expect((await crud.call('PATCH', `/v1/admin/products/${p.id}`, { active: false })).status).toBe(200);
    await openLenses(page);
    await expect(rows(page).filter({ hasText: p.name })).toContainText('no se muestra');
  });

  test('Si guardar falla, avisa y conserva lo capturado; al reintentar se guarda', async ({ page, crud }) => {
    const p = await sellable(crud);
    await openLenses(page);
    await searchFor(page, p.name);
    await result(page, p.name).getByRole('button', { name: 'Agregar' }).click();

    const isPut = (url: URL) => url.pathname === '/v1/admin/home/featured';
    await page.route(isPut, (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 500, body: '' }) : route.continue()));
    await save(page).click();
    await expect(section(page).getByRole('alert')).toHaveText('No se pudieron guardar los destacados.');
    await expect(rows(page)).toContainText([p.name]);
    expect(await featuredIds(crud, 'contact_lens')).toEqual([]);

    await page.unroute(isPut);
    await save(page).click();
    await expect(section(page).getByRole('status')).toHaveText(SAVED);
    await expect(section(page).getByRole('alert')).toHaveCount(0);
    expect(await featuredIds(crud, 'contact_lens')).toEqual([p.id]);
  });

  test('El error al cargar una categoría desaparece al cambiar a otra que sí carga', async ({ page }) => {
    let fail = true;
    await page.route((url) => url.pathname === '/v1/admin/home/featured' && url.searchParams.get('category') === 'frame', (route) =>
      fail && route.request().method() === 'GET' ? route.fulfill({ status: 500, body: '' }) : route.continue());
    await open(page, '/home');
    await expect(section(page).getByRole('alert')).toHaveText('No se pudieron cargar los destacados.');
    // Sin la lista cargada no se puede guardar: se borrarían los destacados que hay.
    await expect(save(page)).toBeDisabled();
    await section(page).getByLabel('Categoría').selectOption('contact_lens');
    await expect(rows(page)).toHaveText(['Sin destacados.']);
    await expect(section(page).getByRole('alert')).toHaveCount(0);

    // De vuelta en la que falla, "Reintentar" la carga sin salir de la pantalla y el foco no se pierde.
    await section(page).getByLabel('Categoría').selectOption('frame');
    await expect(section(page).getByRole('alert')).toHaveText('No se pudieron cargar los destacados.');
    fail = false;
    await section(page).getByRole('button', { name: 'Reintentar' }).click();
    await expect(rows(page)).toHaveText(['Sin destacados.']);
    await expect(save(page)).toBeEnabled();
    await expect(section(page).getByLabel('Categoría')).toBeFocused();
  });

  test('Una respuesta tardía de la categoría anterior no reemplaza la lista de la actual', async ({ page, crud }) => {
    const frame = await crud.product(await crud.brand(), { active: true, frame: {} });
    expect((await setFeatured(crud, 'frame', [frame.id])).status).toBe(200);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route((url) => url.pathname === '/v1/admin/home/featured' && url.searchParams.get('category') === 'frame', async (route) => {
      if (route.request().method() === 'GET') await held;
      await route.continue();
    });

    await open(page, '/home');
    await expect(save(page), 'mientras carga no se puede guardar').toBeDisabled();
    await section(page).getByLabel('Categoría').selectOption('contact_lens');
    await expect(rows(page)).toHaveText(['Sin destacados.']);
    await expect(save(page)).toBeEnabled();
    const late = page.waitForResponse((r) => r.url().includes('/v1/admin/home/featured?category=frame'));
    release();
    await (await late).finished();
    // Margen para que la app procese la respuesta: se comprueba que algo NO cambia.
    await page.waitForTimeout(500);
    await expect(section(page).getByLabel('Categoría')).toHaveValue('contact_lens');
    await expect(rows(page)).toHaveText(['Sin destacados.']);
  });
});
