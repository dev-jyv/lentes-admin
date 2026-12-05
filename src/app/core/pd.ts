/** Distancia pupilar (mm) que acepta la API para recetas de armazones. */
export const PD_MIN = 40;
export const PD_MAX = 80;

export type PdResult = { ok: true; value: number } | { ok: false; error: 'missing' | 'range' };

/** Valida lo capturado en el campo de distancia pupilar (admite coma decimal). */
export function parsePd(raw: string | null | undefined): PdResult {
  const text = (raw ?? '').trim().replace(',', '.');
  if (!text) return { ok: false, error: 'missing' };
  const value = Number(text);
  if (!Number.isFinite(value) || value < PD_MIN || value > PD_MAX) return { ok: false, error: 'range' };
  return { ok: true, value };
}
