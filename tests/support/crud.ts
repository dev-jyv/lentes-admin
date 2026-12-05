import { test as base, expect, type Locator, type Page } from '../fixtures';

export * from '../fixtures';

// Apoyo para las pruebas de los CRUD del catálogo (Marcas, Variantes, Banners del home, Micas y Catálogos).
//
// Todo lo que se crea lleva el prefijo `E2E-CRUD-` (nombre, título, SKU o etiqueta) y `e2e-crud-` / `e2e_crud_` en
// slug o código. El fixture `crud` crea por la API lo que la prueba necesita y, al terminarla, elimina (borrado
// lógico) TODO lo que tenga ese prefijo, también lo creado por la UI. Las llamadas van con `fetch` de Node con el
// token del worker (`adminApi`), fuera del trace.

const API_URL = (
  process.env.API_URL ||
  (process.env.BASE_URL?.includes('workers.dev') ? 'https://lentes-api-production.up.railway.app' : 'http://localhost:8080')
).replace(/\/$/, '');

export const PREFIX = 'E2E-CRUD-';
let seq = 0;
/** Sello único por llamada: `1796500527669-3`. */
export const stamp = () => `${Date.now()}-${++seq}`;

type Audit = { created_at: string; created_by_email: string | null; updated_at: string | null; updated_by_email: string | null };
export type Brand = Audit & { id: string; name: string; slug: string; active: boolean };
export type Product = { id: string; name: string; slug: string; category: string; active: boolean; brand: { id: string; name: string; slug: string } };
export type Variant = Audit & { id: string; sku: string; product_id: string; active: boolean; price_cents: number; reserved: number; stock: number };
export type LensPackage = Audit & { id: string; name: string; slug: string; active: boolean; position: number };
export type Treatment = Audit & { id: string; name: string; slug: string; active: boolean; position: number };
export type Banner = Audit & { id: string; title: string; placement: string; active: boolean; position: number };
export type CatalogValue = Audit & { code: string; label: string; active: boolean; system: boolean; product_count?: number };
export type CatalogKind =
  | 'lens_type' | 'replacement' | 'frame_shape' | 'frame_material' | 'frame_rim' | 'frame_gender' | 'frame_color' | 'frame_size' | 'frame_include';

export type ApiResult<T> = { status: number; body: T };

export type Crud = {
  /** Llamada directa a la API de admin con el token del worker. No lanza en errores HTTP. */
  call<T = unknown>(method: string, path: string, body?: unknown): Promise<ApiResult<T>>;
  /** Llamada pública (sin token), p. ej. `GET /v1/products?brand=…`. */
  publicGet(path: string): Promise<ApiResult<unknown>>;
  brand(input?: { name?: string; slug?: string; active?: boolean }): Promise<Brand>;
  /** Producto `E2E-CRUD-` (lente de contacto, o armazón con `frame`), inactivo salvo `active: true`. */
  product(brand: Brand, input?: { active?: boolean; frame?: Record<string, unknown> }): Promise<Product>;
  variant(product: Product, input?: Partial<{ sku: string; price_cents: number; stock: number; active: boolean }>): Promise<Variant>;
  lensPackage(input?: Partial<{ name: string; slug: string; active: boolean; price_cents: number }>): Promise<LensPackage>;
  treatment(input?: Partial<{ name: string; slug: string; active: boolean; price_cents: number }>): Promise<Treatment>;
  /** Banner `E2E-CRUD-` (barra promocional por defecto), inactivo salvo `active: true`, para no asomarse en la tienda. */
  banner(input?: Record<string, unknown>): Promise<Banner>;
  catalogValue(kind: CatalogKind, input?: { label?: string; code?: string; swatch?: string }): Promise<CatalogValue>;
  /** Elimina por la API todo lo que lleve el prefijo `E2E-CRUD-` (lo corre también al terminar cada prueba). */
  sweep(): Promise<string[]>;
};

async function request<T>(token: string | null, method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    // Respuesta sin JSON: se deja el texto.
  }
  return { status: res.status, body: parsed as T };
}

