import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import { VisionType } from '../../api/generated/model';
import type { AdminLensPackage } from '../../api/generated/model';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import LensPackages from './paquetes';

const pkg = (id: string, name: string, extra: Partial<AdminLensPackage> = {}): AdminLensPackage => ({
  id, name, slug: id, description: null, vision_type: VisionType.single_vision, requires_prescription: true, price_cents: 50000,
  badge: null, position: 0, active: true,
  created_at: '2026-12-01T16:00:00Z', created_by_email: 'ana@example.com', updated_at: '2026-12-04T18:30:00Z', updated_by_email: null,
  ...extra,
});

async function setup(api: Record<string, unknown> = {}, answer = true, items = [pkg('mono', 'Monofocal')]) {
  const ask = vi.fn(async () => answer);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ConfirmDialog, useValue: { ask } },
      { provide: DefaultService, useValue: { adminListLensPackages: () => of({ items }), ...api } },
    ],
  });
  const fixture = TestBed.createComponent(LensPackages);
  const settle = async () => {
    for (let i = 0; i < 3; i++) await fixture.whenStable();
  };
  await settle();
  return { fixture, el: fixture.nativeElement as HTMLElement, ask, settle };
}

const switchOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[role=switch]')!;
const trashOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!;

describe('Paquetes de micas (lista)', () => {
  it('muestra tipo y receta, quién creó y quién modificó, y enlaza al alta y la edición', async () => {
    const { el } = await setup();
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('Monofocal');
    expect(row).toContain('Con receta');
    expect(row).toContain('ana@example.com');
    expect(row).toContain('Sin registro');
    expect(el.querySelector('a[href="/micas/paquetes/mono/editar"]')).not.toBeNull();
    expect(el.querySelector('a[href="/micas/paquetes/nuevo"]')).not.toBeNull();
  });

  it('el interruptor pide confirmación y desactiva solo con PATCH active', async () => {
    const adminSetLensPackageActive = vi.fn(() => of(pkg('mono', 'Monofocal', { active: false })));
    const { el, ask, settle } = await setup({ adminSetLensPackageActive });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('true');
    expect(switchOf(el).getAttribute('aria-label')).toBe('Activo: Monofocal');
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Desactivar el paquete?', confirmLabel: 'Desactivar', danger: true }));
    expect(adminSetLensPackageActive).toHaveBeenCalledWith('mono', { active: false });
    expect(switchOf(el).getAttribute('aria-checked')).toBe('false');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se desactivó «Monofocal».');
  });

  it('activar un paquete inactivo pide confirmación sin estilo de peligro', async () => {
    const adminSetLensPackageActive = vi.fn(() => of(pkg('mono', 'Monofocal')));
    const { el, ask, settle } = await setup({ adminSetLensPackageActive }, true, [pkg('mono', 'Monofocal', { active: false })]);
    switchOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Activar el paquete?', danger: false }));
    expect(adminSetLensPackageActive).toHaveBeenCalledWith('mono', { active: true });
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se activó «Monofocal».');
  });

  it('si se cancela la confirmación no llama a la API', async () => {
    const adminSetLensPackageActive = vi.fn();
    const adminDeleteLensPackage = vi.fn();
    const { el, settle } = await setup({ adminSetLensPackageActive, adminDeleteLensPackage }, false);
    switchOf(el).click();
    await settle();
    trashOf(el).click();
    await settle();
    expect(adminSetLensPackageActive).not.toHaveBeenCalled();
    expect(adminDeleteLensPackage).not.toHaveBeenCalled();
    expect(switchOf(el).getAttribute('aria-checked')).toBe('true');
  });

  it('eliminar confirma, llama DELETE y quita la fila', async () => {
    const adminDeleteLensPackage = vi.fn(() => of(undefined));
    const { el, ask, settle } = await setup({ adminDeleteLensPackage });
    expect(trashOf(el).getAttribute('aria-label')).toBe('Eliminar Monofocal');
    trashOf(el).click();
    await settle();
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: '¿Eliminar el paquete?', confirmLabel: 'Eliminar', danger: true }));
    expect(adminDeleteLensPackage).toHaveBeenCalledWith('mono');
    expect(el.querySelector('tbody')?.textContent).toContain('Aún no hay paquetes de micas.');
    expect(el.querySelector('[role=status]')?.textContent).toContain('Se eliminó «Monofocal».');
  });

  it('si ya estaba eliminado (404) también lo quita; otro error se muestra y la fila se queda', async () => {
    const gone = await setup({ adminDeleteLensPackage: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
    trashOf(gone.el).click();
    await gone.settle();
    expect(gone.el.querySelector('tbody')?.textContent).toContain('Aún no hay paquetes de micas.');

    TestBed.resetTestingModule();
    const failed = await setup({ adminDeleteLensPackage: () => throwError(() => new HttpErrorResponse({ status: 500 })) });
    trashOf(failed.el).click();
    await failed.settle();
    expect(failed.el.querySelector('[role=alert]')?.textContent).toContain('No se pudo eliminar el paquete.');
    expect(failed.el.querySelector('tbody')?.textContent).toContain('Monofocal');
  });

  it('las flechas reordenan con la lista completa', async () => {
    const items = [pkg('a', 'A'), pkg('b', 'B')];
    const adminReorderLensPackages = vi.fn(() => of({ items: [items[1], items[0]] }));
    const { el, settle } = await setup({ adminReorderLensPackages }, true, items);
    el.querySelector<HTMLButtonElement>('button[aria-label="Bajar A"]')!.click();
    await settle();
    expect(adminReorderLensPackages).toHaveBeenCalledWith({ package_ids: ['b', 'a'] });
    expect(el.querySelector('tbody tr')!.textContent).toContain('B');
  });

  it('tras reordenar, el foco sigue en el paquete movido (y no cae en <body>)', async () => {
    const items = [pkg('a', 'A'), pkg('b', 'B')];
    const adminReorderLensPackages = vi.fn(() => of({ items: [items[1], items[0]] }));
    const { el, settle } = await setup({ adminReorderLensPackages }, true, items);
    document.body.appendChild(el);
    const down = el.querySelector<HTMLButtonElement>('button[aria-label="Bajar A"]')!;
    down.focus();
    down.click();
    await settle();
    // A quedó al final: "Bajar A" está deshabilitado, así que el foco pasa a "Subir A".
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Subir A');
    el.remove();
  });
});
