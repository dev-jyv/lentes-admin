import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

// Variables de prueba en .env (ver .env.example); no sobrescriben las del entorno.
try {
  process.loadEnvFile('.env');
} catch {
  // Sin .env: se usan los valores por defecto y las variables del entorno.
}

// 4310: el origen que lentes-api local permite en CORS_ALLOWED_ORIGINS (4200 es de otro proyecto en esta máquina).
const baseURL = process.env.BASE_URL || 'http://localhost:4310';
const base = new URL(baseURL);
// Solo se levanta `ng serve` para un admin local; contra un admin desplegado (producción) nunca se arranca nada.
const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
const port = base.port || (base.protocol === 'https:' ? '443' : '80');

// Humo móvil: carga y navegación principales en un iPhone (WebKit), sin repetir toda la suite.
const MOBILE_SMOKE = [
  'listado-y-navegacion-contexto/carga-inicial-del-listado.spec.ts',
  'listado-y-navegacion-contexto/filtrar-por-categoria.spec.ts',
  'creacion/abrir-formulario-de-creacion.spec.ts',
  'creacion/crear-lente-de-contacto-camino-feliz.spec.ts',
  'edicion/abrir-edicion.spec.ts',
  // La tabla de pedidos es de escritorio (`md:table`); en teléfono la lista son filas tocables.
  'pedidos/lista-y-filtro/lista-movil-al-detalle.spec.ts',
  'pedidos/cambios-de-estado/pagado-preparando.spec.ts',
];

// Humo tras un deploy: proyecto propio, fuera de la suite completa de cada navegador. Rutas absolutas: un glob
// relativo (`smoke/**`) coincidiría con cualquier carpeta `smoke` de la ruta, p. ej. un worktree `.worktrees/smoke`.
const SMOKE_DIR = path.join(__dirname, 'tests', 'smoke');
const SMOKE = path.join(SMOKE_DIR, '**');

export default defineConfig({
  testDir: 'tests',
  // Todas las pruebas comparten la misma base de datos local: una a la vez.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'es-MX',
    timezoneId: 'America/Mexico_City',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // La sesión de administrador la pone cada test con el fixture de tests/fixtures.ts (login por la API).
  // No se usa storageState: lentes-api rota la cookie de refresh y una copia guardada caduca al primer uso.
  // chromium es el navegador de referencia (`--project=chromium`). firefox y webkit corren la suite completa;
  // mobile-safari (iPhone 13, WebKit) solo un humo de la vista móvil (barra de pestañas inferior); smoke, el humo
  // de solo lectura tras un deploy. Sin `--project` se corren todos, uno tras otro, contra la misma base. Ver specs/README.md.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: SMOKE },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: SMOKE },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: SMOKE },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 13'] },
      testMatch: MOBILE_SMOKE,
    },
    // Humo tras un deploy, de solo lectura (`pnpm test:e2e:smoke`, tests/smoke/run.mjs).
    { name: 'smoke', use: { ...devices['Desktop Chrome'] }, testMatch: path.join(SMOKE_DIR, '**', '*.spec.ts') },
  ],
  // Configuración e2e: environment.e2e.ts apunta a lentes-api local (http://localhost:8080). En el puerto de
  // BASE_URL; si ya hay un servidor ahí (otro worktree o una corrida anterior), se reutiliza.
  webServer: isLocal
    ? {
        // --host con el nombre de BASE_URL: con 127.0.0.1, `localhost` puede escuchar solo en ::1 (macOS).
        command: `pnpm exec ng serve --configuration e2e --host ${base.hostname.replace(/^\[|\]$/g, '')} --port ${port}`,
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      }
    : undefined,
});
