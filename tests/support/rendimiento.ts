import type { Page } from '@playwright/test';

// Ayudas de las pruebas de rendimiento (tests/rendimiento/). Solo leen de la API: nada que limpiar.

const API_URL = (process.env.API_URL || 'http://localhost:8080').replace(/\/$/, '');

type Variant = { id: string; sku: string; active: boolean; [key: string]: unknown };
export type LargeProduct = { id: string; name: string; variants: Variant[] };

async function get<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`GET ${path} falló: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** El producto con más variantes (el catálogo grande tiene uno con cientos), con sus variantes. */
export async function largestProduct(token: string): Promise<LargeProduct | null> {
  const products: { id: string; name: string }[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
    const page = await get<{ items: { id: string; name: string }[]; next_cursor?: string | null }>(token, `/v1/admin/products?limit=100${query}`);
    products.push(...page.items);
    cursor = page.next_cursor ?? null;
  } while (cursor);
  let best: LargeProduct | null = null;
  for (const p of products) {
    const { items } = await get<{ items: Variant[] }>(token, `/v1/admin/variants?product_id=${p.id}`);
    if (!best || items.length > best.variants.length) best = { id: p.id, name: p.name, variants: items };
  }
  return best;
}

/** Registra las tareas largas (> 50 ms) del hilo principal desde que carga la página. */
export async function observeLongTasks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __longTasks: { start: number; duration: number }[] };
    w.__longTasks = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__longTasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  });
}

/** Ahora, en el reloj de la página (para medir tareas largas a partir de un momento). */
export const pageNow = (page: Page) => page.evaluate(() => performance.now());

/** La tarea larga más larga (ms) desde `since`; 0 si no hubo. */
export async function longestTaskSince(page: Page, since = 0): Promise<number> {
  return page.evaluate((s) => {
    const tasks = (window as unknown as { __longTasks: { start: number; duration: number }[] }).__longTasks;
    return Math.round(Math.max(0, ...tasks.filter((t) => t.start >= s).map((t) => t.duration)));
  }, since);
}

/** Elementos del DOM de la página. */
export const domNodes = (page: Page) => page.evaluate(() => document.getElementsByTagName('*').length);
