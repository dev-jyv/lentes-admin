import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminHomeBanner } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import BannerEditor, { newBannerForm } from './banner-editor';

const promise: AdminHomeBanner = {
  id: 'b1', placement: 'promise', title: 'Envío gratis', subtitle: null, cta_label: null, cta_href: null, image_url: null,
  image_alt: null, image_key: null, menu: null, slot: null, icon: 'delivery', art: null, position: 0, active: true,
  starts_at: null, ends_at: null,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null,
};

async function setup(inputs: Record<string, string> = {}, api: Record<string, unknown> = {}) {
  const catalogs = testCatalogs();
  catalogs.lens_type[1] = { ...catalogs.lens_type[1], label: 'Para astigmatismo' };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: DefaultService,
        useValue: {
          adminGetHomeBanner: () => of(promise),
          adminListCatalogs: () => of(catalogs),
          ...api,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(BannerEditor);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  const settle = async () => {
    for (let i = 0; i < 4; i++) await fixture.whenStable();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  const choose = async (id: string, value: string) => {
    const select = el.querySelector(`#${id}`) as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const type = async (id: string, value: string) => {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  return { fixture, el, choose, type, settle };
}

const ids = (el: HTMLElement) => [...el.querySelectorAll('form [id]')].map((n) => n.id);
const submit = (el: HTMLElement) => (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));

describe('newBannerForm (query params del alta)', () => {
  it('toma la ubicación, el menú y la celda válidos e ignora lo demás', () => {
    expect(newBannerForm('menu_card', 'frame').menu).toBe('frame');
    expect(newBannerForm('mosaic', undefined, 'lens_type:toric').slot).toBe('lens_type:toric');
    expect(newBannerForm('mosaic', undefined, 'otra').slot).toBe('');
    expect(newBannerForm('promise', 'frame').menu).toBe('');
    expect(newBannerForm('nada').placement).toBe('promo_bar');
    expect(newBannerForm().placement).toBe('promo_bar');
  });
});

describe('BannerEditor (alta y edición en su ruta)', () => {
  it('el formulario pide solo los campos de la ubicación elegida', async () => {
    const { el, choose } = await setup();
    expect(el.querySelector('h1')?.textContent).toContain('Nuevo banner');

    await choose('placement', 'menu_card');
    expect(ids(el)).toEqual(expect.arrayContaining(['menu', 'title', 'href', 'img', 'alt']));
    expect(ids(el)).not.toContain('cta');
    expect(ids(el)).not.toContain('subtitle');

    await choose('placement', 'mosaic');
    await choose('slot', 'lens_type:toric');
    expect(ids(el)).toEqual(expect.arrayContaining(['slot', 'img', 'alt']));
    expect(ids(el)).not.toContain('title');
    expect(ids(el)).not.toContain('href');
    // Los tipos de lente se nombran con la etiqueta del catálogo.
    expect(el.querySelector('#slot option[value="lens_type:toric"]')?.textContent).toBe('Para astigmatismo');

    await choose('slot', 'reorder');
    expect(ids(el)).toEqual(expect.arrayContaining(['title', 'subtitle']));
    expect(ids(el)).not.toContain('img');
  });

  it('el alta desde una celda del mosaico llega con su ubicación y celda', async () => {
    const { el } = await setup({ placement: 'mosaic', slot: 'lens_type:toric' });
    expect((el.querySelector('#placement') as HTMLSelectElement).value).toBe('mosaic');
    expect((el.querySelector('#slot') as HTMLSelectElement).value).toBe('lens_type:toric');
  });

  it('las promesas eligen ícono con vista previa y avisan junto a "entrega"', async () => {
    const { fixture, el } = await setup({ placement: 'promise' });
    const radios = el.querySelectorAll<HTMLInputElement>('fieldset input[type=radio]');
    expect(radios.length).toBe(6);
    expect(el.querySelectorAll('fieldset app-promise-icon svg').length).toBe(6);
    expect(el.textContent).not.toContain('promesas de entrega que la tienda cumple');
    [...radios].find((r) => r.value === 'delivery')!.click();
    await fixture.whenStable();
    expect(el.querySelector('#icon-warning')?.textContent).toContain('Usa este ícono solo con promesas de entrega que la tienda cumple');
  });

  it('el hero elige entre imagen e ilustración', async () => {
    const { fixture, el } = await setup({ placement: 'hero' });
    expect(ids(el)).toContain('img');
    [...el.querySelectorAll<HTMLInputElement>('input[type=radio]')].find((r) => r.value === 'art')!.click();
    await fixture.whenStable();
    expect(ids(el)).toContain('art');
    expect(ids(el)).not.toContain('img');
  });

  it('al editar carga el banner por id y muestra quién lo creó', async () => {
    const adminGetHomeBanner = vi.fn(() => of(promise));
    const { el } = await setup({ bannerId: 'b1' }, { adminGetHomeBanner });
    expect(adminGetHomeBanner).toHaveBeenCalledWith('b1');
    expect(el.querySelector('h1')?.textContent).toContain('Editar banner');
    expect(el.textContent).toContain('Creado por ana@example.com');
    expect((el.querySelector('#title') as HTMLInputElement).value).toBe('Envío gratis');
    expect((el.querySelector('#placement') as HTMLSelectElement).value).toBe('promise');
  });

  it('si el banner no existe o fue eliminado, avisa en lugar de mostrar el formulario', async () => {
    const adminGetHomeBanner = () => throwError(() => new HttpErrorResponse({ status: 404, error: { title: 'banner no encontrado' } }));
    const { el } = await setup({ bannerId: 'b1' }, { adminGetHomeBanner });
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se encontró el banner');
    expect(el.querySelector('form')).toBeNull();
  });

  it('al guardar un alta vuelve a /home con el aviso', async () => {
    const adminCreateHomeBanner = vi.fn(() => of({ ...promise, id: 'b2', title: 'Pago seguro', icon: 'payment' }));
    const { fixture, el, type, settle } = await setup({ placement: 'promise' }, { adminCreateHomeBanner });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    [...el.querySelectorAll<HTMLInputElement>('fieldset input[type=radio]')].find((r) => r.value === 'payment')!.click();
    await fixture.whenStable();
    await type('title', 'Pago seguro');
    submit(el);
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent ?? null).toBeNull();
    expect(adminCreateHomeBanner).toHaveBeenCalledWith(expect.objectContaining({ placement: 'promise', icon: 'payment', title: 'Pago seguro' }));
    expect(navigate).toHaveBeenCalledWith(['/home'], { state: { notice: 'Se guardó «Pago seguro».' } });
  });

  it('al editar guarda con PUT por id; un segundo envío mientras se guarda no repite la petición', async () => {
    const pending = new Subject<AdminHomeBanner>();
    const adminUpdateHomeBanner = vi.fn(() => pending);
    const { el, settle } = await setup({ bannerId: 'b1' }, { adminUpdateHomeBanner });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    submit(el);
    submit(el);
    expect(adminUpdateHomeBanner).toHaveBeenCalledTimes(1);
    expect(adminUpdateHomeBanner).toHaveBeenCalledWith('b1', expect.objectContaining({ title: 'Envío gratis', icon: 'delivery' }));
    pending.next(promise);
    pending.complete();
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/home'], { state: { notice: 'Se guardó «Envío gratis».' } });
  });
});
