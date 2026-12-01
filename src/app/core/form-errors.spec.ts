import { describe, expect, it } from 'vitest';
import { fieldErrorText } from './form-errors';

describe('fieldErrorText', () => {
  it('sin errores no hay texto', () => {
    expect(fieldErrorText([])).toBeNull();
  });

  it('explica los validadores del panel', () => {
    expect(fieldErrorText([{ kind: 'required' }])).toBe('Este campo es obligatorio.');
    expect(fieldErrorText([{ kind: 'min', min: 0.01 }])).toBe('Debe ser al menos 0.01.');
    expect(fieldErrorText([{ kind: 'maxLength', maxLength: 40 }])).toBe('Máximo 40 caracteres.');
  });

  it('un mensaje propio del validador manda', () => {
    expect(fieldErrorText([{ kind: 'custom', message: 'Slug repetido.' }])).toBe('Slug repetido.');
  });

  it('un tipo desconocido cae en el genérico', () => {
    expect(fieldErrorText([{ kind: 'pattern' }])).toBe('Revisa este campo.');
  });
});
