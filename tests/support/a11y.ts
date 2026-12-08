import { expect, type Page, type Route } from '@playwright/test';
import type { AdminPrescription, RxStatus } from '../../src/app/api/generated/model';

// Accesibilidad (plan specs/a11y.md): axe-core por pantalla y datos simulados de recetas.

const AXE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Modos de la auditoría: escritorio y teléfono (el shell cambia a barra inferior y menú "Más"), en tema claro,
 * y escritorio en tema oscuro (los colores cambian y el contraste se mide aparte).
 */
export const MODES = [
  { name: '1280 claro', width: 1280, height: 800, colorScheme: 'light' },
  { name: '390 claro', width: 390, height: 844, colorScheme: 'light' },
  { name: '1280 oscuro', width: 1280, height: 800, colorScheme: 'dark' },
] as const;

export type Mode = (typeof MODES)[number];

/**
 * Abre la pantalla en cada modo con `open` (que deja la vista lista) y pasa axe. Las violaciones se acumulan
 * con `expect.soft` para ver todas las pantallas y modos en una sola corrida.
 */
export async function auditScreen(page: Page, screen: string, open: (mode: Mode) => Promise<void>, modes: readonly Mode[] = MODES): Promise<void> {
  for (const mode of modes) {
    await page.setViewportSize({ width: mode.width, height: mode.height });
    await page.emulateMedia({ colorScheme: mode.colorScheme, reducedMotion: 'reduce' });
    await open(mode);
    await expectNoAxeViolations(page, `${screen} (${mode.name})`);
  }
}

let axeSource: Promise<string> | undefined;
function axeScript(): Promise<string> {
  axeSource ??= fetch(AXE_URL).then((res) => {
    if (!res.ok) throw new Error(`No se pudo descargar axe-core: HTTP ${res.status}`);
    return res.text();
  });
  return axeSource;
}

type AxeViolation = { id: string; impact: string | null; help: string; nodes: { target: unknown[]; failureSummary?: string }[] };

/**
 * Corre axe en la página tal como está y devuelve las violaciones en texto legible. Por defecto WCAG 2.0/2.1 A y
 * AA; `tags` permite sumar reglas (p. ej. `wcag22aa` o `best-practice`) en pantallas concretas.
 */
export async function axeViolations(page: Page, tags: readonly string[] = AXE_TAGS): Promise<string[]> {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: await axeScript() });
  const { violations, passes } = await page.evaluate(
    (tags) =>
      (window as unknown as { axe: { run(ctx: Document, opts: object): Promise<{ violations: AxeViolation[]; passes: unknown[] }> } }).axe
        .run(document, { runOnly: { type: 'tag', values: tags } })
        .then((r) => ({
          passes: r.passes.length,
          violations: r.violations.map(({ id, impact, help, nodes }) => ({ id, impact, help, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) })),
        })),
    [...tags],
  );
  // Sin reglas aprobadas, axe no revisó nada (página vacía o script sin cargar): no es un resultado válido.
  expect(passes, 'axe no aplicó ninguna regla').toBeGreaterThan(0);
  return violations.flatMap((v) =>
    v.nodes.map((n) => `[${v.impact}] ${v.id}: ${v.help} → ${JSON.stringify(n.target)}${n.failureSummary ? ` (${n.failureSummary.replace(/\s+/g, ' ')})` : ''}`),
  );
}

/** Falla (suave) si axe encuentra violaciones; `where` identifica la pantalla y el ancho en el mensaje. */
export async function expectNoAxeViolations(page: Page, where: string): Promise<void> {
  expect.soft(await axeViolations(page), `axe en ${where}`).toEqual([]);
}

/**
 * Espera a que la vista termine de cargar: su H1 visible, sin esqueletos de carga ni `aria-busy`, y un momento
 * sin peticiones (si el menú sigue consultando contadores, no se espera más de 5 s).
 */
