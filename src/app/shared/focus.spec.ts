import { ApplicationRef, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { activeControl, ReturnFocus } from './focus';

describe('ReturnFocus', () => {
  afterEach(() => document.body.replaceChildren());

  function setup() {
    const opener = document.createElement('button');
    opener.textContent = 'Eliminar';
    const other = document.createElement('button');
    document.body.append(opener, other);
    const injector = TestBed.inject(Injector);
    const appRef = TestBed.inject(ApplicationRef);
    return { opener, other, rf: new ReturnFocus(injector), appRef };
  }

  it('devuelve el foco al control enfocado al abrir', async () => {
    const { opener, other, rf, appRef } = setup();
    opener.focus();
    rf.remember();
    other.focus();
    rf.restore();
    appRef.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(document.activeElement).toBe(opener);
  });

  it('Safari: si pulsar no enfocó el botón (foco en <body>), usa el último control pulsado', async () => {
    const { opener, rf, appRef } = setup();
    const icon = document.createElement('span');
    opener.append(icon);
    (document.activeElement as HTMLElement | null)?.blur();
    icon.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(document.activeElement).toBe(document.body);
    rf.remember();
    rf.restore();
    appRef.tick();
    await appRef.whenStable();
    expect(document.activeElement).toBe(opener);
  });

  it('Safari: si pulsar dejó el foco en un ancestro (<main tabindex=-1>), usa el control pulsado', async () => {
    const main = document.createElement('main');
    main.tabIndex = -1;
    const opener = document.createElement('button');
    main.append(opener);
    document.body.append(main);
    const rf = new ReturnFocus(TestBed.inject(Injector));
    const appRef = TestBed.inject(ApplicationRef);
    opener.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    main.focus();
    rf.remember();
    rf.restore();
    appRef.tick();
    await appRef.whenStable();
    expect(document.activeElement).toBe(opener);
  });

  it('olvida el control pulsado cuando se sigue con el teclado', () => {
    const { opener } = setup();
    (document.activeElement as HTMLElement | null)?.blur();
    opener.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(activeControl()).toBeNull();
  });

  it('un contenedor con tabindex=-1 o un control deshabilitado no cuentan como control pulsado', () => {
    const main = document.createElement('main');
    main.tabIndex = -1;
    const text = document.createElement('p');
    const off = document.createElement('button');
    off.disabled = true;
    main.append(text, off);
    document.body.append(main);
    (document.activeElement as HTMLElement | null)?.blur();
    for (const target of [text, off]) {
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(activeControl()).toBeNull();
    }
  });
});
