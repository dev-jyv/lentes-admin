import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import { VisionType } from '../../api/generated/model';
import type { AdminLensPackage } from '../../api/generated/model';
import PaqueteForm from './paquete-form';

const mono: AdminLensPackage = {
  id: 'mono', name: 'Monofocal', slug: 'monofocal', description: null, vision_type: VisionType.single_vision,
  requires_prescription: true, price_cents: 50000, badge: 'Más vendido', position: 0, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
};

async function setup(id: string | null, api: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: DefaultService, useValue: { adminGetLensPackage: () => of(mono), ...api } }],
  });
  const fixture = TestBed.createComponent(PaqueteForm);
  if (id) fixture.componentRef.setInput('packageId', id);
  for (let i = 0; i < 3; i++) await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const type = (sel: string, value: string) => {
    const input = el.querySelector(sel) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  return { fixture, el, type, submit };
}

describe('PaqueteForm', () => {
  it('al editar carga el paquete por id y muestra quién lo creó', async () => {
    const adminGetLensPackage = vi.fn(() => of(mono));
    const { el } = await setup('mono', { adminGetLensPackage });
    expect(adminGetLensPackage).toHaveBeenCalledWith('mono');
    expect(el.querySelector('h1')?.textContent).toContain('Editar paquete');
    expect(el.textContent).toContain('Creado por ana@example.com');
    expect((el.querySelector('#pname') as HTMLInputElement).value).toBe('Monofocal');
    expect((el.querySelector('#price') as HTMLInputElement).value).toBe('500');
    expect((el.querySelector('#pbadge') as HTMLInputElement).value).toBe('Más vendido');
    expect(el.querySelector('a.btn-secondary')?.getAttribute('href')).toBe('/micas?pestana=paquetes');
  });

  it('si el paquete no existe o fue eliminado, avisa en lugar de mostrar el formulario', async () => {
    const notFound = () => throwError(() => new HttpErrorResponse({ status: 404, error: { title: 'paquete de micas no encontrado' } }));
    const { el } = await setup('mono', { adminGetLensPackage: notFound });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el paquete');
    expect(el.querySelector('form')).toBeNull();
  });

  it('el alta llena el slug, guarda en centavos y vuelve a la pestaña de paquetes con el aviso', async () => {
    const adminCreateLensPackage = vi.fn(() => of({ ...mono, name: 'Progresivo' }));
    const { el, type, submit } = await setup(null, { adminCreateLensPackage });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(el.querySelector('h1')?.textContent).toContain('Nuevo paquete');
    type('#pname', 'Progresivo Premium');
    type('#price', '1250.5');
    await submit();
    expect(el.querySelector('[role=alert]')?.textContent ?? null).toBeNull();
    expect(adminCreateLensPackage).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Progresivo Premium', slug: 'progresivo-premium', price_cents: 125050, badge: null, description: null, active: true,
    }));
    expect(navigate).toHaveBeenCalledWith(['/micas'], { queryParams: { pestana: 'paquetes' }, state: { notice: 'Se guardó «Progresivo».' } });
  });

  it('editar llama PUT; un segundo envío mientras se guarda no repite la petición', async () => {
    const pending = new Subject<AdminLensPackage>();
    const adminUpdateLensPackage = vi.fn(() => pending);
    const { fixture, el } = await setup('mono', { adminUpdateLensPackage });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(adminUpdateLensPackage).toHaveBeenCalledTimes(1);
    expect(adminUpdateLensPackage).toHaveBeenCalledWith('mono', expect.objectContaining({ slug: 'monofocal', price_cents: 50000 }));
    pending.next(mono);
    pending.complete();
    await fixture.whenStable();
  });

  it('sin campos obligatorios no envía', async () => {
    const adminCreateLensPackage = vi.fn();
    const { el, submit } = await setup(null, { adminCreateLensPackage });
    await submit();
    expect(adminCreateLensPackage).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Revisa los campos obligatorios.');
  });
});
