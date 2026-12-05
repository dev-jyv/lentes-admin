import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';

describe('ConfirmDialog', () => {
  const options = { title: 'T', message: 'M', confirmLabel: 'Sí' };

  it('resuelve con la respuesta y limpia la petición', async () => {
    const dialog = TestBed.inject(ConfirmDialog);
    const answer = dialog.ask(options);
    expect(dialog.request()).toEqual(options);
    dialog.settle(true);
    expect(await answer).toBe(true);
    expect(dialog.request()).toBeNull();
  });

  it('abrir otra confirmación cancela la anterior', async () => {
    const dialog = TestBed.inject(ConfirmDialog);
    const first = dialog.ask(options);
    const second = dialog.ask({ ...options, title: 'Otra' });
    expect(await first).toBe(false);
    dialog.settle(true);
    expect(await second).toBe(true);
  });
});
