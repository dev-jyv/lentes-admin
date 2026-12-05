import { describe, expect, it } from 'vitest';
import { parsePd } from './pd';

describe('parsePd', () => {
  it('acepta valores dentro del rango, con punto o coma decimal', () => {
    expect(parsePd('63')).toEqual({ ok: true, value: 63 });
    expect(parsePd(' 62.5 ')).toEqual({ ok: true, value: 62.5 });
    expect(parsePd('61,5')).toEqual({ ok: true, value: 61.5 });
    expect(parsePd('40')).toEqual({ ok: true, value: 40 });
    expect(parsePd('80')).toEqual({ ok: true, value: 80 });
  });

  it('marca como faltante un campo vacío', () => {
    expect(parsePd('')).toEqual({ ok: false, error: 'missing' });
    expect(parsePd('   ')).toEqual({ ok: false, error: 'missing' });
    expect(parsePd(null)).toEqual({ ok: false, error: 'missing' });
  });

  it('rechaza valores fuera de 40–80 mm o que no son números', () => {
    expect(parsePd('39.9')).toEqual({ ok: false, error: 'range' });
    expect(parsePd('80.1')).toEqual({ ok: false, error: 'range' });
    expect(parsePd('abc')).toEqual({ ok: false, error: 'range' });
  });
});
