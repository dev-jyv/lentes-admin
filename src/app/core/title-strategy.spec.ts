import { describe, expect, it } from 'vitest';
import { pageTitle } from './title-strategy';

describe('pageTitle', () => {
  it('antepone la sección al nombre del panel', () => {
    expect(pageTitle('nav.pedidos')).toBe('Pedidos · Blinka Admin');
    expect(pageTitle('meta.titles.variantes')).toBe('Variantes del producto · Blinka Admin');
  });

  it('sin sección usa el título general', () => {
    expect(pageTitle(undefined)).toBe('Blinka · Admin');
  });
});
