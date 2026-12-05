import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminLensTreatment, LensTreatmentInput } from '../../api/generated/model';
import TratamientoForm from './tratamiento-form';

const ar: AdminLensTreatment = {
  id: 'ar', name: 'Antirreflejante', slug: 'antirreflejante', description: null, icon: 'anti_reflective', badge: null,
  price_cents: 50000, vision_types: ['none'], position: 0, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
};

async function setup(id: string | null, api: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: DefaultService, useValue: { adminGetLensTreatment: () => of(ar), ...api } }],
  });
  const fixture = TestBed.createComponent(TratamientoForm);
  if (id) fixture.componentRef.setInput('treatmentId', id);
  for (let i = 0; i < 3; i++) await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const type = (field: string, value: string) => {
    const input = el.querySelector(`#${field}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const check = (label: string) => {
    [...el.querySelectorAll('fieldset label')].find((l) => l.textContent?.trim() === label)!.querySelector('input')!.click();
  };
  const submit = async () => {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  return { fixture, el, navigate, type, check, submit };
}

describe('TratamientoForm', () => {
  it('alta: ofrece solo tres necesidades, exige una y al guardar vuelve a la pestaña con el aviso', async () => {
    const create = vi.fn((body: LensTreatmentInput) => of({ ...ar, ...body, id: 'new' }));
    const { fixture, el, navigate, type, check, submit } = await setup(null, { adminCreateLensTreatment: create });
    expect(el.querySelector('h1')?.textContent).toContain('Nuevo tratamiento');
    expect([...el.querySelectorAll('fieldset label')].map((l) => l.textContent?.trim())).toEqual(['Sin graduación', 'Visión sencilla', 'Visión progresiva']);
    expect(el.querySelector('a.btn-secondary')?.getAttribute('href')).toBe('/micas?pestana=tratamientos');

    type('tname', 'Luz azul');
    type('tprice', '349.90');
    const icon = el.querySelector('#ticon') as HTMLSelectElement;
    icon.value = 'blue_light';
    icon.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect((el.querySelector('#tslug') as HTMLInputElement).value).toBe('luz-azul');
    await submit();
    expect(create).not.toHaveBeenCalled();
    expect(el.querySelector('form [role=alert]')?.textContent).toContain('Elige al menos una necesidad visual.');

    check('Visión progresiva');
    check('Sin graduación');
    await submit();
    expect(create).toHaveBeenCalledWith({
      name: 'Luz azul', slug: 'luz-azul', description: null, icon: 'blue_light', badge: null,
      price_cents: 34990, vision_types: ['none', 'progressive'], active: true,
    });
    expect(navigate).toHaveBeenCalledWith(['/micas'], { queryParams: { pestana: 'tratamientos' }, state: { notice: 'Se guardó «Luz azul».' } });
  });

  it('edición: carga por id, muestra la auditoría y guarda con PUT', async () => {
    const update = vi.fn((id: string, body: LensTreatmentInput) => of({ ...ar, ...body, id }));
    const getOne = vi.fn(() => of(ar));
    const { el, navigate, submit } = await setup('ar', { adminGetLensTreatment: getOne, adminUpdateLensTreatment: update });
    expect(getOne).toHaveBeenCalledWith('ar');
    expect(el.querySelector('h1')?.textContent).toContain('Editar tratamiento');
    expect(el.textContent).toContain('Creado por ana@example.com');
    expect((el.querySelector('#tname') as HTMLInputElement).value).toBe('Antirreflejante');
    (el.querySelector('form label > input[type=checkbox]:not([value])') as HTMLInputElement).click();
    await submit();
    expect(update).toHaveBeenCalledWith('ar', expect.objectContaining({ active: false, vision_types: ['none'], price_cents: 50000, slug: 'antirreflejante' }));
    expect(navigate).toHaveBeenCalledWith(['/micas'], expect.objectContaining({ state: { notice: 'Se guardó «Antirreflejante».' } }));
  });

  it('si el tratamiento no existe o fue eliminado, avisa en lugar de mostrar el formulario', async () => {
    const notFound = () => throwError(() => new HttpErrorResponse({ status: 404, error: { title: 'tratamiento no encontrado' } }));
    const { el } = await setup('ar', { adminGetLensTreatment: notFound });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el tratamiento');
    expect(el.querySelector('form')).toBeNull();
  });

  it('muestra el 409 de slug repetido y no navega', async () => {
    const conflict = new HttpErrorResponse({ status: 409, error: { detail: 'Ya existe un tratamiento con ese slug' } });
    const { navigate, el, type, check, submit } = await setup(null, { adminCreateLensTreatment: () => throwError(() => conflict) });
    type('tname', 'Premium');
    type('tprice', '0');
    check('Visión sencilla');
    await submit();
    expect(el.querySelector('form [role=alert]')?.textContent).toContain('Ya existe un tratamiento con ese slug');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('un segundo envío mientras se guarda no repite la petición', async () => {
    const pending = new Subject<AdminLensTreatment>();
    const update = vi.fn(() => pending);
    const { fixture, el } = await setup('ar', { adminUpdateLensTreatment: update });
    // Doble clic: los dos submit llegan antes de que el render deshabilite el botón.
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(update).toHaveBeenCalledTimes(1);
    pending.next(ar);
    pending.complete();
    await fixture.whenStable();
  });
});
