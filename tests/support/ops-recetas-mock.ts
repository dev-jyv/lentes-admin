import type { Page, Route } from '@playwright/test';
import type { AdminPrescription, RxStatus } from '../../src/app/api/generated/model';

// API de recetas simulada (plan specs/recetas-inventario.md, sección 1).
//
// Registrar una receta real exige el flujo de la tienda y que el archivo exista en R2; la API local responde
// 503 ("el almacenamiento de recetas no está configurado"). Por eso TODAS las peticiones a
// /v1/admin/prescriptions* las atiende esta simulación con recetas ficticias (cliente.ficticio@example.com). Lo
// que no sepa atender responde 500 y queda en `unexpected` para que la prueba falle.
// Instálala ANTES de `page.goto('/recetas')`.
//
// OJO: el menú (core/attention.ts) también pide `GET /v1/admin/prescriptions?status=pending` en cada navegación
// (como mucho cada 30 s) para su contador. No cuentes las listas con un número exacto: usa `.some(...)`.

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, PATCH, OPTIONS',
};

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Dominio ficticio del archivo de la receta; la prueba que lo abre lo simula con `context.route`. */
export const FILE_HOST = 'https://recetas.e2e-ops.example.com';

function rx(n: number, extra: Partial<AdminPrescription> = {}): AdminPrescription {
  return {
    id: id(n),
    kind: 'contact_lens',
    status: 'pending',
    customer_email: 'cliente.ficticio@example.com',
    doctor_name: 'Ana Ficticia',
    doctor_license: '1234567',
    issued_at: '2026-11-01',
    expires_at: '2027-11-01',
    created_at: '2026-11-20T16:00:00Z',
    od_sphere: -2,
    od_cylinder: -0.75,
    od_axis: 180,
    od_addition: null,
    os_sphere: 1.25,
    os_cylinder: null,
    os_axis: null,
    os_addition: null,
    pd_mm: null,
    reject_reason: null,
    file_url: `${FILE_HOST}/r${n}.pdf?firma=ficticia`,
    ...extra,
  } as AdminPrescription;
}

/** Recetas ficticias del plan. */
export const R = {
  /** Lentes de contacto, pendiente, con cédula y archivo. */
  R1: rx(201),
  /** Armazones, pendiente, sin cédula, sin archivo y sin distancia pupilar. */
  R2: rx(202, {
    kind: 'glasses',
    customer_email: 'otro.ficticio@example.com',
    doctor_name: 'Luis Demo',
    doctor_license: null,
    file_url: null,
    od_sphere: 0,
    od_cylinder: null,
    od_axis: null,
    od_addition: '+2.00',
    os_sphere: -0.5,
    os_addition: '+2.00',
  }),
  /** Aprobada. */
  R3: rx(203, { status: 'approved', customer_email: 'aprobada.ficticia@example.com' }),
  /** Rechazada con motivo. */
  R4: rx(204, { status: 'rejected', customer_email: 'rechazada.ficticia@example.com', reject_reason: 'La foto está borrosa.' }),
} satisfies Record<string, AdminPrescription>;

export type RxReply = { status: number; body?: unknown; problem?: boolean } | 'abort';

export const problem = (status: number, title: string, detail?: string): RxReply => ({
  status,
  problem: true,
  body: { type: 'about:blank', title, status, ...(detail ? { detail } : {}) },
});

export interface RxCall {
  method: string;
  url: URL;
  body: Record<string, unknown> | null;
}

export interface RxMockOptions {
  /** Recetas que conoce la simulación (por defecto R1–R4). */
  items?: AdminPrescription[];
  /** Respuesta de la lista; por defecto filtra por `status`. */
  list?: (status: RxStatus | null) => RxReply | Promise<RxReply>;
  /** Respuesta del PATCH; por defecto aplica el cambio y responde 200. */
  patch?: (rxId: string, body: Record<string, unknown>) => RxReply | Promise<RxReply>;
}

export interface RxMock {
  calls: RxCall[];
  unexpected: string[];
  patches: () => RxCall[];
  lists: () => RxCall[];
}

async function reply(route: Route, r: RxReply) {
  if (r === 'abort') return route.abort('failed');
  return route.fulfill({
    status: r.status,
    headers: CORS,
    contentType: r.problem ? 'application/problem+json' : 'application/json',
    body: r.body === undefined ? '' : JSON.stringify(r.body),
  });
}

export async function mockPrescriptions(page: Page, options: RxMockOptions = {}): Promise<RxMock> {
  const known = new Map((options.items ?? Object.values(R)).map((r) => [r.id, structuredClone(r)]));
  const mock: RxMock = {
    calls: [],
    unexpected: [],
    patches: () => mock.calls.filter((c) => c.method === 'PATCH'),
    lists: () => mock.calls.filter((c) => c.method === 'GET'),
  };

  const defaultList = (status: RxStatus | null): RxReply => ({
    status: 200,
    body: { items: [...known.values()].filter((r) => !status || r.status === status) },
  });
  const defaultPatch = (rxId: string, body: Record<string, unknown>): RxReply => {
    const r = known.get(rxId);
    if (!r) return problem(404, 'Not Found', 'Receta no encontrada.');
    const next = { ...r, ...body } as AdminPrescription;
    known.set(rxId, next);
    return { status: 200, body: next };
  };

  await page.route(/\/v1\/admin\/prescriptions(\/[^/?]+)?(\?.*)?$/, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    const rxId = url.pathname.match(/\/v1\/admin\/prescriptions\/([^/]+)$/)?.[1];
    const body = request.postData() ? (request.postDataJSON() as Record<string, unknown>) : null;
    mock.calls.push({ method, url, body });

    if (method === 'GET' && !rxId) {
      return reply(route, await (options.list ?? defaultList)(url.searchParams.get('status') as RxStatus | null));
    }
    if (method === 'PATCH' && rxId) return reply(route, await (options.patch ?? defaultPatch)(rxId, body ?? {}));

    mock.unexpected.push(`${method} ${url.pathname}${url.search}`);
    return reply(route, problem(500, 'E2E: petición no simulada'));
  });

  return mock;
}
