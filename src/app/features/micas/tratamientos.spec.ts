import { HttpErrorResponse } from '@angular/common/http';
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminLensTreatment } from '../../api/generated/model';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import Micas from './micas';
import LensTreatments from './tratamientos';

const treatment = (id: string, name: string, extra: Partial<AdminLensTreatment> = {}): AdminLensTreatment => ({
  id, name, slug: id, description: null, icon: 'anti_reflective', badge: null, price_cents: 50000,
  vision_types: ['none'], position: 0, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: '2026-12-04T18:30:00Z', updated_by_email: null,
  ...extra,
});

async function setup(items: AdminLensTreatment[], api: Record<string, unknown> = {}, answer = true, component: Type<unknown> = LensTreatments) {
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      {
        provide: DefaultService,
        useValue: { adminListLensTreatments: () => of({ items }), adminListLensPackages: () => of({ items: [] }), ...api },
      },
    ],
  });
  const fixture = TestBed.createComponent(component);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, ask, settle };
}

const switchOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[role=switch]')!;
const trashOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!;

describe('Micas', () => {
  it('tiene las pestañas Necesidades visuales y Tratamientos', async () => {
    const { fixture, el } = await setup([treatment('ar', 'Antirreflejante')], {}, true, Micas);
    const tabs = [...el.querySelectorAll<HTMLButtonElement>('.chip[aria-pressed]')];
    expect(tabs.map((b) => b.textContent?.trim())).toEqual(['Necesidades visuales', 'Tratamientos']);
    expect(el.textContent).toContain('Aún no hay paquetes de micas.');
    tabs[1].click();
    await fixture.whenStable();
    expect(tabs[1].getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('tbody')?.textContent).toContain('Antirreflejante');
  });

  it('?pestana=tratamientos abre la pestaña de tratamientos (al volver del formulario)', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DefaultService, useValue: { adminListLensTreatments: () => of({ items: [treatment('ar', 'Antirreflejante')] }), adminListLensPackages: () => of({ items: [] }) } },
      ],
    });
    const fixture = TestBed.createComponent(Micas);
    fixture.componentRef.setInput('pestana', 'tratamientos');
    for (let i = 0; i < 3; i++) await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const tabs = [...el.querySelectorAll<HTMLButtonElement>('.chip[aria-pressed]')];
    expect(tabs[1].getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('tbody')?.textContent).toContain('Antirreflejante');
  });
});

