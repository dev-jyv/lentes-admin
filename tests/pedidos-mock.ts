import type { Page, Route } from '@playwright/test';
import type { AdminOrder, AdminOrderSummary, OrderStatus } from '../src/app/api/generated/model';

// API de pedidos simulada para las pruebas de Pedidos (plan specs/pedidos.md).
//
// BASE_URL puede ser PRODUCCIÓN: ninguna petición a /v1/admin/orders* debe llegar a la API real (datos de
// clientes reales y cambios de estado irreversibles). `mockOrders` atiende TODAS esas peticiones con los
// pedidos ficticios P1–P10; lo que no sepa atender responde 500 y queda en `unexpected` para que el test falle.
// Instálalo ANTES de `page.goto('/pedidos...')`.
//
// OJO: además de la página, el menú (core/attention.ts) pide `GET /v1/admin/orders?status=paid&limit=50` en cada
// navegación (como mucho cada 30 s) para el contador de "por preparar". Esa petición es idéntica a la del filtro
// "Pagado" y también pasa por `list`. No cuentes las peticiones de lista con un número exacto: usa
// `mock.lists()` y comprueba que exista la que esperas (p. ej. `.some(...)`).

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, PATCH, OPTIONS',
};

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const address: AdminOrder['shipping_address'] = {
  recipient: 'Persona Ficticia',
  street: 'Calle Falsa',
  ext_number: '123',
  int_number: null,
  neighborhood: 'Colonia Demo',
  city: 'Ciudad Demo',
  state: 'CDMX',
  postal_code: '00000',
  phone: '5500000000',
};

const contactLens: AdminOrder['items'][number] = {
  category: 'contact_lens',
  sku: 'E2E-SKU-1',
  product_name: 'Acuvue Oasys',
  brand_name: 'Johnson',
  eye: 'right',
  quantity: 2,
  unit_price_cents: 55000,
  description: 'Esf -2.00 · CB 8.6 · Diám 14.2',
  color: null,
  lens_package_name: null,
  vision_type: null,
  lens_treatment: null,
  treatment_price_cents: null,
};

function order(n: number, status: OrderStatus, extra: Partial<AdminOrder> = {}): AdminOrder {
  const paid = status !== 'pending_payment' && status !== 'expired';
  const withTracking = status === 'shipped' || status === 'delivered';
  return {
    id: id(n),
    number: n,
    status,
    total_cents: 120000,
    subtotal_cents: 110000,
    shipping_cents: 10000,
    discount_cents: 0,
    customer_email: 'cliente.ficticio@example.com',
    created_at: '2026-11-20T16:00:00Z',
    paid_at: paid ? '2026-11-20T16:05:00Z' : null,
    items: [contactLens],
    shipping_address: address,
    prescription_id: null,
    mp_payment_id: paid ? `E2E-MP-${n}` : null,
    tracking_carrier: withTracking ? 'DHL' : null,
    tracking_number: withTracking ? 'E2E-GUIA-001' : null,
    shipped_at: withTracking ? '2026-11-22T18:00:00Z' : null,
    glasses_prescription_id: null,
    glasses_prescription_status: null,
    pd_mm: null,
    refund_required: false,
    prescription_file_url: null,
    glasses_prescription_file_url: null,
    lab_blockers: [],
    ...extra,
  } as AdminOrder;
}

/** Pedidos ficticios del plan (sección "Datos ficticios comunes"). */
export const P = {
  P1: order(101, 'pending_payment'),
  P2: order(102, 'paid'),
  P3: order(103, 'preparing'),
  P4: order(104, 'shipped'),
  P5: order(105, 'delivered'),
  P6: order(106, 'cancelled'),
  P7: order(107, 'refunded'),
  P8: order(108, 'expired'),
  P9: order(109, 'paid', {
    total_cents: 255000,
    subtotal_cents: 250000,
    shipping_cents: 10000,
    discount_cents: 5000,
    items: [
      {
        ...contactLens,
        category: 'frame',
        sku: 'E2E-SKU-ARMAZON',
        product_name: 'Armazón Demo',
        brand_name: 'Marca Demo',
        eye: 'both',
        quantity: 1,
        unit_price_cents: 220000,
        description: 'Negro · 52-18-140',
        lens_package_name: 'Paquete Demo',
        vision_type: 'single_vision',
        lens_treatment: { name: 'Antirreflejo', slug: 'antirreflejo' },
        treatment_price_cents: 30000,
      },
    ],
    glasses_prescription_id: id(9001),
    glasses_prescription_status: 'pending',
    lab_blockers: ['Falta receta de armazones aprobada', 'Falta distancia pupilar'],
  }),
  P10: order(110, 'paid', {
    glasses_prescription_id: id(9002),
    glasses_prescription_status: 'rejected',
    refund_required: true,
  }),
} satisfies Record<string, AdminOrder>;

