import { ProductCategory } from '../api/generated/model';
import type { AdminVariant, VariantInput } from '../api/generated/model';
import { centsToPesos, pesosToCents } from './money';
import { t } from './i18n';

/** Lo que el formulario de una variante pide según la categoría del producto. */
export type VariantKind = ProductCategory;

export interface VariantForm {
  sku: string;
  sphere: number | null;
  cylinder: number | null;
  axis: number | null;
  addition: string;
  dominance: string;
  base_curve: number | null;
  diameter: number | null;
  color: string;
  price_pesos: number | null;
  compare_at_pesos: number | null;
  stock: number;
  on_demand: boolean;
  active: boolean;
}

export const emptyVariantForm = (): VariantForm => ({
  sku: '', sphere: null, cylinder: null, axis: null, addition: '', dominance: '', base_curve: null, diameter: null,
  color: '', price_pesos: null, compare_at_pesos: null, stock: 0, on_demand: false, active: true,
});

export function variantFormFrom(v: AdminVariant): VariantForm {
  return {
    sku: v.sku, sphere: v.sphere ?? null, cylinder: v.cylinder ?? null, axis: v.axis ?? null,
    addition: v.addition ?? '', dominance: v.dominance ?? '', base_curve: v.base_curve ?? null, diameter: v.diameter ?? null,
    color: v.color ?? '', price_pesos: centsToPesos(v.price_cents),
    compare_at_pesos: v.compare_at_cents == null ? null : centsToPesos(v.compare_at_cents),
    stock: v.stock, on_demand: v.on_demand, active: v.active,
  };
}

/**
 * Cuerpo para la API. Un armazón lleva color y no valores ópticos ni bajo pedido; una solución no lleva valores ópticos
 * ni color; un lente de contacto lleva su graduación (y color si es cosmético). El precio se captura en pesos.
 */
export function variantBody(s: VariantForm, kind: VariantKind, productId: string): VariantInput {
  const sale = {
    product_id: productId, sku: s.sku.trim(), price_cents: pesosToCents(s.price_pesos!),
    compare_at_cents: s.compare_at_pesos == null ? null : pesosToCents(s.compare_at_pesos),
    stock: s.on_demand ? 0 : s.stock, active: s.active,
  };
  if (kind === ProductCategory.frame) return { ...sale, stock: s.stock, color: s.color.trim() || null };
  if (kind === ProductCategory.solution) return { ...sale, on_demand: s.on_demand };
  return {
    ...sale, sphere: s.sphere, cylinder: s.cylinder, axis: s.axis, addition: s.addition.trim() || null,
    dominance: s.dominance || null, on_demand: s.on_demand, base_curve: s.base_curve, diameter: s.diameter,
    color: s.color.trim() || null,
  };
}

/** Esfera y cilindro con signo y dos decimales, como en una receta: +1.25, -0.75. */
export const diopters = (n: number) => (n > 0 ? `+${n.toFixed(2)}` : n.toFixed(2));

/**
 * Graduación de una variante en dos grupos cortos para la tabla (en lugar de siete columnas); cada valor se pinta sin
 * partirse y los valores se acomodan en renglones:
 * `rx` = esfera, cilindro, eje, adición, dominancia y color cosmético; `fit` = curva base y diámetro.
 */
export function opticSummary(v: AdminVariant): { rx: string[]; fit: string[] } {
  const rx = [
    v.sphere != null ? `${t('variantes.abbr.sphere')} ${diopters(v.sphere)}` : null,
    v.cylinder != null ? `${t('variantes.abbr.cylinder')} ${diopters(v.cylinder)}` : null,
    v.axis != null ? `${t('variantes.axis')} ${v.axis}°` : null,
    v.addition ? `${t('variantes.abbr.addition')} ${v.addition}` : null,
    v.dominance ? `${t('variantes.abbr.dominance')} ${v.dominance}` : null,
    v.color || null,
  ];
  const fit = [
    v.base_curve != null ? `${t('variantes.abbr.baseCurve')} ${v.base_curve.toFixed(1)}` : null,
    v.diameter != null ? `${t('variantes.abbr.diameter')} ${v.diameter.toFixed(1)}` : null,
  ];
  const present = (parts: (string | null)[]) => parts.filter((x): x is string => !!x);
  return { rx: present(rx), fit: present(fit) };
}
