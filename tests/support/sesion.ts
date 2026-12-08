import { expect, type BrowserContext, type Cookie, type Page, type Route } from '@playwright/test';

// Helpers de las pruebas de sesión y permisos (plan specs/sesion-permisos.md).
//
// Login y logout reales van con `fetch` de Node (fuera del trace), igual que tests/fixtures.ts. Las pruebas
// que entran por el formulario escriben `REAL_PASSWORD_PLACEHOLDER` y `realAuthWithRetry` la cambia por la
// contraseña real en la red: el trace, el video y la instantánea de error nunca la ven.

export const API_URL = (process.env.API_URL || 'http://localhost:8080').replace(/\/$/, '');
export const REFRESH_COOKIE = 'lentes_rt';
export const REFRESH_URL = `${API_URL}/v1/auth/refresh`;

export function credentials(): { email: string; password: string } {
  const email = process.env.APP_USER;
  const password = process.env.APP_PASSWORD;
  if (!email || !password) throw new Error('Faltan APP_USER y APP_PASSWORD en .env (ver .env.example).');
  return { email, password };
}

// /v1/auth/* va con credenciales: CORS con el origen exacto y allow-credentials.
export function authCors(route: Route): Record<string, string> {
  return {
    'access-control-allow-origin': route.request().headers()['origin'] ?? new URL(process.env.BASE_URL || 'http://localhost:4200').origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
}

// Resto de la API (Bearer, sin cookies): basta `*`.
export const API_CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

export function problem(status: number, title: string, detail: string) {
  return { status, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title, status, detail }) };
}

// JWT sin firma válida con `app_metadata.role`. El admin no lo decodifica (toma `role` del cuerpo de la
// sesión que arma la API), pero así la respuesta simulada se parece a la real.
export function fakeJwt(role: string, email = 'e2e-auth-cliente@example.com'): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-00000000a0e2', email, role: 'authenticated', app_metadata: { role }, exp: now + 3600, iat: now })}.firma-invalida`;
}

/** Cuerpo de `AuthSession` (POST /v1/auth/login y /refresh) para una cuenta con ese rol. */
export function fakeSession(role: string, email = 'e2e-auth-cliente@example.com') {
  return { access_token: fakeJwt(role, email), expires_in: 3600, email, role };
}

/**
 * Atiende POST de /v1/auth/{login|refresh} con una sesión de cuenta `role` (sin tocar la API real).
 * Devuelve cuántos POST atendió.
 */
export async function mockAuthSession(page: Page, path: 'login' | 'refresh', role: string): Promise<{ count: () => number }> {
  let count = 0;
  await page.route(`${API_URL}/v1/auth/${path}`, async (route: Route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors(route) });
    if (method !== 'POST') return route.continue();
    count++;
    return route.fulfill({ status: 200, headers: authCors(route), contentType: 'application/json', body: JSON.stringify(fakeSession(role)) });
  });
  return { count: () => count };
}

// lentes-api responde 503 cuando Supabase limita la tasa (login y refresh); con otras suites corriendo pasa.
// Se reintenta en la red (como el refresh en tests/fixtures.ts) para que un 503 no se lea como "credenciales
// incorrectas" ni como sesión perdida. Con prisa por la tasa, la espera total llega a ~1 min.
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 30_000];

/**
 * Contraseña que se escribe en el formulario cuando la prueba quiere un login REAL. La contraseña real nunca
 * entra a la página (el trace, el video y la instantánea de error guardan los valores de los campos): el
 * handler de red la cambia por la de `.env` en el cuerpo del POST, fuera del navegador.
 */
export const REAL_PASSWORD_PLACEHOLDER = 'E2E-AUTH-usar-contrasena-de-env';

