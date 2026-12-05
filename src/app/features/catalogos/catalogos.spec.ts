import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import type { Catalogs } from '../../api/generated/model';
import { testCatalogs } from '../../core/catalogs.testing';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import Catalogos, { canDelete } from './catalogos';

const conflict = new HttpErrorResponse({ status: 409, error: { detail: 'Lo usan 3 productos: ocúltalo en su lugar' } });

/** Catálogo de prueba con auditoría en «Ojo de gato». */
const audited = (): Catalogs => {
  const c = testCatalogs();
  c.frame_shape = c.frame_shape.map((v) =>
    v.code === 'cat_eye' ? { ...v, created_by_email: 'ana@example.com', updated_at: '2026-12-04T18:30:00Z', updated_by_email: 'luis@example.com' } : v,
  );
  return c;
};

async function setup(catalogs: Catalogs, api: Record<string, unknown> = {}, answer = true, catalogo?: string) {
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      { provide: DefaultService, useValue: { adminListCatalogs: () => of(catalogs), ...api } },
    ],
  });
  const fixture = TestBed.createComponent(Catalogos);
  if (catalogo) fixture.componentRef.setInput('catalogo', catalogo);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  const tab = async (label: string) => {
    [...el.querySelectorAll<HTMLButtonElement>('.chip[aria-pressed]')].find((b) => b.textContent?.trim() === label)!.click();
    await settle();
  };
  const row = (label: string) => [...el.querySelectorAll('tbody tr')].find((r) => r.querySelector('td')?.textContent?.includes(label))!;
  return { fixture, el, ask, settle, tab, row };
}

const switchIn = (el: Element) => el.querySelector<HTMLButtonElement>('[role=switch]')!;

describe('Catálogos (lista)', () => {
  it('lista los 9 catálogos; Forma por omisión o el de ?catalogo=', async () => {
    const { el } = await setup(testCatalogs());
    expect(el.querySelectorAll('.chip[aria-pressed]').length).toBe(9);
    expect(el.querySelector('.chip[aria-pressed=true]')?.textContent?.trim()).toBe('Forma');

    TestBed.resetTestingModule();
    const color = await setup(testCatalogs(), {}, true, 'frame_color');
    expect(color.el.querySelector('.chip[aria-pressed=true]')?.textContent?.trim()).toBe('Color');
    expect(color.el.querySelector('tbody')?.textContent).toContain('Carey');
    expect(color.el.querySelector('a[href="/catalogos/frame_color/nuevo"]')).not.toBeNull();
    expect(color.el.querySelector('a[href="/catalogos/frame_color/black/editar"]')).not.toBeNull();
  });

  it('muestra quién creó y quién modificó; sin correo dice "Sin registro"', async () => {
    const { row } = await setup(audited());
    expect(row('Ojo de gato').textContent).toContain('ana@example.com');
    expect(row('Ojo de gato').textContent).toContain('luis@example.com');
    expect(row('Rectangular').textContent).toContain('Sin registro');
  });

  it('no permite crear en tipo de lente ni en reemplazo', async () => {
    const { el, tab } = await setup(testCatalogs());
    expect(el.querySelector('a[href="/catalogos/frame_shape/nuevo"]')).not.toBeNull();
    await tab('Tipo de lente');
    expect(el.querySelector('a[href$="/nuevo"]')).toBeNull();
    await tab('Reemplazo');
    expect(el.querySelector('a[href$="/nuevo"]')).toBeNull();
  });

  it('solo ofrece eliminar valores sin uso y que no son de sistema', () => {
    const v = testCatalogs().frame_shape[0];
    expect(canDelete(v)).toBe(true);
    expect(canDelete({ ...v, product_count: 2 })).toBe(false);
    expect(canDelete({ ...v, system: true })).toBe(false);
  });

  it('el interruptor pide confirmación y desactiva con PATCH de solo active', async () => {
    const patch = vi.fn((_k: string, code: string, body: { active?: boolean }) =>
      of({ ...testCatalogs().frame_shape.find((v) => v.code === code)!, ...body }));
    const { ask, settle, row, el } = await setup(testCatalogs(), { adminUpdateCatalogValue: patch });
    const sw = switchIn(row('Ojo de gato'));
    expect(sw.getAttribute('aria-label')).toBe('Activo: Ojo de gato');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    sw.click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar el valor?', danger: true }));
    expect(patch).toHaveBeenCalledWith('frame_shape', 'cat_eye', { active: false });
    expect(switchIn(row('Ojo de gato')).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «Ojo de gato».');
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const patch = vi.fn();
    const remove = vi.fn();
    const { settle, row } = await setup(testCatalogs(), { adminUpdateCatalogValue: patch, adminDeleteCatalogValue: remove }, false);
    switchIn(row('Rectangular')).click();
    row('Rectangular').querySelector<HTMLButtonElement>('[aria-label="Eliminar Rectangular"]')!.click();
    await settle();
    expect(patch).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('eliminar confirma, llama DELETE y quita la fila', async () => {
    const remove = vi.fn(() => of(undefined));
    const { ask, settle, el } = await setup(testCatalogs(), { adminDeleteCatalogValue: remove });
    el.querySelector<HTMLButtonElement>('[aria-label="Eliminar Rectangular"]')!.click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar el valor?', confirmLabel: 'Eliminar', danger: true }));
    expect(remove).toHaveBeenCalledWith('frame_shape', 'rectangular');
    expect(el.querySelector('tbody')?.textContent).not.toContain('Rectangular');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «Rectangular».');
  });

  it('si ya estaba eliminado (404) también lo quita; un 409 muestra el mensaje de la API y la fila se queda', async () => {
    const gone = await setup(testCatalogs(), { adminDeleteCatalogValue: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    gone.el.querySelector<HTMLButtonElement>('[aria-label="Eliminar Rectangular"]')!.click();
    await gone.settle();
    expect(gone.el.querySelector('tbody')?.textContent).not.toContain('Rectangular');

    TestBed.resetTestingModule();
    const failed = await setup(testCatalogs(), { adminDeleteCatalogValue: () => throwError(() => conflict) });
    failed.el.querySelector<HTMLButtonElement>('[aria-label="Eliminar Rectangular"]')!.click();
    await failed.settle();
    expect(failed.el.querySelector('[role=alert]')?.textContent).toContain('Lo usan 3 productos: ocúltalo en su lugar');
    expect(failed.el.querySelector('tbody')?.textContent).toContain('Rectangular');
  });

  it('reordena con los botones enviando el orden completo', async () => {
    const reorder = vi.fn((_k: string, body: { codes: string[] }) =>
      of({ items: body.codes.map((code, position) => ({ ...testCatalogs().frame_shape.find((v) => v.code === code)!, position })) }));
    const { el, settle } = await setup(testCatalogs(), { adminReorderCatalog: reorder });
    el.querySelector<HTMLButtonElement>('[aria-label="Subir Cuadrado"]')!.click();
    await settle();
    expect(reorder).toHaveBeenCalledWith('frame_shape', { codes: ['square', 'rectangular', 'round', 'oval', 'cat_eye'] });
    expect(el.querySelector('tbody tr td')?.textContent).toContain('Cuadrado');
  });
});
