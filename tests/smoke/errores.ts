import type { Page, Response } from '@playwright/test';

// La propia página canceló la petición (cambio de ruta, HttpClient que se desuscribe), en Chromium, Firefox y WebKit.
// No incluye net::ERR_BLOCKED_BY_CLIENT: esa es una escritura que bloqueó la red de seguridad y sí cuenta.
const CANCELLED = ['net::ERR_ABORTED', 'NS_BINDING_ABORTED', 'cancelled'];

// Errores que el humo no tolera en una página:
// - excepciones sin capturar y las que el ErrorHandler de Angular solo manda a console.error;
// - respuestas >= 400 y peticiones fallidas de cualquier URL (API, chunks, fuentes, imágenes), incluidas las
//   escrituras que bloquea la red de seguridad.
// `allow` deja pasar respuestas esperadas (p. ej. el 401 del refresh sin sesión).
export function watchPageErrors(page: Page, allow: (res: Response) => boolean = () => false): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // "Failed to load resource" repite, sin método ni URL, lo que ya cuentan `response` y `requestfailed`.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !allow(r)) errors.push(`${r.request().method()} ${r.url()} → ${r.status()}`);
  });
  page.on('requestfailed', (r) => {
    const reason = r.failure()?.errorText ?? '';
    if (!CANCELLED.includes(reason)) errors.push(`${r.method()} ${r.url()} → ${reason}`);
  });
  return errors;
}
