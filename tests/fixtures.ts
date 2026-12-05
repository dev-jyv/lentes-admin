import { test as base, expect, type BrowserContext, type Cookie, type Page } from '@playwright/test';

export * from '@playwright/test';

// Sesión de administrador por test.
//
// El admin guarda el access token solo en memoria y lo restaura con la cookie httpOnly `lentes_rt`
// de lentes-api, que se ROTA en cada POST /v1/auth/refresh. Un storageState compartido se vuelve
// inválido tras el primer test que refresca, y los siguientes acaban en /login.
//
// Aquí cada test recibe la cookie más reciente que dejó el anterior (cadena dentro del worker); si
// falta o ya no sirve, se hace login por la API. `context.request` comparte las cookies con el
// contexto, así que la página arranca con una cookie válida y `whenReady()` restaura la sesión.
//
// Traces y videos de fallos: login y logout van con `fetch` de Node, que Playwright no graba (un
// APIRequestContext, aunque sea aparte, sí entra al trace con la contraseña). Al terminar el worker se
// cierra la sesión en la API, así que los tokens que queden en test-results/ ya no sirven.

// Sin API_URL: la API de producción si BASE_URL es el admin desplegado; si no, lentes-api local.
const PROD_API_URL = 'https://lentes-api-production.up.railway.app';
const API_URL = (
  process.env.API_URL || (process.env.BASE_URL?.includes('workers.dev') ? PROD_API_URL : 'http://localhost:8080')
).replace(/\/$/, '');
const REFRESH_COOKIE = 'lentes_rt';
const AUTH_URL = `${API_URL}/v1/auth/refresh`;

type WorkerSession = { cookie?: Cookie };

// Cookie de refresh a partir del Set-Cookie del login (`lentes_rt=…; Path=/v1/auth; Max-Age=…; HttpOnly; Secure; SameSite=None`).
function refreshCookieFrom(res: Response): Cookie {
  const raw = res.headers.getSetCookie().find((c) => c.startsWith(`${REFRESH_COOKIE}=`));
  if (!raw) throw new Error('El login E2E no devolvió la cookie de refresh.');
  const [pair, ...attrs] = raw.split(';').map((part) => part.trim());
  const attr = (name: string) => attrs.find((a) => a.toLowerCase().startsWith(`${name.toLowerCase()}=`))?.slice(name.length + 1);
  const maxAge = Number(attr('Max-Age'));
  const sameSite = attr('SameSite')?.toLowerCase();
  return {
    name: REFRESH_COOKIE,
    value: pair.slice(REFRESH_COOKIE.length + 1),
    domain: new URL(API_URL).hostname,
    path: attr('Path') ?? '/',
    expires: Number.isFinite(maxAge) ? Math.floor(Date.now() / 1000) + maxAge : -1,
    httpOnly: attrs.some((a) => a.toLowerCase() === 'httponly'),
    secure: attrs.some((a) => a.toLowerCase() === 'secure'),
    sameSite: sameSite === 'none' ? 'None' : sameSite === 'strict' ? 'Strict' : 'Lax',
  };
}

