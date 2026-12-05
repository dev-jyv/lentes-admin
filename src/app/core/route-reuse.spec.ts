import { Component, inject, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouteReuseStrategy, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { ParamsRouteReuseStrategy, sameParams } from './route-reuse';

let created = 0;
@Component({ template: '{{ id() }}' })
class Editor {
  readonly id = input<string>();
  constructor() {
    created++;
  }
}
@Component({ template: '' })
class List {
  readonly router = inject(Router);
}

describe('ParamsRouteReuseStrategy', () => {
  it('compara parámetros por valor', () => {
    expect(sameParams({ id: 'a' }, { id: 'a' })).toBe(true);
    expect(sameParams({ id: 'a' }, { id: 'b' })).toBe(false);
    expect(sameParams({}, { id: 'a' })).toBe(false);
  });

  it('otro :id en la misma ruta crea un componente nuevo; los query params no', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'x/:id/editar', component: Editor }, { path: 'lista', component: List }], withComponentInputBinding()),
        { provide: RouteReuseStrategy, useClass: ParamsRouteReuseStrategy },
      ],
    });
    const harness = await RouterTestingHarness.create();
    created = 0;
    await harness.navigateByUrl('/x/a/editar');
    expect(harness.routeNativeElement?.textContent).toBe('a');
    await harness.navigateByUrl('/x/b/editar');
    expect(harness.routeNativeElement?.textContent).toBe('b');
    expect(created).toBe(2);
    await harness.navigateByUrl('/x/b/editar?pestana=1');
    expect(created).toBe(2);
  });
});
