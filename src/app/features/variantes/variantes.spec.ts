import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminProduct, AdminVariant } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import Variantes from './variantes';

const product = { id: 'p1', category: ProductCategory.contact_lens, name: 'Oasys', brand: { id: 'b1', name: 'Acuvue', slug: 'acuvue' } } as AdminProduct;
const variant = {
  id: 'v1', product_id: 'p1', sku: 'OAS-1', sphere: -1, cylinder: null, axis: null, addition: null, dominance: null,
  base_curve: 8.4, diameter: 14, color: null, price_cents: 45000, compare_at_cents: null, stock: 5, reserved: 2,
  available: 3, in_stock: true, on_demand: false, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: '2026-12-04T18:30:00Z', updated_by_email: null,
} as AdminVariant;

async function setup(api: Record<string, unknown> = {}, answer = true) {
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      {
        provide: DefaultService,
        useValue: {
          adminGetProduct: () => of(product),
          adminListVariants: () => of({ items: [variant] }),
          adminListCatalogs: () => of(testCatalogs()),
          ...api,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Variantes);
  fixture.componentRef.setInput('productId', 'p1');
  const settle = async () => {
    for (let i = 0; i < 4; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, ask, settle };
}

const switchOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[role=switch]')!;
const trashOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!;

describe('Variantes (lista)', () => {
  it('muestra graduación, apartados, auditoría y enlaces a las rutas de alta y edición', async () => {
    const { el, settle } = await setup();
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('Esf -1.00');
    expect(row).toContain('CB 8.4');
    expect(row).toContain('Diám 14.0');
    expect(row).toContain('2 apartadas');
    expect(row).toContain('ana@example.com');
    expect(el.querySelector('.page-sub')?.textContent).toContain('Oasys · Acuvue');
    expect(el.querySelector('a[href="/productos/p1/variantes/v1/editar?categoria=contact_lens"]')?.getAttribute('aria-label')).toBe('Editar OAS-1');
    expect(el.querySelector('a[href="/productos/p1/variantes/nueva?categoria=contact_lens"]')).not.toBeNull();
    // La carga CSV y el ajuste de existencia siguen en la lista.
    expect(el.querySelector('#csv')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('button[aria-label="Ajustar existencia de OAS-1"]')!.click();
    await settle();
    expect(el.querySelector('app-stock-adjust h2')?.textContent).toContain('Ajustar existencia · OAS-1');
  });

  it('el interruptor pide confirmación y desactiva solo con PATCH active', async () => {
    const adminSetVariantActive = vi.fn(() => of({ ...variant, active: false }));
    const { el, ask, settle } = await setup({ adminSetVariantActive });
    expect(switchOf(el).getAttribute('aria-label')).toBe('Activa: OAS-1');
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar la variante?', danger: true }));
    expect(adminSetVariantActive).toHaveBeenCalledWith('v1', { active: false });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «OAS-1».');
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const adminSetVariantActive = vi.fn();
    const adminDeleteVariant = vi.fn();
    const { el, settle } = await setup({ adminSetVariantActive, adminDeleteVariant }, false);
    switchOf(el).click();
    trashOf(el).click();
    await settle();
    expect(adminSetVariantActive).not.toHaveBeenCalled();
    expect(adminDeleteVariant).not.toHaveBeenCalled();
  });

  it('eliminar confirma, llama DELETE y quita la fila', async () => {
    const adminDeleteVariant = vi.fn(() => of(undefined));
    const { el, ask, settle } = await setup({ adminDeleteVariant });
    expect(trashOf(el).getAttribute('aria-label')).toBe('Eliminar OAS-1');
    trashOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar la variante?', confirmLabel: 'Eliminar', danger: true }));
    expect(adminDeleteVariant).toHaveBeenCalledWith('v1');
    expect(el.querySelector('tbody')?.textContent).toContain('Este producto aún no tiene variantes.');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «OAS-1».');
  });

  it('si ya estaba eliminada (404) también la quita; con apartados (409) muestra el motivo y la fila se queda', async () => {
    const gone = await setup({ adminDeleteVariant: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    trashOf(gone.el).click();
    await gone.settle();
    expect(gone.el.querySelector('tbody')?.textContent).toContain('Este producto aún no tiene variantes.');

    TestBed.resetTestingModule();
    const detail = 'la variante tiene 2 pieza(s) apartada(s) por pedidos sin pagar';
    const conflict = await setup({ adminDeleteVariant: () => throwError(() => new HttpErrorResponse({ status: 409, error: { detail } })) });
    trashOf(conflict.el).click();
    await conflict.settle();
    expect(conflict.el.querySelector('[role=alert]')?.textContent).toContain(detail);
    expect(conflict.el.querySelector('tbody')?.textContent).toContain('OAS-1');
  });

  it('si el producto no existe o fue eliminado, lo dice', async () => {
    const { el } = await setup({
      adminGetProduct: () => throwError(() => new HttpErrorResponse({ status: 404 })),
      adminListVariants: () => throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el producto');
  });
});