/** Reintenta en 503 los POST de /v1/auth/login y /v1/auth/refresh; en el login pone la contraseña real. */
export async function realAuthWithRetry(page: Page): Promise<void> {
  for (const path of ['login', 'refresh'] as const) {
    await page.route(`${API_URL}/v1/auth/${path}`, async (route: Route) => {
      const request = route.request();
      if (request.method() !== 'POST') return route.continue();
      let postData = request.postData() ?? undefined;
      if (path === 'login' && postData) {
        const body = JSON.parse(postData) as { email: string; password: string };
        if (body.password === REAL_PASSWORD_PLACEHOLDER) postData = JSON.stringify({ ...body, password: credentials().password });
      }
      let response = await route.fetch({ postData });
      for (const delay of RETRY_DELAYS_MS) {
        if (response.status() !== 503) break;
        await new Promise((resolve) => setTimeout(resolve, delay));
        response = await route.fetch({ postData });
      }
      await route.fulfill({ response });
    });
  }
}

/** Abre una ruta del panel con sesión y espera su H1 (la renovación puede tardar si Supabase limita la tasa). */
export async function gotoSignedIn(page: Page, path: string, heading: string): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible({ timeout: 90_000 });
}

/** Escribe credenciales en el formulario de /login y pulsa "Entrar". */
export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Correo' }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/** Cookie de refresh vigente del contexto (la que el navegador mandaría a /v1/auth/*). */
export async function refreshCookie(context: BrowserContext): Promise<Cookie | undefined> {
  return (await context.cookies(REFRESH_URL)).find((c) => c.name === REFRESH_COOKIE);
}

// `fetch` de Node que reintenta los 503 (tasa de Supabase).
async function fetchRetry(url: string, init: RequestInit): Promise<Response> {
  let res = await fetch(url, init);
  for (const delay of RETRY_DELAYS_MS) {
    if (res.status !== 503) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    res = await fetch(url, init);
  }
  return res;
}

const cookieValueFrom = (res: Response) =>
  res.headers.getSetCookie().find((c) => c.startsWith(`${REFRESH_COOKIE}=`))?.split(';')[0].slice(REFRESH_COOKIE.length + 1);

/** POST /v1/auth/refresh con esa cookie desde Node (fuera del trace). Solo el estado HTTP. */
export async function refreshStatus(cookieValue: string): Promise<number> {
  const res = await fetchRetry(REFRESH_URL, { method: 'POST', headers: { cookie: `${REFRESH_COOKIE}=${cookieValue}` } });
  return res.status;
}

/**
 * Login real por la API con `fetch` (fuera del trace) y logout: devuelve una cookie de refresh REVOCADA,
 * lista para ponerla en un contexto. El logout de lentes-api responde 204 aunque Supabase no haya revocado
 * (p. ej. por la tasa); por eso se comprueba con un refresh y, si todavía sirve, se repite con la nueva.
 */
export async function revokedRefreshCookie(): Promise<Cookie> {
  const { email, password } = credentials();
  const res = await fetchRetry(`${API_URL}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login E2E por la API falló: HTTP ${res.status}`);
  let value = cookieValueFrom(res);
  for (let attempt = 0; value && attempt < 5; attempt++) {
    await fetch(`${API_URL}/v1/auth/logout`, { method: 'POST', headers: { cookie: `${REFRESH_COOKIE}=${value}` } });
    const check = await fetchRetry(REFRESH_URL, { method: 'POST', headers: { cookie: `${REFRESH_COOKIE}=${value}` } });
    if (check.status === 401) break;
    // Seguía viva (y el refresh la rotó): se revoca la nueva.
    value = cookieValueFrom(check) ?? value;
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
  if (!value) throw new Error('El login E2E no devolvió la cookie de refresh.');
  return {
    name: REFRESH_COOKIE,
    value,
    domain: new URL(API_URL).hostname,
    path: '/v1/auth',
    expires: Math.floor(Date.now() / 1000) + 3600,
    httpOnly: true,
    secure: true,
    sameSite: 'None',
  };
}
