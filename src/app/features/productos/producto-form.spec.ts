import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminProduct, Catalogs } from '../../api/generated/model';
import { testCatalogs, withHidden } from '../../core/catalogs.testing';
import ProductoForm from './producto-form';

const lux = {
  id: 'p1', category: ProductCategory.frame, brand: { id: 'b1', name: 'B', slug: 'b' }, name: 'Lux', slug: 'lux',
  description: null, lens_type: null, replacement: null, pieces_per_box: null, material: null, water_content_pct: null,
  manufacturer: null, uv_blocking: null, visibility_tint: null, package_note: null, requires_prescription: false, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
  frame: {
    shape: 'cat_eye', material: 'metal', rim: 'full', gender: 'women', lens_width_mm: 50, bridge_mm: 18, temple_mm: 140,
    lens_height_mm: null, frame_width_mm: null, weight_g: null, size: null, spring_hinges: null, adjustable_nose_pads: null,
    progressive_eligible: null, includes: [], warranty_months: null,
  },
} as unknown as AdminProduct;

async function setup(catalogs: Catalogs, product: AdminProduct | null = null, api: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: DefaultService,
        useValue: {
          adminListBrands: () => of({ items: [] }),
          adminGetProduct: () => of(product),
          adminListCatalogs: () => of(catalogs),
          ...api,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ProductoForm);
  if (product) fixture.componentRef.setInput('productId', product.id);
  // ngOnInit encadena varias promesas (marcas, catálogo y producto): se espera a que todo se pinte.
  for (let i = 0; i < 5; i++) await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const adminBrand = (id: string, name: string, active: boolean) => ({
  id, name, slug: name.toLowerCase(), active, created_at: '2026-12-01T16:00:00Z', created_by_email: null, updated_at: null, updated_by_email: null,
});

const optionTexts = (el: HTMLElement, id: string) =>
  [...el.querySelectorAll<HTMLOptionElement>(`#${id} option`)].map((o) => o.textContent?.trim());

describe('ProductoForm (armazón)', () => {
  it('meses de garantía se habilitan al marcar "Garantía" y se muestra apto para progresivos', async () => {
    const { fixture, el } = await setup(testCatalogs());
    const category = el.querySelector('#category') as HTMLSelectElement;
    category.value = 'frame';
    category.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const warranty = el.querySelector('#warranty') as HTMLInputElement;
    expect(warranty.disabled).toBe(true);
    const boxes = el.querySelectorAll<HTMLInputElement>('#includes input[type=checkbox]');
    expect(boxes.length).toBe(7);
    boxes[3].click(); // garantía, en el orden del catálogo
    await fixture.whenStable();
    expect(warranty.disabled).toBe(false);

    const height = el.querySelector('#lheight') as HTMLInputElement;
    height.value = '28';
    height.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelector('#progressive')?.textContent).toContain('Sí');
  });

  it('las opciones salen del catálogo: un valor oculto no se ofrece al crear', async () => {
    const { fixture, el } = await setup(withHidden(testCatalogs(), 'frame_shape', 'cat_eye'));
    const category = el.querySelector('#category') as HTMLSelectElement;
    category.value = 'frame';
    category.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(optionTexts(el, 'shape')).toEqual(['Rectangular', 'Cuadrado', 'Redondo', 'Ovalado']);
  });

  it('al editar un armazón con un valor oculto, lo muestra como "(oculto)" y lo conserva', async () => {
    const { el } = await setup(withHidden(testCatalogs(), 'frame_shape', 'cat_eye'), lux);
    expect(optionTexts(el, 'shape')).toContain('Ojo de gato (oculto)');
    expect((el.querySelector('#shape') as HTMLSelectElement).value).toBe('cat_eye');
  });

  it('un segundo envío mientras se guarda no repite la petición', async () => {
    const pending = new Subject<AdminProduct>();
    const adminUpdateProduct = vi.fn(() => pending);
    const { fixture, el } = await setup(testCatalogs(), lux, { adminUpdateProduct });

    // Doble clic: los dos submit llegan antes de que el render deshabilite el botón.
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(adminUpdateProduct).toHaveBeenCalledTimes(1);

    pending.next(lux);
    pending.complete();
    await fixture.whenStable();
  });

  it('al editar muestra quién lo creó y el título "Editar producto"', async () => {
    const { el } = await setup(testCatalogs(), lux);
    expect(el.querySelector('h1')?.textContent).toContain('Editar producto');
    expect(el.textContent).toContain('Creado por ana@example.com');
  });

  it('si el producto no existe o fue eliminado, avisa en lugar de mostrar el formulario', async () => {
    const notFound = () => throwError(() => new HttpErrorResponse({ status: 404, error: { title: 'producto no encontrado' } }));
    const { el } = await setup(testCatalogs(), lux, { adminGetProduct: notFound });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el producto');
    expect(el.querySelector('form')).toBeNull();
  });

  it('al guardar vuelve a /productos con el aviso', async () => {
    const adminCreateProduct = vi.fn(() => of(lux));
    const adminListBrands = () => of({ items: [adminBrand('b1', 'B', true)] });
    const { fixture, el } = await setup(testCatalogs(), null, { adminCreateProduct, adminListBrands });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const brand = el.querySelector('#brand') as HTMLSelectElement;
    brand.value = 'b1';
    brand.dispatchEvent(new Event('input'));
    const name = el.querySelector('#pname') as HTMLInputElement;
    name.value = 'Lux';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent ?? null).toBeNull();
    expect(adminCreateProduct).toHaveBeenCalledWith(expect.objectContaining({ brand_id: 'b1', name: 'Lux', slug: 'lux' }));
    expect(navigate).toHaveBeenCalledWith(['/productos'], { state: { notice: 'Se guardó «Lux».' } });
  });
});

describe('ProductoForm (marca)', () => {
  const brands = () => of({ items: [adminBrand('b1', 'B', false), adminBrand('b2', 'Activa', true), adminBrand('b3', 'Otra inactiva', false)] });

  it('al crear solo ofrece marcas activas', async () => {
    const { el } = await setup(testCatalogs(), null, { adminListBrands: brands });
    expect(optionTexts(el, 'brand')).toEqual(['Elegir…', 'Activa']);
  });

  it('al editar conserva la marca inactiva del producto, marcada "(inactiva)"', async () => {
    const { el } = await setup(testCatalogs(), lux, { adminListBrands: brands });
    expect(optionTexts(el, 'brand')).toEqual(['Elegir…', 'B (inactiva)', 'Activa']);
    expect((el.querySelector('#brand') as HTMLSelectElement).value).toBe('b1');
  });
});