describe('Tratamientos (lista)', () => {
  it('lista con ícono, necesidades, precio y auditoría; enlaza a las rutas de alta y edición', async () => {
    const { el } = await setup([treatment('ar', 'Antirreflejante', { badge: 'Más vendido', vision_types: ['none', 'progressive'] })]);
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('Más vendido');
    expect(row).toContain('Antirreflejante · Sin graduación, Visión progresiva');
    expect(row).toContain('$500.00');
    expect(row).toContain('ana@example.com');
    expect(row).toContain('Sin registro');
    expect(el.querySelector('a[href="/micas/tratamientos/nuevo"]')).not.toBeNull();
    expect(el.querySelector('a[href="/micas/tratamientos/ar/editar"]')).not.toBeNull();
    expect(el.querySelector('form')).toBeNull();
  });

  it('sin modificación muestra un guion en "Modificado por"', async () => {
    const { el } = await setup([treatment('ar', 'Antirreflejante', { updated_at: null })]);
    expect(el.querySelectorAll('tbody td')[3].textContent?.trim()).toBe('—');
  });

  it('el interruptor pide confirmación y desactiva solo con PATCH active', async () => {
    const adminSetLensTreatmentActive = vi.fn(() => of(treatment('ar', 'Antirreflejante', { active: false })));
    const { el, ask, settle } = await setup([treatment('ar', 'Antirreflejante')], { adminSetLensTreatmentActive });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('true');
    expect(switchOf(el).getAttribute('aria-label')).toBe('Activo: Antirreflejante');
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar el tratamiento?', danger: true }));
    expect(adminSetLensTreatmentActive).toHaveBeenCalledWith('ar', { active: false });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «Antirreflejante».');
  });

  it('activar pide confirmación sin estilo destructivo', async () => {
    const adminSetLensTreatmentActive = vi.fn(() => of(treatment('ar', 'Antirreflejante')));
    const { el, ask, settle } = await setup([treatment('ar', 'Antirreflejante', { active: false })], { adminSetLensTreatmentActive });
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Activar el tratamiento?', danger: false }));
    expect(adminSetLensTreatmentActive).toHaveBeenCalledWith('ar', { active: true });
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const adminSetLensTreatmentActive = vi.fn();
    const adminDeleteLensTreatment = vi.fn();
    const { el, settle } = await setup([treatment('ar', 'Antirreflejante')], { adminSetLensTreatmentActive, adminDeleteLensTreatment }, false);
    switchOf(el).click();
    trashOf(el).click();
    await settle();
    expect(adminSetLensTreatmentActive).not.toHaveBeenCalled();
    expect(adminDeleteLensTreatment).not.toHaveBeenCalled();
  });

  it('eliminar confirma, llama DELETE y quita la fila', async () => {
    const adminDeleteLensTreatment = vi.fn(() => of(undefined));
    const { el, ask, settle } = await setup([treatment('ar', 'Antirreflejante')], { adminDeleteLensTreatment });
    expect(trashOf(el).getAttribute('aria-label')).toBe('Eliminar Antirreflejante');
    trashOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar el tratamiento?', confirmLabel: 'Eliminar', danger: true }));
    expect(adminDeleteLensTreatment).toHaveBeenCalledWith('ar');
    expect(el.querySelector('tbody')?.textContent).toContain('Aún no hay tratamientos.');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «Antirreflejante».');
  });

  it('si ya estaba eliminado (404) también lo quita; otro error se muestra y la fila se queda', async () => {
    const gone = await setup([treatment('ar', 'Antirreflejante')], { adminDeleteLensTreatment: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    trashOf(gone.el).click();
    await gone.settle();
    expect(gone.el.querySelector('tbody')?.textContent).toContain('Aún no hay tratamientos.');

    TestBed.resetTestingModule();
    const failed = await setup([treatment('ar', 'Antirreflejante')], { adminDeleteLensTreatment: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    trashOf(failed.el).click();
    await failed.settle();
    expect(failed.el.querySelector('[role=alert]')?.textContent).toContain('No se pudo eliminar el tratamiento.');
    expect(failed.el.querySelector('tbody')?.textContent).toContain('Antirreflejante');
  });

  it('reordena enviando el orden completo', async () => {
    const items = [treatment('a', 'Antirreflejante'), treatment('b', 'Luz azul')];
    const reorder = vi.fn(() => of({ items: [items[1], items[0]] }));
    const { el, settle } = await setup(items, { adminReorderLensTreatments: reorder });
    (el.querySelector('[aria-label="Bajar Antirreflejante"]') as HTMLButtonElement).click();
    await settle();
    expect(reorder).toHaveBeenCalledWith({ treatment_ids: ['b', 'a'] });
    expect(el.querySelector('tbody tr')?.textContent).toContain('Luz azul');
  });

  it('si el orden falla (p. ej. otro eliminó uno) avisa y recarga la lista', async () => {
    const items = [treatment('a', 'Antirreflejante'), treatment('b', 'Luz azul')];
    const list = vi.fn().mockReturnValueOnce(of({ items })).mockReturnValueOnce(of({ items: [items[1]] }));
    const reorder = () => throwError(() => new HttpErrorResponse({ status: 400, error: { detail: 'el orden trae un tratamiento repetido o inexistente' } }));
    const { el, settle } = await setup(items, { adminListLensTreatments: list, adminReorderLensTreatments: reorder });
    (el.querySelector('[aria-label="Bajar Antirreflejante"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('el orden trae un tratamiento repetido o inexistente');
    expect(list).toHaveBeenCalledTimes(2);
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
  });
});
