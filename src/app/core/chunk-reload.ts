// Tras un deploy, Cloudflare ya no sirve los chunks del build anterior: quien tenía el panel abierto
// pide un chunk perezoso que no existe (el SPA responde index.html y el navegador lo rechaza como
// módulo) y la navegación falla con la página en blanco. Recargar trae el index.html nuevo.

/** Clave de sessionStorage con la hora de la última recarga por chunk perdido. */
export const CHUNK_RELOAD_KEY = 'lentes-admin:chunk-reload';
/** Si ya se recargó hace menos que esto, no se vuelve a recargar (evita un bucle si el fallo persiste). */
export const CHUNK_RELOAD_WINDOW_MS = 30_000;

// Mensajes de import() fallido: Chromium, Firefox y Safari.
const CHUNK_LOAD_ERROR = /dynamically imported module|error loading dynamically imported module|importing a module script failed/i;

/** ¿El error es la carga fallida de un módulo (chunk) perezoso? */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return CHUNK_LOAD_ERROR.test(message);
}

/**
 * Reserva la recarga: true si no hubo otra en la ventana y deja anotada esta. Sin sessionStorage
 * (bloqueado o lanza), no recarga: sin la marca no hay forma de cortar un bucle.
 */
export function claimChunkReload(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, now: number): boolean {
  try {
    if (!storage) return false;
    const last = Number(storage.getItem(CHUNK_RELOAD_KEY));
    if (last && now - last < CHUNK_RELOAD_WINDOW_MS) return false;
    storage.setItem(CHUNK_RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}
