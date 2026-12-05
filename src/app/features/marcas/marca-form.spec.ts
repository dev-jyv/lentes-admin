import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminBrand } from '../../api/generated/model';
import MarcaForm from './marca-form';

const acuvue: AdminBrand = {
  id: 'b1', name: 'Acuvue', slug: 'acuvue', active: false,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
};

async function setup(id: string | null, api: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: DefaultService, useValue: { adminGetBrand: () => of(acuvue), ...api } }],
  });
  const fixture = TestBed.createComponent(MarcaForm);
  if (id) fixture.componentRef.setInput('brandId', id);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { fixture, el: fixture.nativeElement as HTMLElement, settle, navigate };
}

const type = (el: HTMLElement, id: string, value: string) => {
  const input = el.querySelector(`#${id}`) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
};
const submit = (el: HTMLElement) => (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));

describe('MarcaForm', () => {
  it('al crear llena el slug a partir del nombre y vuelve a /marcas con el aviso', async () => {
    const adminCreateBrand = vi.fn(() => of({ ...acuvue, name: 'Bausch + Lomb', slug: 'bausch-lomb' }));
    const { el, settle, navigate } = await setup(null, { adminCreateBrand });
    expect(el.querySelector('h1')?.textContent).toContain('Nueva marca');
    type(el, 'name', 'Bausch + Lomb');
    await settle();
    expect((el.querySelector('#slug') as HTMLInputElement).value).toBe('bausch-lomb');
    submit(el);
    await settle();
    expect(adminCreateBrand).toHaveBeenCalledWith({ name: 'Bausch + Lomb', slug: 'bausch-lomb' });
    expect(navigate).toHaveBeenCalledWith(['/marcas'], { state: { notice: 'Se guardó «Bausch + Lomb».' } });
  });

  it('al editar carga la marca por id, muestra la auditoría y guarda con PUT', async () => {
    const adminGetBrand = vi.fn(() => of(acuvue));
    const adminUpdateBrand = vi.fn(() => of({ ...acuvue, name: 'Acuvue J&J' }));
    const { el, settle, navigate } = await setup('b1', { adminGetBrand, adminUpdateBrand });
    expect(adminGetBrand).toHaveBeenCalledWith('b1');
    expect(el.querySelector('h1')?.textContent).toContain('Editar marca');
    expect(el.textContent).toContain('Creado por ana@example.com');
    expect((el.querySelector('#name') as HTMLInputElement).value).toBe('Acuvue');
    // Editar el nombre no cambia el slug ya publicado.
    type(el, 'name', 'Acuvue J&J');
    await settle();
    expect((el.querySelector('#slug') as HTMLInputElement).value).toBe('acuvue');
    submit(el);
    await settle();
    expect(adminUpdateBrand).toHaveBeenCalledWith('b1', { name: 'Acuvue J&J', slug: 'acuvue' });
    expect(navigate).toHaveBeenCalledWith(['/marcas'], { state: { notice: 'Se guardó «Acuvue J&J».' } });
  });

  it('si la marca no existe o fue eliminada, avisa en lugar de mostrar el formulario', async () => {
    const notFound = () => throwError(() => new HttpErrorResponse({ status: 404 }));
    const { el } = await setup('b1', { adminGetBrand: notFound });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró la marca');
    expect(el.querySelector('form')).toBeNull();
  });

  it('un nombre o slug repetido (409) se explica y no navega', async () => {
    const conflict = () => throwError(() => new HttpErrorResponse({ status: 409 }));
    const { el, settle, navigate } = await setup('b1', { adminUpdateBrand: conflict });
    submit(el);
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Ya existe una marca con ese nombre o slug.');
    expect(navigate).not.toHaveBeenCalled();
  });
});
