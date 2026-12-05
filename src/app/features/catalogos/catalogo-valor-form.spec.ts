import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { CatalogValue, CatalogValueInput } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import CatalogoValorForm from './catalogo-valor-form';

const catEye: CatalogValue = {
  ...testCatalogs().frame_shape[4],
  created_by_email: 'ana@example.com', updated_at: '2026-12-04T18:30:00Z', updated_by_email: 'luis@example.com',
};

async function setup(catalog: string, code: string | null, api: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: DefaultService, useValue: { adminGetCatalogValue: () => of(catEye), adminListCatalogs: () => of(testCatalogs()), ...api } },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(CatalogoValorForm);
  fixture.componentRef.setInput('catalog', catalog);
  if (code) fixture.componentRef.setInput('code', code);
  const settle = async () => {
    for (let i = 0; i < 4; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, navigate, settle };
}

const type = (el: HTMLElement, id: string, value: string) => {
  const input = el.querySelector(`#${id}`) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
};
const submit = (el: HTMLElement) => el.querySelector('form')!.dispatchEvent(new Event('submit'));

describe('CatalogoValorForm', () => {
  it('al editar carga el valor por catálogo y código, con su auditoría y el código bloqueado', async () => {
    const get = vi.fn(() => of(catEye));
    const { el } = await setup('frame_shape', 'cat_eye', { adminGetCatalogValue: get });
    expect(get).toHaveBeenCalledWith('frame_shape', 'cat_eye');
    expect(el.querySelector('h1')?.textContent).toContain('Editar valor · Forma');
    expect((el.querySelector('#vlabel') as HTMLInputElement).value).toBe('Ojo de gato');
    expect((el.querySelector('#vcode') as HTMLInputElement).readOnly).toBe(true);
    expect(el.textContent).toContain('Creado por ana@example.com');
    expect(el.textContent).toContain('Modificado por luis@example.com');
    // Cancelar y volver regresan a la lista con el mismo catálogo seleccionado.
    expect(el.querySelector('a.back-link')?.getAttribute('href')).toBe('/catalogos?catalogo=frame_shape');
  });

  it('guardar la edición envía el PATCH y vuelve a la lista con aviso y el catálogo elegido', async () => {
    const patch = vi.fn((_k: string, _c: string, body: { label?: string }) => of({ ...catEye, ...body }));
    const { el, navigate, settle } = await setup('frame_shape', 'cat_eye', { adminUpdateCatalogValue: patch });
    type(el, 'vlabel', 'Gato');
    submit(el);
    await settle();
    expect(patch).toHaveBeenCalledWith('frame_shape', 'cat_eye', { label: 'Gato' });
    expect(navigate).toHaveBeenCalledWith(['/catalogos'], { queryParams: { catalogo: 'frame_shape' }, state: { notice: 'Se guardó «Gato».' } });
  });

  it('un color nuevo exige muestra antes de enviarse y luego vuelve a Color', async () => {
    const create = vi.fn((_kind: string, body: CatalogValueInput) => of({ ...catEye, ...body, position: 3 }));
    const { el, navigate, settle } = await setup('frame_color', null, { adminCreateCatalogValue: create });
    expect(el.querySelector('h1')?.textContent).toContain('Nuevo valor · Color');
    type(el, 'vlabel', 'Verde olivo');
    await settle();
    expect((el.querySelector('#vcode') as HTMLInputElement).value).toBe('verde_olivo');
    submit(el);
    await settle();
    expect(create).not.toHaveBeenCalled();
    expect(el.querySelector('form [role=alert]')?.textContent).toContain('muestra de color');

    type(el, 'vswatch', '#556b2f');
    submit(el);
    await settle();
    expect(create).toHaveBeenCalledWith('frame_color', { label: 'Verde olivo', code: 'verde_olivo', swatch: '#556b2f' });
    expect(navigate).toHaveBeenCalledWith(['/catalogos'], expect.objectContaining({ queryParams: { catalogo: 'frame_color' } }));
  });

  it('un error al guardar se muestra y no navega', async () => {
    const conflict = new HttpErrorResponse({ status: 400, error: { detail: 'el código "gato" era de un valor eliminado y no se puede reutilizar: elige otro' } });
    const { el, navigate, settle } = await setup('frame_shape', null, { adminCreateCatalogValue: () => throwError(() => conflict) });
    type(el, 'vlabel', 'Gato');
    submit(el);
    await settle();
    expect(el.querySelector('form [role=alert]')?.textContent).toContain('no se puede reutilizar');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('404: avisa que no se encontró el valor y no muestra el formulario', async () => {
    const { el } = await setup('frame_shape', 'triangular', { adminGetCatalogValue: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el valor');
    expect(el.querySelector('form')).toBeNull();
  });

  it('no ofrece alta en tipo de lente ni en un catálogo que no existe', async () => {
    const fixed = await setup('lens_type', null);
    expect(fixed.el.querySelector('[role=alert]')?.textContent).toContain('no admiten valores nuevos');
    expect(fixed.el.querySelector('form')).toBeNull();

    TestBed.resetTestingModule();
    const unknown = await setup('style', null);
    expect(unknown.el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el catálogo');
  });
});
