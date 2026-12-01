import { defineConfig, devices } from '@playwright/test';

// Variables de prueba en .env (ver .env.example); no sobrescriben las del entorno.
try {
  process.loadEnvFile('.env');
} catch {
  // Sin .env: se usan los valores por defecto y las variables del entorno.
}

// 4200: el origen que lentes-api local ya permite en CORS_ALLOWED_ORIGINS.
const baseURL = process.env.BASE_URL || 'http://localhost:4200';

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
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Configuración e2e: environment.e2e.ts apunta a lentes-api local (http://localhost:8080).
    command: 'pnpm exec ng serve --configuration e2e --port 4200',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
