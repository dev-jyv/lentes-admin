// Humo con sesión: cada pantalla principal carga con su H1, el título de la marca y sin errores.
// Solo lectura y seguro contra producción: cualquier escritura a la API que no sea de sesión se aborta.
import { test as e2e, expect } from '../fixtures';
import { watchPageErrors } from './errores';

const API = /\/v1\//;
const SESSION_PATHS = ['/v1/auth/login', '/v1/auth/refresh', '/v1/auth/logout'];

const test = e2e.extend({
  // Sin la limpieza automática de productos `E2E-` de tests/fixtures.ts: borraría (lógicamente) en la API, por
  // `fetch` de Node, los productos que otra corrida esté usando.
  e2eCleanup: async ({}, use) => use(),
  // Red de seguridad para todas las páginas del contexto: en el humo solo se lee. Login, refresh y logout pasan al
  // handler de sesión de tests/fixtures.ts; cualquier otra llamada a la API que no sea GET, HEAD u OPTIONS se aborta.
  context: async ({ context }, use) => {
    await context.route(API, (route) => {
      const { pathname } = new URL(route.request().url());
      const method = route.request().method();
      if (['GET', 'HEAD', 'OPTIONS'].includes(method) || SESSION_PATHS.includes(pathname)) return route.fallback();
      return route.abort('blockedbyclient');
    });
    await use(context);
  },
});

const PANTALLAS = [
  { path: '/', h1: 'Resumen', title: 'Resumen' },
  { path: '/pedidos', h1: 'Pedidos', title: 'Pedidos' },
  { path: '/recetas', h1: 'Recetas', title: 'Recetas' },
  { path: '/productos', h1: 'Productos', title: 'Productos' },
  { path: '/inventario', h1: 'Inventario', title: 'Inventario' },
  { path: '/reportes', h1: 'Reportes', title: 'Reportes' },
  { path: '/marcas', h1: 'Marcas', title: 'Marcas' },
  { path: '/catalogos', h1: 'Catálogos', title: 'Catálogos' },
  { path: '/micas', h1: 'Micas', title: 'Micas' },
  { path: '/home', h1: 'Home', title: 'Home' },
];

// Sin trace (grabaría el access token de admin de /v1/auth/refresh), ni video ni capturas (datos de clientes).
// `pnpm test:e2e:smoke` además borra test-results/smoke al terminar (error-context.md lleva un snapshot de la página).
test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test.describe('Humo · pantallas con sesión', () => {
  for (const { path, h1, title } of PANTALLAS) {
    test(`${h1} (${path}) carga sin errores`, async ({ page }) => {
      const errors = watchPageErrors(page);

      // Llamadas a la API en curso, para saber cuándo terminó de cargar la pantalla.
      let inFlight = 0;
      let lastApiActivity = Date.now();
      const settled = (url: string) => {
        if (!API.test(url)) return;
        inFlight--;
        lastApiActivity = Date.now();
      };
      page.on('request', (r) => {
        if (!API.test(r.url())) return;
        inFlight++;
        lastApiActivity = Date.now();
      });
      page.on('requestfinished', (r) => settled(r.url()));
      page.on('requestfailed', (r) => settled(r.url()));

      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: h1, exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(page).toHaveTitle(`${title} · Blinka Admin`);
      await expect(page.getByRole('link', { name: 'Blinka admin, inicio' }).first()).toBeAttached();
      // La pantalla terminó de cargar sus datos: sin llamadas a la API en curso durante 1 s.
      await expect
        .poll(() => inFlight === 0 && Date.now() - lastApiActivity >= 1_000, { timeout: 30_000, intervals: [250] })
        .toBe(true);

      await expect(page.locator('.alert-error')).toHaveCount(0);
      // Sin `toContainText` sobre body: su mensaje de error volcaría al reporte el texto de la página (datos de clientes).
      expect(/\bpupila\b/i.test(await page.locator('body').innerText()), 'la marca vieja "Pupila" aparece en la página').toBe(false);
      expect(errors).toEqual([]);
    });
  }
});
