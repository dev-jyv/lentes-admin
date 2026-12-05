import { describe, expect, it } from 'vitest';
import { ProductCategory } from '../api/generated/model';
import type { AdminVariant } from '../api/generated/model';
import { diopters, emptyVariantForm, opticSummary, variantBody, variantFormFrom } from './variant-form';

const toric = {
  id: 'v1', product_id: 'p1', sku: 'TOR-1', sphere: -1.5, cylinder: -0.75, axis: 90, addition: null, dominance: null,
  base_curve: 8.6, diameter: 14.5, color: null, price_cents: 62050, compare_at_cents: null, stock: 4, reserved: 0,
  available: 4, in_stock: true, on_demand: false, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: null, updated_at: null, updated_by_email: null,
} as AdminVariant;

describe('variant-form', () => {
  it('dioptrías con signo y dos decimales', () => {
    expect([diopters(1.25), diopters(-0.75), diopters(0)]).toEqual(['+1.25', '-0.75', '0.00']);
  });

  it('resume la graduación en dos grupos', () => {
    expect(opticSummary(toric)).toEqual({ rx: ['Esf -1.50', 'Cil -0.75', 'Eje 90°'], fit: ['CB 8.6', 'Diám 14.5'] });
    expect(opticSummary({ ...toric, cylinder: null, axis: null, addition: 'MID', dominance: 'D' }).rx).toEqual(['Esf -1.50', 'Add MID', 'Dom D']);
  });

  it('el cuerpo depende de la categoría y el precio va en centavos', () => {
    const s = { ...variantFormFrom(toric), sku: ' TOR-1 ' };
    expect(s.price_pesos).toBe(620.5);
    expect(variantBody(s, ProductCategory.contact_lens, 'p1')).toMatchObject({
      product_id: 'p1', sku: 'TOR-1', sphere: -1.5, cylinder: -0.75, axis: 90, base_curve: 8.6, price_cents: 62050, stock: 4,
    });
    const frame = variantBody({ ...emptyVariantForm(), sku: 'F', color: 'black', price_pesos: 100, stock: 2 }, ProductCategory.frame, 'p2');
    expect(frame).toEqual({ product_id: 'p2', sku: 'F', price_cents: 10000, compare_at_cents: null, stock: 2, active: true, color: 'black' });
    const solution = variantBody({ ...emptyVariantForm(), sku: 'S', price_pesos: 10, stock: 3, on_demand: true }, ProductCategory.solution, 'p3');
    expect(solution).toEqual({ product_id: 'p3', sku: 'S', price_cents: 1000, compare_at_cents: null, stock: 0, active: true, on_demand: true });
  });
});
