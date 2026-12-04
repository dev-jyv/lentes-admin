import { afterNextRender, ElementRef, Injector } from '@angular/core';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Tras el próximo render, enfoca y muestra el elemento (p. ej. el título de un formulario recién abierto). */
export function focusAfterRender(injector: Injector, target: () => ElementRef<HTMLElement> | HTMLElement | null | undefined) {
  afterNextRender(() => {
    const ref = target();
    const el = ref instanceof ElementRef ? ref.nativeElement : ref;
    if (!el) return;
    // Un encabezado o contenedor sin tabindex no recibe el foco: se le da -1 (enfocable solo por código).
    if (!el.hasAttribute('tabindex') && el.tabIndex < 0) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, { injector });
}

/** El H1 de la vista: respaldo cuando el control que abrió un panel ya no existe. */
export const pageHeading = () => document.querySelector<HTMLElement>('main h1');

/**
 * Devuelve el foco al control que abrió un panel o bloque en línea al cerrarlo (WCAG 2.4.3). Sin esto, cerrar
 * deja el foco en <body> y quien usa teclado o lector de pantalla vuelve al principio de la página.
 * `remember()` al abrir (el foco está en el botón pulsado); `restore()` al cerrar.
 */
export class ReturnFocus {
  private opener: HTMLElement | null = null;

  constructor(private readonly injector: Injector) {}

  remember(): void {
    const el = document.activeElement;
    this.opener = el instanceof HTMLElement && el !== document.body ? el : null;
  }

  /** Tras el render, al control que abrió; si ya no está en la página (o no se guardó), al respaldo. */
  restore(fallback: () => HTMLElement | null | undefined = pageHeading): void {
    const opener = this.opener;
    this.opener = null;
    afterNextRender(() => {
      const target = opener?.isConnected ? opener : fallback();
      if (!target) return;
      if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: false });
    }, { injector: this.injector });
  }
}
