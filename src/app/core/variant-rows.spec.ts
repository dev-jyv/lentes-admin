import { describe, expect, it } from 'vitest';
import type { AdminVariant } from '../api/generated/model';
import { auditCell, filterBySku, nextStep, ROWS_STEP, variantRow } from './variant-rows';

const variant = (over: Partial<AdminVariant> = {}) =>
  ({
    id: 'v1', product_id: 'p1', sku: 'BIOT-S-600-C-225-A10', sphere: -6, cylinder: -2.25, axis: 10, addition: null, dominance: null,
    base_curve: 8.7, diameter: 14.5, color: null, price_cents: 69000, compare_at_cents: null, stock: 25, reserved: 0,
    available: 25, in_stock: true, on_demand: false, active: true,
    created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
    ...over,
  }) as AdminVariant;

describe('filterBySku', () => {
  const items = [variant({ id: 'a', sku: 'BIOT-S-600' }), variant({ id: 'b', sku: 'biot-s200' }), variant({ id: 'c', sku: 'OAS-1' })];

  it('busca en todas las variantes, sin distinguir mayúsculas y sin espacios a los lados', () => {
    expect(filterBySku(items, '  biot ').map((v) => v.id)).toEqual(['a', 'b']);
    expect(filterBySku(items, 'S200').map((v) => v.id)).toEqual(['b']);
    expect(filterBySku(items, 'zzz')).toEqual([]);
  });

  it('sin texto devuelve la misma lista (no copia: no vuelve a pintar)', () => {
    expect(filterBySku(items, '')).toBe(items);
    expect(filterBySku(items, '   ')).toBe(items);
  });
});

describe('nextStep', () => {
  it('agrega un tramo, o lo que falte', () => {
    expect(nextStep(50, 792)).toBe(ROWS_STEP);
    expect(nextStep(750, 792)).toBe(42);
    expect(nextStep(792, 792)).toBe(0);
    expect(nextStep(10, 5)).toBe(0);
  });
});

describe('variantRow', () => {
  it('arma graduación, precio y auditoría de la fila', () => {
    const row = variantRow(variant());
    expect(row.rx).toEqual(['Esf -6.00', 'Cil -2.25', 'Eje 10°']);
    expect(row.fit).toEqual(['CB 8.7', 'Diám 14.5']);
    expect(row.price).toContain('690.00');
    expect(row.created).toMatchObject({ local: 'ana', domain: '@example.com' });
    expect(row.created.when).toMatch(/2026/);
    expect(row.updated).toBeNull();
  });

  it('se calcula una vez por objeto; una variante guardada (objeto nuevo) se recalcula', () => {
    const v = variant();
    expect(variantRow(v)).toBe(variantRow(v));
    const saved = { ...v, price_cents: 70000, updated_at: '2026-12-04T18:30:00Z', updated_by_email: 'luis@example.com' };
    expect(variantRow(saved)).not.toBe(variantRow(v));
    expect(variantRow(saved).price).toContain('700.00');
    expect(variantRow(saved).updated).toMatchObject({ local: 'luis', domain: '@example.com' });
  });
});

describe('auditCell', () => {
  it('sin correo (datos anteriores a la auditoría) dice "Sin registro"', () => {
    expect(auditCell(null, '2026-12-01T16:00:00Z')).toMatchObject({ local: 'Sin registro', domain: '' });
  });
});
