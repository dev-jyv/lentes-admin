// spec: specs/crud-catalogo.md
// seed: tests/seed.spec.ts
import type { Page } from '@playwright/test';
import { test, expect, open, reload, rowBySwitch, type Crud } from '../support/crud';

// Dos elementos propios al final de la lista: moverlos solo los intercambia entre sí, sin tocar datos ajenos.
type Item = { id: string; name: string };
type Case = {
  title: string;
  path: string;
  switchPrefix: 'Activo' | 'Activa';
  put: string;
  /** Campo del cuerpo del PUT con el orden completo. */
  field: string;
  make: (crud: Crud) => Promise<Item>;
  list: (crud: Crud) => Promise<string[]>;
};
const ids = async (crud: Crud, path: string) => (await crud.call<{ items: { id: string }[] }>('GET', path)).body.items.map((x) => x.id);

const CASES: Case[] = [
  {
    title: 'Paquetes de micas', path: '/micas', switchPrefix: 'Activo', put: '/v1/admin/lens-packages/order', field: 'package_ids',
    make: (crud) => crud.lensPackage(), list: (crud) => ids(crud, '/v1/admin/lens-packages'),
  },
  {
    title: 'Tratamientos', path: '/micas?pestana=tratamientos', switchPrefix: 'Activo', put: '/v1/admin/lens-treatments/order', field: 'treatment_ids',
    make: (crud) => crud.treatment(), list: (crud) => ids(crud, '/v1/admin/lens-treatments'),
  },
  {
    title: 'Valores de catálogo', path: '/catalogos?catalogo=frame_material', switchPrefix: 'Activo', put: '/v1/admin/catalogs/frame_material/order', field: 'codes',
    make: async (crud) => {
      const v = await crud.catalogValue('frame_material');
      return { id: v.code, name: v.label };
    },
    list: async (crud) =>
      (await crud.call<{ frame_material: { code: string }[] }>('GET', '/v1/admin/catalogs')).body.frame_material.map((v) => v.code),
  },
];

const order = async (page: Page, a: Item, b: Item) =>
  (await page.locator('tbody tr').allInnerTexts()).flatMap((text) => (text.includes(a.name) ? ['A'] : text.includes(b.name) ? ['B'] : []));

test.describe('Orden de las listas', () => {
  for (const c of CASES) {
    test(`${c.title}: bajar y subir guarda el orden y persiste al recargar`, async ({ page, crud }) => {
      const a = await c.make(crud);
      const b = await c.make(crud);
      const before = await c.list(crud);
      expect(before.slice(-2)).toEqual([a.id, b.id]);

      await open(page, c.path);
      await expect(rowBySwitch(page, `${c.switchPrefix}: ${b.name}`)).toBeVisible({ timeout: 20_000 });
      expect(await order(page, a, b)).toEqual(['A', 'B']);
      await expect(page.getByRole('button', { name: `Bajar ${b.name}`, exact: true })).toBeDisabled();

      const isPut = (r: { method(): string; url(): string }) => r.method() === 'PUT' && new URL(r.url()).pathname === c.put;
      const down = page.waitForResponse((r) => isPut(r.request()));
      await page.getByRole('button', { name: `Bajar ${a.name}`, exact: true }).click();
      const res = await down;
      expect(res.status()).toBe(200);
      // El orden enviado es la lista completa: los ajenos quedan igual.
      expect(res.request().postDataJSON()).toEqual({ [c.field]: [...before.slice(0, -2), b.id, a.id] });
      await expect.poll(() => order(page, a, b)).toEqual(['B', 'A']);

      await reload(page);
      await expect.poll(() => order(page, a, b)).toEqual(['B', 'A']);
      expect(await c.list(crud)).toEqual([...before.slice(0, -2), b.id, a.id]);

      await page.getByRole('button', { name: `Subir ${a.name}`, exact: true }).click();
      await expect.poll(() => order(page, a, b)).toEqual(['A', 'B']);
      await expect.poll(() => c.list(crud)).toEqual(before);
    });

    test(`${c.title}: si la API falla, avisa y conserva el orden`, async ({ page, crud }) => {
      const a = await c.make(crud);
      const b = await c.make(crud);
      const before = await c.list(crud);
      await page.route((url) => url.pathname === c.put, (route) =>
        route.request().method() === 'PUT' ? route.fulfill({ status: 500, body: '' }) : route.continue());
      await open(page, c.path);
      await expect(rowBySwitch(page, `${c.switchPrefix}: ${b.name}`)).toBeVisible({ timeout: 20_000 });
      await page.getByRole('button', { name: `Bajar ${a.name}`, exact: true }).click();
      await expect(page.getByRole('alert')).toHaveText('No se pudo cambiar el orden.');
      expect(await order(page, a, b)).toEqual(['A', 'B']);
      await expect(page.getByRole('button', { name: `Bajar ${a.name}`, exact: true })).toBeEnabled();
      expect(await c.list(crud)).toEqual(before);
    });
  }
});