export const folio = (o: Pick<AdminOrder, 'number'>) => `LC-${String(o.number).padStart(6, '0')}`;

export function summary(o: AdminOrder): AdminOrderSummary {
  const { id, number, status, total_cents, customer_email, created_at, paid_at } = o;
  return { id, number, status, total_cents, customer_email, created_at, paid_at };
}

export type MockReply = { status: number; body?: unknown; problem?: boolean } | 'abort';

export const problem = (status: number, title: string, detail?: string): MockReply => ({
  status,
  problem: true,
  body: { type: 'about:blank', title, status, ...(detail ? { detail } : {}) },
});

export interface OrdersCall {
  method: string;
  url: URL;
  body: unknown;
}

export interface OrdersMockOptions {
  /** Pedidos que conoce la simulación (por defecto P1–P10). */
  orders?: AdminOrder[];
  /** Respuesta de la lista; por defecto filtra `orders` por `status`, sin paginar. */
  list?: (params: URLSearchParams) => MockReply | Promise<MockReply>;
  /** Respuesta del detalle; por defecto busca en `orders` o 404. */
  detail?: (orderId: string) => MockReply | Promise<MockReply>;
  /** Respuesta del PATCH; por defecto aplica el estado/guía al pedido y responde 200. */
  patch?: (orderId: string, body: Record<string, unknown>) => MockReply | Promise<MockReply>;
}

export interface OrdersMock {
  /** Peticiones atendidas (sin OPTIONS), en orden. */
  calls: OrdersCall[];
  /** Peticiones que la simulación no supo atender (el test debe esperar `[]`). */
  unexpected: string[];
  patches: () => OrdersCall[];
  /** GET de la lista (incluye la del contador del menú; ver la nota de arriba). */
  lists: () => OrdersCall[];
}

async function reply(route: Route, r: MockReply) {
  if (r === 'abort') return route.abort('failed');
  return route.fulfill({
    status: r.status,
    headers: CORS,
    contentType: r.problem ? 'application/problem+json' : 'application/json',
    body: r.body === undefined ? '' : JSON.stringify(r.body),
  });
}

export async function mockOrders(page: Page, options: OrdersMockOptions = {}): Promise<OrdersMock> {
  const known = new Map((options.orders ?? Object.values(P)).map((o) => [o.id, structuredClone(o)]));
  const mock: OrdersMock = {
    calls: [],
    unexpected: [],
    patches: () => mock.calls.filter((c) => c.method === 'PATCH'),
    lists: () => mock.calls.filter((c) => c.method === 'GET' && /\/v1\/admin\/orders$/.test(c.url.pathname)),
  };

  const defaultList = (params: URLSearchParams): MockReply => {
    const status = params.get('status');
    const items = [...known.values()].filter((o) => !status || o.status === status).map(summary);
    return { status: 200, body: { items, next_cursor: null } };
  };
  const defaultDetail = (orderId: string): MockReply => {
    const o = known.get(orderId);
    return o ? { status: 200, body: o } : problem(404, 'Not Found', 'Pedido no encontrado.');
  };
  const defaultPatch = (orderId: string, body: Record<string, unknown>): MockReply => {
    const o = known.get(orderId);
    if (!o) return problem(404, 'Not Found', 'Pedido no encontrado.');
    const next = { ...o, ...body } as AdminOrder;
    if (body['status'] === 'shipped') next.shipped_at = '2026-12-01T18:00:00Z';
    known.set(orderId, next);
    return { status: 200, body: next };
  };

  await page.route(/\/v1\/admin\/orders(\/[^/?]+)?(\?.*)?$/, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    const orderId = url.pathname.match(/\/v1\/admin\/orders\/([^/]+)$/)?.[1];
    const body = request.postData() ? request.postDataJSON() : null;
    mock.calls.push({ method, url, body });

    if (method === 'GET' && !orderId) return reply(route, await (options.list ?? defaultList)(url.searchParams));
    if (method === 'GET' && orderId) return reply(route, await (options.detail ?? defaultDetail)(orderId));
    if (method === 'PATCH' && orderId) return reply(route, await (options.patch ?? defaultPatch)(orderId, body ?? {}));

    mock.unexpected.push(`${method} ${url.pathname}${url.search}`);
    return reply(route, problem(500, 'E2E: petición no simulada'));
  });

  return mock;
}
