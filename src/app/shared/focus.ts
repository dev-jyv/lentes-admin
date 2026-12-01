import { afterNextRender, ElementRef, Injector } from '@angular/core';

/** Tras el próximo render, enfoca y muestra el elemento (p. ej. el título de un formulario recién abierto). */
export function focusAfterRender(injector: Injector, target: () => ElementRef<HTMLElement> | undefined) {
  afterNextRender(() => {
    const el = target()?.nativeElement;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, { injector });
}