export async function settle(page: Page, heading?: string | RegExp): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, ...(heading ? { name: heading } : {}) }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('main [aria-busy="true"], main .animate-pulse')).toHaveCount(0, { timeout: 20_000 });
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
}

// ---- Recetas simuladas (no hay recetas reales en local; nunca tocar las de producción) ----

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, PATCH, OPTIONS',
};

const rxId = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;

function rx(n: number, extra: Partial<AdminPrescription>): AdminPrescription {
  return {
    id: rxId(n),
    status: 'pending',
    kind: 'glasses',
    customer_email: `cliente.${n}@example.com`,
    created_at: '2026-11-20T16:00:00Z',
    reject_reason: null,
    file_url: 'https://example.com/receta.pdf',
    pd_mm: null,
    od_sphere: -2,
    od_cylinder: -0.5,
    od_axis: 90,
    od_addition: null,
    os_sphere: -1.75,
    os_cylinder: null,
    os_axis: null,
    os_addition: null,
    issued_at: '2026-10-01',
    expires_at: '2027-10-01',
    doctor_name: 'Doctora Ficticia',
    doctor_license: '1234567',
    ...extra,
  };
}

/** R1 y R2: armazones pendientes sin distancia pupilar; R3: lentes de contacto; R4: rechazada. */
export const RX = {
  R1: rx(1, {}),
  R2: rx(2, { pd_mm: 63 }),
  R3: rx(3, { kind: 'contact_lens', file_url: null }),
  R4: rx(4, { status: 'rejected', reject_reason: 'La foto no se lee.' }),
};

export interface PrescriptionsMock {
  /** Cuerpos de los PATCH recibidos, por id de receta. */
  reviews: { id: string; body: Record<string, unknown> }[];
  unexpected: string[];
}

/** Atiende GET /v1/admin/prescriptions y PATCH /v1/admin/prescriptions/:id con las recetas de `RX`. */
export async function mockPrescriptions(page: Page, options: { patch?: (id: string, body: Record<string, unknown>) => number } = {}): Promise<PrescriptionsMock> {
  const known = new Map(Object.values(RX).map((r) => [r.id, structuredClone(r)]));
  const mock: PrescriptionsMock = { reviews: [], unexpected: [] };
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, headers: CORS, contentType: status >= 400 ? 'application/problem+json' : 'application/json', body: JSON.stringify(body) });

  await page.route(/\/v1\/admin\/prescriptions(\/[^/?]+)?(\?.*)?$/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    const id = url.pathname.match(/\/v1\/admin\/prescriptions\/([^/]+)$/)?.[1];
    if (request.method() === 'GET' && !id) {
      const status = url.searchParams.get('status') as RxStatus | null;
      return json(route, 200, { items: [...known.values()].filter((r) => !status || r.status === status) });
    }
    if (request.method() === 'PATCH' && id && known.has(id)) {
      const body = request.postDataJSON() as Record<string, unknown>;
      mock.reviews.push({ id, body });
      const status = options.patch?.(id, body) ?? 200;
      if (status >= 400) return json(route, status, { type: 'about:blank', title: 'Error simulado', status });
      const next = { ...known.get(id)!, ...body } as AdminPrescription;
      known.set(id, next);
      return json(route, 200, next);
    }
    mock.unexpected.push(`${request.method()} ${url.pathname}${url.search}`);
    return json(route, 500, { type: 'about:blank', title: 'E2E: petición no simulada', status: 500 });
  });
  return mock;
}

/**
 * Tab como lo usa una persona con teclado. En WebKit, Tab solo pasa por campos de formulario (como Safari sin la
 * preferencia "Resaltar cada elemento" de macOS): salta enlaces y botones. Option+Tab recorre todo, como Tab en Chrome y Firefox.
 */
export async function pressTab(page: Page): Promise<void> {
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  await page.keyboard.press(webkit ? 'Alt+Tab' : 'Tab');
}
