import { describe, expect, it } from 'vitest';
import { auditSummary, auditWho } from './audit';

describe('audit', () => {
  it('sin correo dice "Sin registro"', () => {
    expect(auditWho(null)).toBe('Sin registro');
    expect(auditWho('ana@example.com')).toBe('ana@example.com');
  });

  it('resume la creación y, si la hay, la última modificación', () => {
    const base = { created_at: '2026-12-04T16:15:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null };
    expect(auditSummary(base)).toMatch(/^Creado por ana@example\.com el .+2026/);
    expect(auditSummary(base)).not.toContain('Modificado');
    const edited = { ...base, updated_at: '2026-12-05T10:00:00Z', updated_by_email: null };
    expect(auditSummary(edited)).toMatch(/· Modificado por Sin registro el .+2026/);
  });
});
