import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { DefaultService } from '../../api/generated/default/default.service';
import Micas from './micas';

async function setup(tab?: string) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: DefaultService, useValue: { adminListLensPackages: () => of({ items: [] }), adminListLensTreatments: () => of({ items: [] }) } },
    ],
  });
  const fixture = TestBed.createComponent(Micas);
  if (tab) fixture.componentRef.setInput('pestana', tab);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const pressed = () => el.querySelector('.chip[aria-pressed=true]')?.textContent?.trim();
  return { el, pressed };
}

describe('Micas (pestaña desde ?pestana=)', () => {
  it('sin parámetro o con pestana=paquetes abre los paquetes', async () => {
    expect((await setup()).pressed()).toBe('Necesidades visuales');
    TestBed.resetTestingModule();
    expect((await setup('paquetes')).pressed()).toBe('Necesidades visuales');
  });

  it('con pestana=tratamientos abre los tratamientos', async () => {
    const { pressed, el } = await setup('tratamientos');
    expect(pressed()).toBe('Tratamientos');
    expect(el.textContent).toContain('Aún no hay tratamientos.');
  });
});
