import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminBrand } from '../../api/generated/model';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import Marcas from './marcas';

const acuvue: AdminBrand = {
  id: 'b1', name: 'Acuvue', slug: 'acuvue', active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
};

async function setup(api: Record<string, unknown> = {}, answer = true) {
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      { provide: DefaultService, useValue: { adminListBrands: () => of({ items: [acuvue] }), ...api } },
    ],
  });
  const fixture = TestBed.createComponent(Marcas);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, ask, settle };
}

const switchOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[role=switch]')!;
const trashOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!;

describe('Marcas (lista)', () => {
  it('muestra quién la creó, "—" sin modificación y los enlaces de alta y edición', async () => {
    const { el } = await setup();
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('Acuvue');
    expect(row).toContain('ana@example.com');
    expect(row).toContain('—');
    expect(el.querySelector('a[href="/marcas/b1/editar"]')).not.toBeNull();
    expect(el.querySelector('a[href="/marcas/nueva"]')).not.toBeNull();
  });

  it('el interruptor pide confirmación y desactiva solo con PATCH active', async () => {
    const adminSetBrandActive = vi.fn(() => of({ ...acuvue, active: false }));
    const { el, ask, settle } = await setup({ adminSetBrandActive });
    expect(switchOf(el).getAttribute('aria-label')).toBe('Activa: Acuvue');
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar la marca?', danger: true }));
    expect(adminSetBrandActive).toHaveBeenCalledWith('b1', { active: false });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «Acuvue».');
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const adminSetBrandActive = vi.fn();
    const adminDeleteBrand = vi.fn();
    const { el, settle } = await setup({ adminSetBrandActive, adminDeleteBrand }, false);
    switchOf(el).click();
    trashOf(el).click();
    await settle();
    expect(adminSetBrandActive).not.toHaveBeenCalled();
    expect(adminDeleteBrand).not.toHaveBeenCalled();
  });

  it('eliminar confirma, llama DELETE y quita la fila', async () => {
    const adminDeleteBrand = vi.fn(() => of(undefined));
    const { el, ask, settle } = await setup({ adminDeleteBrand });
    expect(trashOf(el).getAttribute('aria-label')).toBe('Eliminar Acuvue');
    trashOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar la marca?', confirmLabel: 'Eliminar', danger: true }));
    expect(adminDeleteBrand).toHaveBeenCalledWith('b1');
    expect(el.querySelector('tbody')?.textContent).toContain('Aún no hay marcas.');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «Acuvue».');
  });

  it('si ya estaba eliminada (404) también la quita', async () => {
    const { el, settle } = await setup({ adminDeleteBrand: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    trashOf(el).click();
    await settle();
    expect(el.querySelector('tbody')?.textContent).toContain('Aún no hay marcas.');
  });

  it('con productos (409) explica qué hacer y la fila se queda', async () => {
    const conflict = () => throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'conflicto: la marca tiene 2 producto(s)' } }));
    const { el, settle } = await setup({ adminDeleteBrand: conflict });
    trashOf(el).click();
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se puede eliminar «Acuvue» porque tiene productos.');
    expect(el.querySelector('tbody')?.textContent).toContain('Acuvue');
  });
});
