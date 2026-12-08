import type { AdminVariant } from '../api/generated/model';
import { auditWho } from './audit';
import { formatDateTime } from './format';
import { formatMxn } from './money';
import { opticSummary } from './variant-form';

/**
 * Lista de variantes de un producto grande (cientos de filas, la API no pagina): se pinta por tramos y los
 * textos de cada fila se calculan una vez por objeto, no en cada detección de cambios.
 */

/** Filas que se pintan al abrir la lista y cuántas más agrega "Mostrar más". */
export const ROWS_STEP = 50;

/** Espera tras la última tecla del filtro antes de volver a pintar la tabla (y de anunciar el conteo). */
export const FILTER_DEBOUNCE_MS = 150;

/** Variantes cuyo SKU contiene el texto (sin distinguir mayúsculas); vacío devuelve la misma lista. */
export function filterBySku(items: AdminVariant[], query: string): AdminVariant[] {
  const q = query.trim().toLowerCase();
  return q ? items.filter((v) => v.sku.toLowerCase().includes(q)) : items;
}

/** Cuántas filas agrega el siguiente "Mostrar más": un tramo, o lo que falte si es menos. */
export const nextStep = (shown: number, total: number, step = ROWS_STEP): number => Math.max(0, Math.min(step, total - shown));

/** Correo partido antes de la @ (la vista mete un <wbr>) para que las columnas de auditoría no ensanchen la tabla. */
export interface AuditCell {
  local: string;
  domain: string;
  when: string;
}

export interface VariantRow {
  rx: string[];
  fit: string[];
  price: string;
  created: AuditCell;
  updated: AuditCell | null;
}

export function auditCell(email: string | null | undefined, iso: string): AuditCell {
  const at = email?.indexOf('@') ?? -1;
  return {
    local: at > 0 ? email!.slice(0, at) : auditWho(email),
    domain: at > 0 ? email!.slice(at) : '',
    when: formatDateTime(iso),
  };
}

// Las variantes no se mutan: guardar o desactivar reemplaza el objeto, así que la fila se recalcula sola.
const rows = new WeakMap<AdminVariant, VariantRow>();

/** Textos de una fila (graduación, precio, auditoría), calculados una sola vez por objeto de variante. */
export function variantRow(v: AdminVariant): VariantRow {
  let row = rows.get(v);
  if (!row) {
    const { rx, fit } = opticSummary(v);
    row = {
      rx,
      fit,
      price: formatMxn(v.price_cents),
      created: auditCell(v.created_by_email, v.created_at),
      updated: v.updated_at ? auditCell(v.updated_by_email, v.updated_at) : null,
    };
    rows.set(v, row);
  }
  return row;
}
