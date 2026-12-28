import type { Page, Route } from '@playwright/test';

// Galería de un producto simulada con estado: la API local no tiene almacenamiento (R2) y responde 503 al pedir la
// URL de subida, y registrar una imagen exige que el archivo exista en R2. Se atienden las cuatro operaciones de
// /v1/admin/products/{id}/images*, la URL prefirmada y la subida; ninguna llega a la API.

/** PNG de 1×1. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
export const png = (name: string, buffer = PNG) => ({ name, mimeType: 'image/png', buffer });

const HOST = 'https://r2.e2e-crud.invalid';
export type GalleryImage = { id: string; r2_key: string; url: string; position: number };
type Op = 'list' | 'uploadUrl' | 'put' | 'add' | 'order' | 'delete';
type Failure = { status: number; body?: Record<string, unknown> } | 'network';

// Firefox entrega los preflight a page.route: se responden aquí y no cuentan como llamadas.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE',
};
const preflight = (route: Route) => route.fulfill({ status: 204, headers: CORS });
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export async function mockGallery(page: Page, productId: string, count: number) {
  let next = 1;
  const make = (key: string): GalleryImage => {
    const id = uuid(next++);
    return { id, r2_key: key, url: `${HOST}/${key}`, position: 0 };
  };
  const state = {
    images: Array.from({ length: count }, (_, i) => make(`productos/${productId}/inicial-${i + 1}.png`)),
    calls: [] as { op: Op; body?: unknown; headers: Record<string, string> }[],
    /** Fallas por operación; se quedan hasta borrarlas. */
    fail: {} as Partial<Record<Op, Failure>>,
    count: (op: Op) => state.calls.filter((c) => c.op === op).length,
    last: (op: Op) => state.calls.filter((c) => c.op === op).at(-1),
  };
  const body = () => ({ items: state.images.map((img, position) => ({ ...img, position })) });

  /** Registra la llamada y, si la operación debe fallar, responde la falla. */
  const begin = async (route: Route, op: Op, payload?: unknown) => {
    state.calls.push({ op, body: payload, headers: route.request().headers() });
    const f = state.fail[op];
    if (!f) return true;
    if (f === 'network') await route.abort('failed');
    else await route.fulfill({ status: f.status, contentType: 'application/problem+json', body: f.body ? JSON.stringify(f.body) : '' });
    return false;
  };

  await page.route(`${HOST}/**`, async (route) => {
    const method = route.request().method();
    if (method === 'GET') return route.fulfill({ contentType: 'image/png', body: PNG });
    if (method === 'OPTIONS') return preflight(route);
    if (await begin(route, 'put')) await route.fulfill({ status: 200, headers: CORS });
  });

  await page.route((url) => url.pathname === '/v1/admin/uploads/image-url', async (route) => {
    if (route.request().method() === 'OPTIONS') return preflight(route);
    const payload = route.request().postDataJSON() as { content_type: string };
    if (!(await begin(route, 'uploadUrl', payload))) return;
    const key = `productos/${productId}/subida-${state.count('uploadUrl')}.png`;
    await route.fulfill({ json: { upload_url: `${HOST}/${key}?firma=ficticia`, r2_key: key } });
  });

  const base = `/v1/admin/products/${productId}/images`;
  await page.route((url) => url.pathname.startsWith(base), async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return preflight(route);
    const rest = new URL(req.url()).pathname.slice(base.length);
    if (req.method() === 'GET' && rest === '') {
      if (await begin(route, 'list')) await route.fulfill({ json: body() });
    } else if (req.method() === 'POST' && rest === '') {
      const payload = req.postDataJSON() as { r2_key: string };
      if (!(await begin(route, 'add', payload))) return;
      const img = make(payload.r2_key);
      state.images.push(img);
      await route.fulfill({ status: 201, json: { ...img, position: state.images.length - 1 } });
    } else if (req.method() === 'PUT' && rest === '/order') {
      const payload = req.postDataJSON() as { image_ids: string[] };
      if (!(await begin(route, 'order', payload))) return;
      state.images = payload.image_ids.map((id) => state.images.find((x) => x.id === id)!);
      await route.fulfill({ json: body() });
    } else if (req.method() === 'DELETE') {
      if (!(await begin(route, 'delete', rest.slice(1)))) return;
      state.images = state.images.filter((x) => x.id !== rest.slice(1));
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({ status: 500, body: `Sin simular: ${req.method()} ${rest}` });
    }
  });
  return state;
}

/** Llaves de las imágenes en el orden en que se ven. */
export const shownKeys = (page: Page) =>
  page.locator('main li img').evaluateAll((imgs) => imgs.map((i) => new URL((i as HTMLImageElement).src).pathname.split('/').pop()));
