import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminPrescription } from '../../api/generated/model';
import Recetas from './recetas';

const rx = (id: string, extra: Partial<AdminPrescription> = {}): AdminPrescription => ({
  id, status: 'pending', kind: 'glasses', customer_email: `${id}@example.com`, created_at: '2026-11-20T16:00:00Z',
  reject_reason: null, file_url: null, pd_mm: null, od_sphere: -2, os_sphere: -1.5,
  issued_at: '2026-10-01', expires_at: '2027-10-01', doctor_name: 'Doctora Ficticia', ...extra,
});

async function setup(api: Record<string, unknown> = {}, items = [rx('r1'), rx('r2', { pd_mm: 63 })]) {
  TestBed.configureTestingModule({
    providers: [{ provide: DefaultService, useValue: { adminListPrescriptions: () => of({ items }), ...api } }],
  });
  const fixture = TestBed.createComponent(Recetas);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  return { el: fixture.nativeElement as HTMLElement, settle };
}

const pdInput = (el: HTMLElement, id: string) => el.querySelector<HTMLInputElement>(`#pd-${id}`)!;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input'));
};
const save = (input: HTMLInputElement) => input.form!.requestSubmit();

describe('Recetas: distancia pupilar por receta', () => {
  it('guarda en cada receta su propio valor (antes se compartía entre filas)', async () => {
    const adminReviewPrescription = vi.fn((_id: string, body: object) => of(body));
    const { el, settle } = await setup({ adminReviewPrescription });
    type(pdInput(el, 'r1'), '61,5');
    await settle();
    // Guardar la otra receta sin tocarla envía su valor ya capturado, no el escrito en la primera.
    save(pdInput(el, 'r2'));
    await settle();
    expect(adminReviewPrescription).toHaveBeenLastCalledWith('r2', { pd_mm: 63 });
    save(pdInput(el, 'r1'));
    await settle();
    expect(adminReviewPrescription).toHaveBeenLastCalledWith('r1', { pd_mm: 61.5 });
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se guardó la distancia pupilar de r1@example.com.');
  });

  it('el error queda junto a su campo, enlazado con aria-describedby, y no en las demás filas', async () => {
    const adminReviewPrescription = vi.fn();
    const { el, settle } = await setup({ adminReviewPrescription });
    const input = pdInput(el, 'r1');
    expect(input.getAttribute('aria-describedby')).toBe('pd-hint-r1');
    save(input);
    await settle();
    expect(adminReviewPrescription).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('pd-error-r1 pd-hint-r1');
    const error = el.querySelector('#pd-error-r1')!;
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.textContent).toContain('Captura la distancia pupilar.');
    expect(pdInput(el, 'r2').hasAttribute('aria-invalid')).toBe(false);
    expect(el.querySelector('#pd-error-r2')).toBeNull();

    type(input, '95');
    await settle();
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    save(input);
    await settle();
    expect(el.querySelector('#pd-error-r1')?.textContent).toContain('entre 40 y 80 mm');
  });

  it('un error de la API también se muestra en la fila', async () => {
    const adminReviewPrescription = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 0 })));
    const { el, settle } = await setup({ adminReviewPrescription });
    type(pdInput(el, 'r1'), '62');
    save(pdInput(el, 'r1'));
    await settle();
    expect(pdInput(el, 'r1').getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#pd-error-r1')?.textContent?.trim()).toBeTruthy();
    expect(el.querySelector('.alert-error[role=alert]:not(.field-error)')).toBeNull();
  });

  it('al cambiar de pestaña anuncia cuántas recetas hay, sin mover el foco', async () => {
    const { el, settle } = await setup();
    const tab = [...el.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find((b) => b.getAttribute('aria-pressed') === 'false')!;
    tab.click();
    await settle();
    expect(el.querySelector('p[role=status]')?.textContent).toContain('2 recetas');
  });
});

describe('Recetas: campos opcionales (SPEC 29 de lentes-web)', () => {
  it('una receta solo con foto no muestra fechas vacías ni la tabla de graduación', async () => {
    const photoOnly = rx('r3', {
      kind: 'contact_lens', od_sphere: undefined, os_sphere: undefined, issued_at: undefined, expires_at: undefined,
      doctor_name: undefined, file_url: 'https://r2.example.com/r3.jpg',
    });
    const { el } = await setup({}, [photoOnly]);
    const text = el.textContent ?? '';
    expect(text).toContain('Sin médico');
    expect(text).not.toContain('emitida');
    expect(text).not.toContain('Invalid');
    expect(text).toContain('Solo trae la foto');
    expect(el.querySelector('table')).toBeNull();
  });

  it('con graduación y sin médico ni fechas, muestra la tabla', async () => {
    const { el } = await setup({}, [rx('r4', { issued_at: undefined, expires_at: undefined, doctor_name: undefined })]);
    expect(el.querySelector('table')).not.toBeNull();
    expect(el.textContent).not.toContain('vigente hasta');
  });
});