async function must<T>(p: Promise<ApiResult<T>>, what: string): Promise<T> {
  const r = await p;
  if (r.status >= 300) throw new Error(`E2E-CRUD ${what} falló: HTTP ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

const CATALOG_KINDS: CatalogKind[] = [
  'frame_shape', 'frame_material', 'frame_rim', 'frame_gender', 'frame_color', 'frame_size', 'frame_include',
];

function makeCrud(token: string): Crud {
  const call = <T>(method: string, path: string, body?: unknown) => request<T>(token, method, path, body);
  const items = async <T>(path: string) => (await must(call<{ items: T[] }>('GET', path), `GET ${path}`)).items;

  const listProducts = async () => {
    const all: Product[] = [];
    let cursor: string | null = null;
    do {
      const q: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
      const page = await must(
        call<{ items: Product[]; next_cursor?: string | null }>('GET', `/v1/admin/products?limit=100${q}`),
        'listar productos',
      );
      all.push(...page.items);
      cursor = page.next_cursor ?? null;
    } while (cursor);
    return all;
  };

  const del = async (path: string, what: string, gone: string[]) => {
    const r = await call('DELETE', path);
    if (r.status === 204) gone.push(what);
    else if (r.status !== 404) console.warn(`[e2e-crud] No se pudo eliminar ${what}: HTTP ${r.status} ${JSON.stringify(r.body)}`);
  };

  return {
    call,
    publicGet: (path) => request(null, 'GET', path),

    brand: async (input = {}) => {
      const s = stamp();
      const brand = await must(
        call<Brand>('POST', '/v1/admin/brands', { name: input.name ?? `${PREFIX}Marca ${s}`, slug: input.slug ?? `e2e-crud-marca-${s}` }),
        'crear marca',
      );
      if (input.active === false) return must(call<Brand>('PATCH', `/v1/admin/brands/${brand.id}`, { active: false }), 'desactivar marca');
      return brand;
    },

    product: (brand, input = {}) => {
      const s = stamp();
      const base = { brand_id: brand.id, description: null, active: input.active ?? false };
      const body = input.frame
        ? {
            ...base, category: 'frame', name: `${PREFIX}Armazón ${s}`, slug: `e2e-crud-armazon-${s}`, requires_prescription: false,
            frame: {
              shape: 'rectangular', material: 'acetate', rim: 'full', gender: 'unisex',
              lens_width_mm: 52, bridge_mm: 18, temple_mm: 140, includes: [], warranty_months: null, ...input.frame,
            },
          }
        : {
            ...base, category: 'contact_lens', name: `${PREFIX}Lente ${s}`, slug: `e2e-crud-lente-${s}`, requires_prescription: true,
            lens_type: 'spherical', replacement: 'monthly', pieces_per_box: 6,
          };
      return must(call<Product>('POST', '/v1/admin/products', body), 'crear producto');
    },

    variant: (product, input = {}) =>
      must(
        call<Variant>('POST', '/v1/admin/variants', {
          product_id: product.id, sku: input.sku ?? `${PREFIX}SKU-${stamp()}`, sphere: -1, base_curve: 8.6, diameter: 14.2,
          price_cents: input.price_cents ?? 25000, stock: input.stock ?? 3, active: input.active ?? true,
        }),
        'crear variante',
      ),

    lensPackage: (input = {}) => {
      const s = stamp();
      return must(
        call<LensPackage>('POST', '/v1/admin/lens-packages', {
          name: input.name ?? `${PREFIX}Paquete ${s}`, slug: input.slug ?? `e2e-crud-paquete-${s}`, description: null,
          vision_type: 'single_vision', badge: null, price_cents: input.price_cents ?? 49900, active: input.active ?? false,
        }),
        'crear paquete',
      );
    },

    treatment: (input = {}) => {
      const s = stamp();
      return must(
        call<Treatment>('POST', '/v1/admin/lens-treatments', {
          name: input.name ?? `${PREFIX}Trat ${s}`, slug: input.slug ?? `e2e-crud-trat-${s}`, description: null,
          icon: 'anti_reflective', badge: null, price_cents: input.price_cents ?? 19900, vision_types: ['single_vision'],
          active: input.active ?? false,
        }),
        'crear tratamiento',
      );
    },

    banner: (input = {}) =>
      must(
        call<Banner>('POST', '/v1/admin/home/banners', {
          placement: 'promo_bar', title: `${PREFIX}Promo ${stamp()}`, subtitle: null, cta_label: null, cta_href: null,
          image_key: null, image_alt: null, menu: null, slot: null, icon: null, art: null, active: false,
          starts_at: null, ends_at: null, ...input,
        }),
        'crear banner',
      ),

    catalogValue: (kind, input = {}) => {
      const s = stamp().replace('-', '_');
      return must(
        call<CatalogValue>('POST', `/v1/admin/catalogs/${kind}/values`, {
          label: input.label ?? `${PREFIX}${s.slice(-9)}`,
          code: input.code ?? `e2e_crud_${s}`,
          ...(kind === 'frame_color' ? { swatch: input.swatch ?? '#123456' } : {}),
        }),
        'crear valor de catálogo',
      );
    },

    // Orden: productos (y con ellos sus variantes) antes que marcas y valores de catálogo, que los productos usan.
    sweep: async () => {
      const gone: string[] = [];
      for (const p of (await listProducts()).filter((x) => x.name.startsWith(PREFIX))) {
        await del(`/v1/admin/products/${p.id}`, p.name, gone);
      }
      for (const b of (await items<Banner>('/v1/admin/home/banners')).filter((x) => x.title.startsWith(PREFIX))) {
        await del(`/v1/admin/home/banners/${b.id}`, b.title, gone);
      }
      for (const p of (await items<LensPackage>('/v1/admin/lens-packages')).filter((x) => x.name.startsWith(PREFIX))) {
        await del(`/v1/admin/lens-packages/${p.id}`, p.name, gone);
      }
      for (const tr of (await items<Treatment>('/v1/admin/lens-treatments')).filter((x) => x.name.startsWith(PREFIX))) {
        await del(`/v1/admin/lens-treatments/${tr.id}`, tr.name, gone);
      }
      const catalogs = await must(call<Record<CatalogKind, CatalogValue[]>>('GET', '/v1/admin/catalogs'), 'listar catálogos');
      for (const kind of CATALOG_KINDS) {
        for (const v of (catalogs[kind] ?? []).filter((x) => x.label.startsWith(PREFIX) || x.code.startsWith('e2e_crud_'))) {
          await del(`/v1/admin/catalogs/${kind}/values/${v.code}`, `${kind}/${v.code}`, gone);
        }
      }
      for (const b of (await items<Brand>('/v1/admin/brands')).filter((x) => x.name.startsWith(PREFIX))) {
        await del(`/v1/admin/brands/${b.id}`, b.name, gone);
      }
      return gone;
    },
  };
}

export const test = base.extend<{ crud: Crud }, { crudSweep: void }>({
  // Red de seguridad del worker: lo que haya quedado con el prefijo al terminar.
  crudSweep: [
    async ({ adminApi }, use) => {
      await use();
      const gone = await makeCrud(adminApi.token).sweep();
      if (gone.length) console.warn(`[e2e-crud] Eliminados al final del worker: ${gone.join(' | ')}`);
    },
    { scope: 'worker', auto: true, timeout: 120_000 },
  ],

  // La sesión se restaura con POST /v1/auth/refresh y el fixture reintenta los 503 (límite de Supabase) con espera
  // creciente; con varias suites a la vez, la primera carga puede tardar más de un minuto. Se da margen a la prueba.
  crud: async ({ adminApi }, use, testInfo) => {
    testInfo.setTimeout(Math.max(testInfo.timeout, 180_000));
    const crud = makeCrud(adminApi.token);
    await use(crud);
    await crud.sweep();
  },
});

// ---- Pantallas ----

/** Espera de la primera carga: la app no pinta nada hasta restaurar la sesión (ver arriba). */
const APP_READY_MS = 90_000;

/** Abre una ruta del panel y espera a que la app pinte su H1 (sesión restaurada). */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: APP_READY_MS });
}

/** Recarga la página y espera el H1, igual que `open`. */
export async function reload(page: Page): Promise<void> {
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: APP_READY_MS });
}

/** Correo del administrador de las pruebas (lo que muestran «Creado por» y «Modificado por»). */
export const adminEmail = () => {
  const email = process.env.APP_USER;
  if (!email) throw new Error('Falta APP_USER en .env.');
  return email;
};

/** Fila de una tabla por el nombre accesible de su interruptor (p. ej. "Activa: Acuvue"). */
export function rowBySwitch(page: Page, switchName: string): Locator {
  return page.locator('tbody tr').filter({ has: page.getByRole('switch', { name: switchName, exact: true }) });
}

/** Celda de auditoría de una fila: «Creado por» o «Modificado por» (atributo `data-label` de la tabla apilable). */
export const auditCell = (row: Locator, column: 'Creado por' | 'Modificado por') => row.locator(`td[data-label="${column}"]`);

/** «Creado por» con el correo del admin y «Modificado por» vacío (—). */
export async function expectCreatedOnly(row: Locator) {
  await expect(auditCell(row, 'Creado por')).toContainText(adminEmail());
  await expect(auditCell(row, 'Modificado por')).toHaveText('—');
}

/** «Modificado por» con el correo del admin. */
export async function expectModified(row: Locator) {
  await expect(auditCell(row, 'Modificado por')).toContainText(adminEmail());
}

/** Aviso del resultado (el primer `role="status"` de la página: guardar, activar, desactivar, eliminar). */
export const notice = (page: Page) => page.getByRole('status').first();

type ToggleTexts = {
  /** Nombre accesible del interruptor, p. ej. "Activa: E2E-CRUD-Marca …". */
  switchName: string;
  /** Título del diálogo, p. ej. "¿Desactivar la marca?". */
  title: string;
  /** Mensaje completo del diálogo. */
  message?: string;
  /** Botón de confirmar ("Desactivar" o "Activar"). */
  confirm: string;
  /** Aviso esperado tras confirmar, p. ej. "Se desactivó «…»." */
  done: string;
  /** Método y patrón de la petición que cambia el estado. */
  request: { method: string; path: RegExp };
};

/**
 * Interruptor con confirmación: "Cancelar" y Escape no cambian nada ni llaman a la API (y el foco vuelve al
 * interruptor); confirmar cambia el estado, lo anuncia en `role=status` y la API responde 200.
 */
export async function expectToggleFlow(page: Page, t: ToggleTexts) {
  const sw = page.getByRole('switch', { name: t.switchName, exact: true });
  await expect(sw).toBeVisible({ timeout: 20_000 });
  const before = (await sw.getAttribute('aria-checked')) === 'true';
  const dialog = page.getByRole('dialog', { name: t.title });
  let calls = 0;
  const matches = (r: { method(): string; url(): string }) => r.method() === t.request.method && t.request.path.test(new URL(r.url()).pathname);
  const onRequest = (r: { method(): string; url(): string }) => {
    if (matches(r)) calls++;
  };
  page.on('request', onRequest);

  // Cancelar.
  await sw.click();
  await expect(dialog).toBeVisible();
  if (t.message) await expect(dialog).toContainText(t.message);
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await expect(sw).toHaveAttribute('aria-checked', String(before));
  await expect(sw).toBeFocused();

  // Escape.
  await sw.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(sw).toHaveAttribute('aria-checked', String(before));
  expect(calls, 'Cancelar y Escape no llaman a la API').toBe(0);

  // Confirmar.
  await sw.click();
  const response = page.waitForResponse((r) => matches(r.request()));
  await dialog.getByRole('button', { name: t.confirm, exact: true }).click();
  expect((await response).status()).toBe(200);
  await expect(dialog).toBeHidden();
  await expect(sw).toHaveAttribute('aria-checked', String(!before));
  await expect(notice(page)).toHaveText(t.done);
  await expect(sw).toBeFocused();
  page.off('request', onRequest);
  expect(calls).toBe(1);
}

type DeleteTexts = {
  /** Nombre accesible del bote, p. ej. "Eliminar E2E-CRUD-Marca …". */
  buttonName: string;
  /** Fila que debe desaparecer. */
  row: Locator;
  title: string;
  message?: string;
  done: string;
  /** H1 de la página, que recibe el foco cuando la fila ya no está. */
  heading?: string;
  request: { path: RegExp };
};

/**
 * Bote con confirmación: "Cancelar" y Escape no borran; "Eliminar" llama DELETE (204), la fila desaparece y se
 * anuncia el resultado.
 */
export async function expectDeleteFlow(page: Page, t: DeleteTexts) {
  const button = page.getByRole('button', { name: t.buttonName, exact: true });
  const dialog = page.getByRole('dialog', { name: t.title });
  let deletes = 0;
  const isDelete = (r: { method(): string; url(): string }) => r.method() === 'DELETE' && t.request.path.test(new URL(r.url()).pathname);
  const onRequest = (r: { method(): string; url(): string }) => {
    if (isDelete(r)) deletes++;
  };
  page.on('request', onRequest);

  await button.click();
  await expect(dialog).toBeVisible();
  if (t.message) await expect(dialog).toContainText(t.message);
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await expect(t.row).toBeVisible();
  await expect(button).toBeFocused();

  await button.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(t.row).toBeVisible();
  expect(deletes, 'Cancelar y Escape no borran').toBe(0);

  await button.click();
  const response = page.waitForResponse((r) => isDelete(r.request()));
  await dialog.getByRole('button', { name: 'Eliminar', exact: true }).click();
  expect((await response).status()).toBe(204);
  await expect(dialog).toBeHidden();
  await expect(t.row).toHaveCount(0);
  await expect(notice(page)).toHaveText(t.done);
  if (t.heading) await expect(page.getByRole('heading', { level: 1, name: t.heading })).toBeFocused();
  page.off('request', onRequest);
  expect(deletes).toBe(1);
}

/** Cuenta las peticiones que cumplen `match` mientras la prueba corre. */
export function countRequests(page: Page, match: (r: { method(): string; url(): string }) => boolean) {
  const counter = { count: 0 };
  page.on('request', (r) => {
    if (match(r)) counter.count++;
  });
  return counter;
}

/** Ruta de una URL (sin query). */
export const pathOf = (url: string) => new URL(url).pathname;
