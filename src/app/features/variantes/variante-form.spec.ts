import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminProduct, AdminVariant } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import VarianteForm from './variante-form';

const lens = { id: 'p1', category: ProductCategory.contact_lens, name: 'Oasys', brand: { id: 'b1', name: 'Acuvue', slug: 'acuvue' } } as AdminProduct;
const frame = { ...lens, id: 'p2', category: ProductCategory.frame, name: 'Lux' } as AdminProduct;
const variant = {
  id: 'v1', product_id: 'p1', sku: 'OAS-1', sphere: -1, cylinder: null, axis: null, addition: null, dominance: null,
  base_curve: 8.4, diameter: 14, color: null, price_cents: 45000, compare_at_cents: null, stock: 5, reserved: 0,
  available: 5, in_stock: true, on_demand: false, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
} as AdminVariant;

async function setup(product: AdminProduct, variantId: string | null, api: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: DefaultService,
        useValue: {
          adminGetProduct: () => of(product),
          adminGetVariant: () => of(variant),
          adminListCatalogs: () => of(testCatalogs()),
          ...api,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(VarianteForm);
  fixture.componentRef.setInput('productId', product.id);
  if (variantId) fixture.componentRef.setInput('variantId', variantId);
  const settle = async () => {
    for (let i = 0; i < 5; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, settle };
}

const type = (el: HTMLElement, id: string, value: string) => {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
};

describe('VarianteForm', () => {
  it('al editar carga la variante por id, muestra la auditoría y la existencia queda bloqueada', async () => {
    const adminGetVariant = vi.fn(() => of(variant));
    const { el } = await setup(lens, 'v1', { adminGetVariant });
    expect(adminGetVariant).toHaveBeenCalledWith('v1');
    expect(el.querySelector('h1')?.textContent).toContain('Editar variante');
    expect(el.textContent).toContain('Creado por ana@example.com');
    expect(el.querySelector<HTMLInputElement>('#sku')!.value).toBe('OAS-1');
    expect(el.querySelector<HTMLInputElement>('#price')!.value).toBe('450');
    expect(el.querySelector<HTMLInputElement>('#stock')!.disabled).toBe(true);
    expect(el.querySelector('a.btn-secondary')?.getAttribute('href')).toBe('/productos/p1/variantes?categoria=contact_lens');
  });

  it('al guardar vuelve a la lista con el aviso', async () => {
    const adminUpdateVariant = vi.fn(() => of({ ...variant, price_cents: 50000 }));
    const { el, fixture, settle } = await setup(lens, 'v1', { adminUpdateVariant });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    type(el, 'price', '500');
    await fixture.whenStable();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(adminUpdateVariant).toHaveBeenCalledWith('v1', expect.objectContaining({ product_id: 'p1', sku: 'OAS-1', price_cents: 50000, stock: 5 }));
    expect(navigate).toHaveBeenCalledWith(['/productos', 'p1', 'variantes'], {
      queryParams: { categoria: 'contact_lens' },
      state: { notice: 'Se guardó «OAS-1».' },
    });
  });

  it('el alta de un armazón pide color del catálogo y no valores ópticos', async () => {
    const adminCreateVariant = vi.fn(() => of({ ...variant, sku: 'LUX-N' }));
    const { el, fixture, settle } = await setup(frame, null, { adminCreateVariant });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(el.querySelector('h1')?.textContent).toContain('Nueva variante');
    expect(el.querySelector('#sphere')).toBeNull();
    type(el, 'sku', 'LUX-N');
    type(el, 'fcolor', 'black');
    type(el, 'price', '1200');
    await fixture.whenStable();
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(adminCreateVariant).toHaveBeenCalledWith(
      { product_id: 'p2', sku: 'LUX-N', color: 'black', price_cents: 120000, compare_at_cents: null, stock: 0, active: true },
    );
  });

  it('si la variante no existe o fue eliminada, avisa en lugar de mostrar el formulario', async () => {
    const { el } = await setup(lens, 'v9', { adminGetVariant: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró la variante');
    expect(el.querySelector('form')).toBeNull();
  });

  it('si el producto no existe, lo dice', async () => {
    const { el } = await setup(lens, null, { adminGetProduct: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el producto');
  });
});
