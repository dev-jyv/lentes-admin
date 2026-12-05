import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminHomeBanner } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import HomeContent from './home';

const banner = (id: string, extra: Partial<AdminHomeBanner>): AdminHomeBanner => ({
  id, placement: 'hero', title: '', subtitle: null, cta_label: null, cta_href: null, image_url: null, image_alt: null,
  image_key: null, menu: null, slot: null, icon: null, art: null, position: 0, active: true, starts_at: null, ends_at: null,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: null, updated_by_email: null, ...extra,
});

const promo = banner('p1', { placement: 'promo_bar', title: 'Envío gratis', updated_at: '2026-12-04T18:30:00Z' });

async function setup(items: AdminHomeBanner[] = [], api: Record<string, unknown> = {}, answer = true) {
  const catalogs = testCatalogs();
  catalogs.lens_type[1] = { ...catalogs.lens_type[1], label: 'Para astigmatismo' };
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      {
        provide: DefaultService,
        useValue: {
          adminListHomeBanners: () => of({ items }),
          adminListHomeFeatured: () => of({ items: [] }),
          adminListCatalogs: () => of(catalogs),
          ...api,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(HomeContent);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, ask, settle };
}

const switchOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[role=switch]')!;
const trashOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!;

describe('Home (banners de toda la tienda)', () => {
  it('el alta y la edición son rutas; las secciones pasan su ubicación por query params', async () => {
    const { el } = await setup([promo]);
    expect(el.querySelector('a[href="/home/banners/nuevo"]')).not.toBeNull();
    expect(el.querySelector('a[href="/home/banners/p1/editar"]')?.getAttribute('aria-label')).toBe('Editar Envío gratis');
    expect(el.querySelector('a[href^="/home/banners/nuevo?"][href*="placement=menu_card"][href*="menu=frame"]')).not.toBeNull();
    expect(el.querySelector('a[href="/home/banners/nuevo?placement=promise"]')).not.toBeNull();
    expect(el.querySelector('form#banner')).toBeNull();
  });

  it('muestra quién creó y quién modificó; sin correo dice "Sin registro"', async () => {
    const { el } = await setup([promo]);
    const row = el.querySelector('[aria-labelledby="g-promo_bar"] tbody tr')!.textContent!;
    expect(row).toContain('ana@example.com');
    expect(row).toContain('Sin registro');
  });

  it('una celda vacía del mosaico abre el alta con su celda', async () => {
    const { el, settle } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    (el.querySelector('[aria-label="Agregar foto a Para astigmatismo"]') as HTMLButtonElement).click();
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/home/banners/nuevo'], { queryParams: { placement: 'mosaic', slot: 'lens_type:toric' } });
  });

  it('el interruptor pide confirmación y desactiva solo con PATCH active', async () => {
    const adminSetHomeBannerActive = vi.fn(() => of({ ...promo, active: false }));
    const { el, ask, settle } = await setup([promo], { adminSetHomeBannerActive });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('true');
    expect(switchOf(el).getAttribute('aria-label')).toBe('Activo: Envío gratis');
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar el banner?', danger: true }));
    expect(adminSetHomeBannerActive).toHaveBeenCalledWith('p1', { active: false });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «Envío gratis».');
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const adminSetHomeBannerActive = vi.fn();
    const adminDeleteHomeBanner = vi.fn();
    const { el, settle } = await setup([promo], { adminSetHomeBannerActive, adminDeleteHomeBanner }, false);
    switchOf(el).click();
    trashOf(el).click();
    await settle();
    expect(adminSetHomeBannerActive).not.toHaveBeenCalled();
    expect(adminDeleteHomeBanner).not.toHaveBeenCalled();
  });

  it('el bote confirma, elimina y quita la fila', async () => {
    const adminDeleteHomeBanner = vi.fn(() => of(null));
    const { el, ask, settle } = await setup([promo], { adminDeleteHomeBanner });
    expect(trashOf(el).getAttribute('aria-label')).toBe('Eliminar Envío gratis');
    trashOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar el banner?', danger: true }));
    expect(adminDeleteHomeBanner).toHaveBeenCalledWith('p1');
    expect(el.textContent).not.toContain('ana@example.com');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «Envío gratis».');
  });

  it('si ya estaba eliminado (404), quita la fila igual', async () => {
    const adminDeleteHomeBanner = () => throwError(() => new HttpErrorResponse({ status: 404 }));
    const { el, settle } = await setup([promo], { adminDeleteHomeBanner });
    trashOf(el).click();
    await settle();
    expect(el.querySelector('[role=alert]')).toBeNull();
    expect(el.querySelector('a[href="/home/banners/p1/editar"]')).toBeNull();
  });

  it('un 409 al activar una celda del mosaico se muestra como error', async () => {
    const cell = banner('m1', { placement: 'mosaic', slot: 'reorder', title: 'Repite', active: false });
    const adminSetHomeBannerActive = () =>
      throwError(() => new HttpErrorResponse({ status: 409, error: { title: 'Conflicto', detail: 'ya hay otro banner activo en la celda reorder' } }));
    const { el, settle } = await setup([cell], { adminSetHomeBannerActive });
    switchOf(el).click();
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('ya hay otro banner activo');
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
  });

  it('el mosaico muestra los 7 slots con su foto vigente o el aviso del bloque de color', async () => {
    const { el } = await setup([
      banner('t', { placement: 'mosaic', slot: 'lens_type:toric', image_url: 'https://cdn.test/t.jpg', image_alt: 'Tóricos' }),
      banner('f', { placement: 'mosaic', slot: 'frames', image_url: 'https://cdn.test/f.jpg', image_alt: 'Armazones', active: false }),
    ]);
    const grid = el.querySelector('app-mosaic-grid') as HTMLElement;
    expect(grid.querySelectorAll('button').length).toBe(7);
    expect(grid.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/t.jpg');
    // 5 celdas de foto sin banner vigente (el de armazones está inactivo); la de reposición no lleva foto.
    expect(grid.textContent?.match(/Sin foto: se muestra un bloque de color/g)?.length).toBe(5);
    expect(grid.querySelector('[aria-label="Cambiar foto de Para astigmatismo"]')).toBeTruthy();
  });

  it('marca hasta 4 tarjetas vigentes por menú como "se muestra"', async () => {
    const cards = [0, 1, 2, 3, 4].map((i) =>
      banner(`c${i}`, { placement: 'menu_card', menu: 'contact_lens', title: `Tarjeta ${i}`, position: i, cta_href: '/lentes', image_url: 'https://cdn.test/c.png' }));
    const { el } = await setup(cards);
    const section = el.querySelector('[aria-labelledby="g-menu_card"]') as HTMLElement;
    expect(section.textContent?.match(/se muestra/g)?.length).toBe(4);
  });
});