// lentes-api responde 503 cuando Supabase Auth limita la tasa (429) de logins o refresh; con muchas pruebas
// seguidas pasa. Se reintenta con espera creciente en vez de fallar la prueba.
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 30_000];
async function retryUnavailable<R extends { status: number } | { status(): number }>(call: () => Promise<R>): Promise<R> {
  const status = (r: R) => (typeof r.status === 'function' ? r.status() : r.status);
  for (const delay of RETRY_DELAYS_MS) {
    const res = await call();
    if (status(res) !== 503) return res;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return call();
}

// Login por la API con `fetch` de Node (fuera de Playwright y del trace).
async function loginResponse(): Promise<Response> {
  const email = process.env.APP_USER;
  const password = process.env.APP_PASSWORD;
  if (!email || !password) throw new Error('Faltan APP_USER y APP_PASSWORD en .env (ver .env.example).');
  const res = await retryUnavailable(() =>
    fetch(`${API_URL}/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  );
  if (!res.ok) throw new Error(`Login E2E por la API falló: HTTP ${res.status}`);
  return res;
}

// Sesión del navegador: solo la cookie de refresh pasa al contexto.
async function apiLogin(context: BrowserContext): Promise<void> {
  await context.addCookies([refreshCookieFrom(await loginResponse())]);
}

// Revoca en la API la sesión de esa cookie (mejor esfuerzo: si ya venció, no hay nada que revocar).
async function apiLogout(cookie: Cookie | string): Promise<void> {
  await fetch(`${API_URL}/v1/auth/logout`, {
    method: 'POST',
    headers: { cookie: typeof cookie === 'string' ? cookie : `${cookie.name}=${cookie.value}` },
  }).catch(() => undefined);
}

// Abre /productos y espera filas reales. La tabla pinta primero el estado vacío ("Aún no hay
// productos.") antes de que llegue la lista; contar o buscar filas en ese momento da 0. Úsalo en vez de
// `page.goto('/productos')`, también en los `finally` de limpieza. No sirve si el test simula que la
// lista falla o viene vacía.
export async function gotoProductos(page: Page): Promise<void> {
  await page.goto('/productos');
  await expect(page.getByRole('link', { name: 'Editar', exact: true }).first()).toBeVisible({ timeout: 20_000 });
}

// Fila de un producto en /productos por su nombre (la primera celda empieza con el nombre).
export function productRow(page: Page, name: string) {
  return page.locator('tbody tr').filter({ has: page.getByRole('switch', { name: `Activo: ${name}`, exact: true }) });
}

// Formulario de alta en su ruta (/productos/nuevo). Espera a que esté listo: se pinta después de
// cargar las marcas y el catálogo.
export async function gotoNuevoProducto(page: Page): Promise<void> {
  await page.goto('/productos/nuevo');
  await expect(page.getByRole('heading', { level: 1, name: 'Nuevo producto' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Guardar' })).toBeVisible({ timeout: 20_000 });
}

// Formulario de edición en su ruta (/productos/:id/editar), ya precargado con el producto.
export async function gotoEditarProducto(page: Page, product: { id: string; name: string }): Promise<void> {
  await page.goto(`/productos/${product.id}/editar`);
  await expect(page.getByRole('heading', { level: 1, name: 'Editar producto' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('textbox', { name: 'Nombre' })).toHaveValue(product.name, { timeout: 20_000 });
}

// Tras guardar, el formulario vuelve a /productos y la lista anuncia el resultado en su `role="status"`.
export async function expectSaved(page: Page, name: string): Promise<void> {
  await expect(page).toHaveURL(/\/productos$/, { timeout: 15_000 });
  await expect(page.getByRole('status')).toHaveText(`Se guardó «${name}».`);
}

// ---- API de administrador por `fetch` de Node (fuera del trace) ----

export type ApiProduct = {
  id: string;
  name: string;
  slug: string;
  category: 'contact_lens' | 'frame' | 'solution';
  active: boolean;
  description: string | null;
  brand: { id: string; name: string };
  frame: Record<string, unknown> | null;
};

type ApiSession = { token: string; cookie: string };

async function apiSession(): Promise<ApiSession> {
  const res = await loginResponse();
  const { access_token } = (await res.json()) as { access_token: string };
  const cookie = refreshCookieFrom(res);
  return { token: access_token, cookie: `${cookie.name}=${cookie.value}` };
}

async function apiCall<T>(session: ApiSession, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { authorization: `Bearer ${session.token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  // 404 al eliminar: ya no existe, que es el resultado buscado.
  if (!res.ok && !(method === 'DELETE' && res.status === 404)) {
    throw new Error(`E2E ${method} ${path} falló: HTTP ${res.status} ${await res.text()}`);
  }
  return (res.status === 204 || method === 'DELETE' ? undefined : await res.json()) as T;
}

async function listAllProducts(session: ApiSession): Promise<ApiProduct[]> {
  const all: ApiProduct[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
    const page = await apiCall<{ items: ApiProduct[]; next_cursor?: string | null }>(
      session, 'GET', `/v1/admin/products?limit=100${query}`,
    );
    all.push(...page.items);
    cursor = page.next_cursor ?? null;
  } while (cursor);
  return all;
}

// Elimina (borrado lógico) por la API todo producto cuyo nombre empiece con `E2E-` y cumpla `match`.
async function deleteE2EProducts(session: ApiSession, match: (p: ApiProduct) => boolean = () => true): Promise<string[]> {
  const doomed = (await listAllProducts(session)).filter((p) => p.name.startsWith('E2E-') && match(p));
  for (const p of doomed) await apiCall(session, 'DELETE', `/v1/admin/products/${p.id}`);
  return doomed.map((p) => p.name);
}

type NewProduct = {
  category?: 'contact_lens' | 'frame';
  /** Parte del nombre tras `E2E-`; se le agrega un sello de tiempo. */
  label?: string;
  active?: boolean;
  description?: string | null;
  frame?: Record<string, unknown>;
  [key: string]: unknown;
};

/** Productos de prueba (siempre con prefijo `E2E-`) que la prueba crea o registra; se eliminan al terminarla. */
export type E2EProducts = {
  /** Crea por la API un producto `E2E-` (inactivo por defecto, para no asomarse en la tienda). */
  create(input?: NewProduct): Promise<ApiProduct>;
  /** Registra un producto `E2E-` creado por la UI para eliminarlo al final (por nombre). */
  track(name: string): void;
  /** Elimina ya por la API los productos registrados que tengan ese nombre. */
  remove(name: string): Promise<void>;
};

let seq = 0;

async function createProduct(session: ApiSession, input: NewProduct = {}): Promise<ApiProduct> {
  const { category = 'contact_lens', label, active = false, frame, ...rest } = input;
  const stamp = `${Date.now()}-${++seq}`;
  const name = `E2E-${label ?? (category === 'frame' ? 'Armazón API' : 'Lente API')} ${stamp}`;
  const slug = `e2e-${category === 'frame' ? 'armazon' : 'lente'}-api-${stamp}`;
  const brands = await apiCall<{ items: { id: string; active: boolean }[] }>(session, 'GET', '/v1/admin/brands');
  const brand = brands.items.find((b) => b.active);
  if (!brand) throw new Error('No hay marcas activas para crear un producto E2E.');
  const base = { category, brand_id: brand.id, name, slug, description: null, requires_prescription: category !== 'frame', active };
  const specific =
    category === 'frame'
      ? {
          frame: {
            shape: 'rectangular', material: 'acetate', rim: 'full', gender: 'unisex',
            lens_width_mm: 52, bridge_mm: 18, temple_mm: 140, includes: [], warranty_months: null, ...frame,
          },
        }
      : { lens_type: 'spherical', replacement: 'monthly', pieces_per_box: 6 };
  return apiCall<ApiProduct>(session, 'POST', '/v1/admin/products', { ...base, ...specific, ...rest });
}

export const test = base.extend<{ e2eProducts: E2EProducts }, { adminSession: WorkerSession; adminApi: ApiSession; e2eCleanup: void }>({
  adminSession: [
    async ({}, use) => {
      const session: WorkerSession = {};
      await use(session);
      if (session.cookie) await apiLogout(session.cookie);
    },
    { scope: 'worker' },
  ],

  // Sesión de API del worker para crear y eliminar datos de prueba (login con `fetch`, fuera del trace).
  adminApi: [
    async ({}, use) => {
      const session = await apiSession();
      await use(session);
      await apiLogout(session.cookie);
    },
    { scope: 'worker' },
  ],

  // Red de seguridad: al terminar el worker elimina (borrado lógico) por la API todo producto `E2E-` que
  // haya quedado, aunque la limpieza de alguna prueba no lo haya hecho.
  e2eCleanup: [
    async ({ adminApi }, use) => {
      await use();
      const deleted = await deleteE2EProducts(adminApi);
      if (deleted.length) console.warn(`[e2e] Eliminados al final (seguían en la lista): ${deleted.join(' | ')}`);
    },
    { scope: 'worker', auto: true, timeout: 180_000 },
  ],

  e2eProducts: async ({ adminApi }, use) => {
    const ids = new Set<string>();
    const names = new Set<string>();
    const remove = async (name: string) => {
      names.delete(name);
      await deleteE2EProducts(adminApi, (p) => p.name === name);
    };
    await use({
      create: async (input) => {
        const p = await createProduct(adminApi, input);
        ids.add(p.id);
        return p;
      },
      track: (name) => {
        if (!name.startsWith('E2E-')) throw new Error(`Solo se limpian productos E2E- (recibido: ${name}).`);
        names.add(name);
      },
      remove,
    });
    for (const id of ids) await apiCall(adminApi, 'DELETE', `/v1/admin/products/${id}`);
    for (const name of [...names]) await remove(name);
  },

  context: async ({ context, adminSession }, use) => {
    let authenticated = false;

    if (adminSession.cookie) {
      await context.addCookies([adminSession.cookie]);
      // Comprueba la cookie heredada; si sirve, la respuesta ya deja la siguiente en el contexto.
      authenticated = (await retryUnavailable(() => context.request.post(AUTH_URL))).ok();
    }

    if (!authenticated) {
      await context.clearCookies({ name: REFRESH_COOKIE });
      await apiLogin(context);
    }

    // La página también refresca la sesión en cada carga; si la API responde 503 (límite de Supabase), se
    // reintenta igual que arriba en vez de terminar en /login. Supabase no rota el token en un 429.
    await context.route(AUTH_URL, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      await route.fulfill({ response: await retryUnavailable(() => route.fetch()) });
    });

    await use(context);
    // Un refresh en vuelo al terminar la prueba no debe fallarla ("route.fetch: Test ended").
    await context.unrouteAll({ behavior: 'ignoreErrors' });

    // Guarda la cookie vigente (la página pudo rotarla) para el siguiente test del worker.
    adminSession.cookie = (await context.cookies(AUTH_URL)).find((c) => c.name === REFRESH_COOKIE);
  },
});
