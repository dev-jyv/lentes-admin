import { test as base, expect, type Page } from '../fixtures';

export * from '../fixtures';

// Datos de prueba de Inventario y Variantes (plan specs/recetas-inventario.md).
//
// Cada prueba crea por la API un producto ACTIVO `E2E-OPS-…` (la lista de stock bajo solo incluye variantes
// activas de productos activos) con sus variantes `E2E-OPS-…`, y al terminar elimina variantes y producto. Así
// no se mueve la existencia de ningún producto del seed ni de otro agente.
//
// `e2eCleanup` se redefine: el de tests/fixtures.ts borra al final TODO producto `E2E-`, también los de otros
// agentes que comparten la base. Aquí solo se borran los `E2E-OPS-`.

const API_URL = (process.env.API_URL || 'http://localhost:8080').replace(/\/$/, '');
const PREFIX = 'E2E-OPS-';

type Session = { token: string };

/** Llamada a la API de administrador con `fetch` de Node (fuera del trace). */
async function api<T>(session: Session, method: string, path: string, body?: unknown): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { authorization: `Bearer ${session.token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
}

async function must<T>(session: Session, method: string, path: string, body?: unknown): Promise<T> {
  const res = await api<T>(session, method, path, body);
  if (res.status >= 400) throw new Error(`E2E ${method} ${path} falló: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export type OpsProduct = { id: string; name: string; slug: string; brand: { id: string; name: string } };
export type OpsVariant = { id: string; sku: string; stock: number; reserved: number; on_demand: boolean; product_id: string };
export type OpsAdjustment = { id: string; delta: number; reason: string; note: string | null; stock_after: number; actor_email: string };

export type OpsData = {
  /** Producto activo `E2E-OPS-<label> <sello>` (lente de contacto esférico). */
  product(label?: string): Promise<OpsProduct>;
  /** Variante `E2E-OPS-<sello>-<n>` activa del producto, con la existencia indicada. */
  variant(product: OpsProduct, input?: { stock?: number; on_demand?: boolean }): Promise<OpsVariant>;
  /** Elimina ya la variante (borrado lógico), como lo haría otra persona desde otra pestaña. */
  deleteVariant(id: string): Promise<void>;
  /** Variante según la API (404 → null). */
  getVariant(id: string): Promise<OpsVariant | null>;
  /** Historial de ajustes según la API, el más reciente primero. */
  history(id: string): Promise<OpsAdjustment[]>;
};

let seq = 0;
const stamp = () => `${Date.now()}-${++seq}`;

export const test = base.extend<{ ops: OpsData }, { e2eCleanup: void }>({
  e2eCleanup: [
    async ({ adminApi }, use) => {
      await use();
      const leftovers: string[] = [];
      let cursor: string | null = null;
      do {
        const q: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
        const page = await must<{ items: { id: string; name: string }[]; next_cursor?: string | null }>(
          adminApi, 'GET', `/v1/admin/products?limit=100${q}`,
        );
        for (const p of page.items) if (p.name.startsWith(PREFIX)) leftovers.push(p.id);
        cursor = page.next_cursor ?? null;
      } while (cursor);
      for (const id of leftovers) await api(adminApi, 'DELETE', `/v1/admin/products/${id}`);
      if (leftovers.length) console.warn(`[e2e-ops] Eliminados al final (seguían en la lista): ${leftovers.length}`);
    },
    { scope: 'worker', auto: true, timeout: 180_000 },
  ],

  ops: async ({ adminApi, e2eProducts }, use) => {
    const variants: string[] = [];
    await use({
      product: async (label = 'Inventario') => {
        const s = stamp();
        const p = await e2eProducts.create({ label: `OPS-${label}`, slug: `e2e-ops-${label.toLowerCase()}-${s}`, active: true });
        return p as OpsProduct;
      },
      variant: async (product, { stock = 0, on_demand = false } = {}) => {
        // La graduación no se puede repetir dentro del producto (variants_params_live): una esfera distinta por variante.
        const n = ++seq;
        const v = await must<OpsVariant>(adminApi, 'POST', '/v1/admin/variants', {
          product_id: product.id,
          sku: `${PREFIX}${Date.now()}-${n}`,
          sphere: -0.25 * ((n % 80) + 1),
          base_curve: 8.6,
          diameter: 14.2,
          price_cents: 10000,
          stock: on_demand ? 0 : stock,
          on_demand,
          active: true,
        });
        variants.push(v.id);
        return v;
      },
      deleteVariant: async (id) => {
        const res = await api(adminApi, 'DELETE', `/v1/admin/variants/${id}`);
        if (res.status >= 400 && res.status !== 404) throw new Error(`E2E DELETE variante falló: HTTP ${res.status}`);
      },
      getVariant: async (id) => {
        const res = await api<OpsVariant>(adminApi, 'GET', `/v1/admin/variants/${id}`);
        return res.status === 404 ? null : res.body;
      },
      history: async (id) => (await must<{ items: OpsAdjustment[] }>(adminApi, 'GET', `/v1/admin/variants/${id}/stock-adjustments`)).items,
    });
    // Variantes primero (tras eliminar el producto ya no se pueden eliminar); 404 = ya no existe.
    for (const id of variants) await api(adminApi, 'DELETE', `/v1/admin/variants/${id}`);
    // El producto lo elimina e2eProducts.
  },
});

// ---- Pantallas ----

/**
 * Abre /inventario (solo si no está ya ahí: cada carga refresca la sesión) y, si se indica, cambia el umbral y
 * espera la lista de ese umbral. Espera también la carga inicial (umbral 5): si llegara después, pisaría la nueva.
 */
export async function gotoInventario(page: Page, threshold?: number): Promise<void> {
  if (!/\/inventario$/.test(new URL(page.url() === 'about:blank' ? 'http://x/' : page.url()).pathname)) {
    const initial = page.waitForResponse((r) => r.url().includes('/v1/admin/inventory/low-stock?threshold=5'), { timeout: 45_000 });
    await page.goto('/inventario');
    await expect(page.getByRole('heading', { level: 1, name: 'Inventario' })).toBeVisible({ timeout: 45_000 });
    await initial;
  }
  if (threshold !== undefined) {
    const loaded = page.waitForResponse((r) => r.url().includes(`/v1/admin/inventory/low-stock?threshold=${threshold}`) && r.ok());
    await page.getByRole('spinbutton', { name: 'Umbral' }).fill(String(threshold));
    await page.getByRole('spinbutton', { name: 'Umbral' }).press('Enter');
    await page.getByRole('spinbutton', { name: 'Umbral' }).blur();
    await loaded;
  }
}

/** Fila de la tabla de Inventario de una variante (por su SKU). */
export function stockRow(page: Page, sku: string) {
  return page.locator('tbody tr').filter({ has: page.getByRole('cell', { name: sku, exact: true }) });
}

/** Panel de ajuste de existencia (región con el título "Ajustar existencia · SKU"). */
export function adjustPanel(page: Page, sku: string) {
  return page.getByRole('region', { name: new RegExp(`^Ajustar existencia · ${escapeRe(sku)}`) });
}

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Llena y envía el formulario del panel de ajuste. */
export async function registerAdjustment(
  panel: ReturnType<typeof adjustPanel>,
  { quantity, reason, note }: { quantity?: string; reason?: string; note?: string },
): Promise<void> {
  if (quantity !== undefined) await panel.getByRole('spinbutton', { name: 'Cantidad (+ suma, − resta)' }).fill(quantity);
  if (reason !== undefined) await panel.getByRole('combobox', { name: 'Motivo' }).selectOption({ label: reason });
  if (note !== undefined) await panel.getByRole('textbox', { name: /^Nota/ }).fill(note);
  await panel.getByRole('button', { name: 'Registrar ajuste' }).click();
}
