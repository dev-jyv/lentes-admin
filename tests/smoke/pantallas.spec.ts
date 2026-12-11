// Humo con sesión: cada pantalla principal carga con su H1, el título de la marca y sin errores.
// Solo lectura y seguro contra producción: cualquier escritura a la API que no sea de sesión se aborta.
import { test as e2e, expect } from '../fixtures';

// Sin la limpieza automática de productos `E2E-` de tests/fixtures.ts: borraría (lógicamente) en la API, por `fetch`
// de Node fuera de page.route, los productos que otra corrida esté usando.
const test = e2e.extend({
  e2eCleanup: async ({}, use) => use(),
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
test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const API = /\/v1\//;
// Errores de consola por recursos fallidos: ya se cuentan, con método y URL, en `response` y `requestfailed`.
const RESOURCE_ERROR = /^Failed to load resource/;

test.describe('Humo · pantallas con sesión', () => {
  test.beforeEach(async ({ page }) => {
    // Red de seguridad: en el humo solo se lee. Login, refresh y logout sí pasan (van al handler del contexto).
    await page.route(API, (route) => {
      const { pathname } = new URL(route.request().url());
      const method = route.request().method();
      if (['GET', 'HEAD', 'OPTIONS'].includes(method) || pathname.startsWith('/v1/auth/')) return route.fallback();
      return route.abort('blockedbyclient');
    });
  });

  for (const { path, h1, title } of PANTALLAS) {
    test(`${h1} (${path}) carga sin errores`, async ({ page }) => {
      const errors: string[] = [];
      // Excepciones sin capturar y las que el ErrorHandler de Angular solo manda a console.error.
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !RESOURCE_ERROR.test(m.text())) errors.push(`console: ${m.text()}`);
      });

      // Llamadas a la API: las que fallan (4xx/5xx, CORS, red, escrituras bloqueadas) y cuántas siguen en curso.
      let inFlight = 0;
      let lastApiActivity = Date.now();
      const settled = () => {
        inFlight--;
        lastApiActivity = Date.now();
      };
      page.on('request', (r) => {
        if (!API.test(r.url())) return;
        inFlight++;
        lastApiActivity = Date.now();
      });
      page.on('requestfinished', (r) => API.test(r.url()) && settled());
      page.on('requestfailed', (r) => {
        if (!API.test(r.url())) return;
        settled();
        errors.push(`${r.method()} ${r.url()} → ${r.failure()?.errorText}`);
      });
      page.on('response', (r) => {
        if (API.test(r.url()) && r.status() >= 400) errors.push(`${r.request().method()} ${r.url()} → ${r.status()}`);
      });

      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: h1, exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(page).toHaveTitle(`${title} · Blinka Admin`);
      await expect(page.getByRole('link', { name: 'Blinka admin, inicio' }).first()).toBeAttached();
      // La pantalla terminó de cargar sus datos: sin llamadas a la API en curso durante 1 s.
      await expect
        .poll(() => inFlight === 0 && Date.now() - lastApiActivity >= 1_000, { timeout: 30_000, intervals: [250] })
        .toBe(true);

      await expect(page.locator('.alert-error')).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(/\bpupila\b/i);
      expect(errors).toEqual([]);
    });
  }
});
