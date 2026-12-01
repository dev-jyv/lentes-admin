import { test as base, expect, type APIRequestContext, type Browser, type Cookie, type Page } from '@playwright/test';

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

// Sin API_URL: la API de producción si BASE_URL es el admin desplegado; si no, lentes-api local.
const PROD_API_URL = 'https://lentes-api-production.up.railway.app';
const API_URL = (
  process.env.API_URL || (process.env.BASE_URL?.includes('workers.dev') ? PROD_API_URL : 'http://localhost:8080')
).replace(/\/$/, '');
const REFRESH_COOKIE = 'lentes_rt';
const AUTH_URL = `${API_URL}/v1/auth/refresh`;

type WorkerSession = { cookie?: Cookie };

async function apiLogin(request: APIRequestContext): Promise<void> {
  const email = process.env.APP_USER;
  const password = process.env.APP_PASSWORD;
  if (!email || !password) throw new Error('Faltan APP_USER y APP_PASSWORD en .env (ver .env.example).');
  const res = await request.post(`${API_URL}/v1/auth/login`, { data: { email, password } });
  if (!res.ok()) throw new Error(`Login E2E por la API falló: HTTP ${res.status()}`);
}

// Abre /productos y espera filas reales. La tabla pinta primero el estado vacío ("Aún no hay
// productos.") antes de que llegue la lista; contar o buscar filas en ese momento da 0. Úsalo en vez de
// `page.goto('/productos')`, también en los `finally` de limpieza. No sirve si el test simula que la
// lista falla o viene vacía.
export async function gotoProductos(page: Page): Promise<void> {
  await page.goto('/productos');
  await expect(page.getByRole('button', { name: 'Editar' }).first()).toBeVisible({ timeout: 20_000 });
}

// Red de seguridad: los productos no se pueden borrar y BASE_URL puede ser producción. Al terminar
// el worker, retira (active=false) por la UI todo producto `E2E-` que haya quedado activo, aunque el
// `finally` de algún test no lo haya hecho.
async function retireActiveE2EProducts(browser: Browser, baseURL: string): Promise<string[]> {
  const context = await browser.newContext({ baseURL });
  const retired: string[] = [];
  try {
    await apiLogin(context.request);
    const page = await context.newPage();
    await page.goto('/productos');
    // La tabla pinta primero el estado vacío: espera filas reales antes de buscar.
    await expect(page.getByRole('button', { name: 'Editar' }).first()).toBeVisible({ timeout: 20_000 });
    const activeE2E = () =>
      page
        .locator('tbody tr')
        .filter({ hasText: /^\s*E2E-/ })
        .filter({ has: page.getByRole('cell', { name: 'Activo', exact: true }) });

    for (let guard = 0; guard < 50 && (await activeE2E().count()) > 0; guard++) {
      const row = activeE2E().first();
      const name = (await row.locator('td').first().innerText()).trim();
      await row.getByRole('button', { name: 'Editar' }).click();
      const form = page.getByRole('region', { name: 'Editar producto' });
      await form.getByRole('checkbox', { name: 'Activo (visible en la tienda)' }).uncheck();
      await form.getByRole('button', { name: 'Guardar' }).click();
      await expect(form).toBeHidden({ timeout: 15_000 });
      retired.push(name);
    }
  } finally {
    await context.close();
  }
  return retired;
}

export const test = base.extend<object, { adminSession: WorkerSession; e2eCleanup: void }>({
  adminSession: [
    async ({}, use) => {
      await use({});
    },
    { scope: 'worker' },
  ],

  e2eCleanup: [
    async ({ browser }, use, workerInfo) => {
      await use();
      const baseURL = workerInfo.project.use.baseURL;
      if (!baseURL) return;
      const retired = await retireActiveE2EProducts(browser, baseURL);
      if (retired.length) console.warn(`[e2e] Retirados al final (seguían activos): ${retired.join(' | ')}`);
    },
    { scope: 'worker', auto: true, timeout: 180_000 },
  ],

  context: async ({ context, adminSession }, use) => {
    let authenticated = false;

    if (adminSession.cookie) {
      await context.addCookies([adminSession.cookie]);
      // Comprueba la cookie heredada; si sirve, la respuesta ya deja la siguiente en el contexto.
      authenticated = (await context.request.post(AUTH_URL)).ok();
    }

    if (!authenticated) {
      await context.clearCookies({ name: REFRESH_COOKIE });
      await apiLogin(context.request);
    }

    await use(context);

    // Guarda la cookie vigente (la página pudo rotarla) para el siguiente test del worker.
    adminSession.cookie = (await context.cookies(AUTH_URL)).find((c) => c.name === REFRESH_COOKIE);
  },
});
