import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminProduct } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import Productos from './productos';

const lens = {
  id: 'p1', category: ProductCategory.contact_lens, brand: { id: 'b1', name: 'Acuvue', slug: 'acuvue' }, name: 'Oasys', slug: 'oasys',
  description: null, lens_type: 'spherical', replacement: 'biweekly', pieces_per_box: 6, material: null, water_content_pct: null,
  manufacturer: null, uv_blocking: null, visibility_tint: null, package_note: null, requires_prescription: true, active: true, frame: null,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: '2026-12-04T18:30:00Z', updated_by_email: null,
} as unknown as AdminProduct;

async function setup(api: Record<string, unknown> = {}, answer = true) {
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      {
        provide: DefaultService,
        useValue: {
          adminListProducts: () => of({ items: [lens], next_cursor: null }),
          adminListCatalogs: () => of(testCatalogs()),
          ...api,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Productos);
  for (let i = 0; i < 3; i++) await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  return { fixture, el, ask, settle };
}

const switchOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[role=switch]')!;
const trashOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!;

describe('Productos (lista)', () => {
  it('muestra quién creó y quién modificó; sin correo dice "Sin registro"', async () => {
    const { el } = await setup();
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('ana@example.com');
    expect(row).toContain('Sin registro');
    expect(el.querySelector('a[href="/productos/p1/editar"]')).not.toBeNull();
    expect(el.querySelector('a[href="/productos/nuevo"]')).not.toBeNull();
  });

  it('el interruptor pide confirmación y desactiva solo con PATCH active', async () => {
    const adminSetProductActive = vi.fn(() => of({ ...lens, active: false }));
    const { el, ask, settle } = await setup({ adminSetProductActive });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('true');
    expect(switchOf(el).getAttribute('aria-label')).toBe('Activo: Oasys');
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar el producto?', danger: true }));
    expect(adminSetProductActive).toHaveBeenCalledWith('p1', { active: false });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «Oasys».');
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const adminSetProductActive = vi.fn();
    const adminDeleteProduct = vi.fn();
    const { el, settle } = await setup({ adminSetProductActive, adminDeleteProduct }, false);
    switchOf(el).click();
    trashOf(el).click();
    await settle();
    expect(adminSetProductActive).not.toHaveBeenCalled();
    expect(adminDeleteProduct).not.toHaveBeenCalled();
  });

  it('eliminar confirma, llama DELETE y quita la fila', async () => {
    const adminDeleteProduct = vi.fn(() => of(undefined));
    const { el, ask, settle } = await setup({ adminDeleteProduct });
    expect(trashOf(el).getAttribute('aria-label')).toBe('Eliminar Oasys');
    trashOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar el producto?', confirmLabel: 'Eliminar', danger: true }));
    expect(adminDeleteProduct).toHaveBeenCalledWith('p1');
    expect(el.querySelector('tbody')?.textContent).toContain('Aún no hay productos.');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «Oasys».');
  });

  it('si ya estaba eliminado (404) también lo quita; otro error se muestra y la fila se queda', async () => {
    const gone = await setup({ adminDeleteProduct: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    trashOf(gone.el).click();
    await gone.settle();
    expect(gone.el.querySelector('tbody')?.textContent).toContain('Aún no hay productos.');

    TestBed.resetTestingModule();
    const failed = await setup({ adminDeleteProduct: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    trashOf(failed.el).click();
    await failed.settle();
    expect(failed.el.querySelector('[role=alert]')?.textContent).toContain('No se pudo eliminar el producto.');
    expect(failed.el.querySelector('tbody')?.textContent).toContain('Oasys');
  });
});
