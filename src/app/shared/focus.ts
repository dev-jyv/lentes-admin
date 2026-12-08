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

// Safari (WebKit) no enfoca un botón, enlace o interruptor al pulsarlo con el ratón: el foco va al ancestro
// enfocable más cercano (<main tabindex="-1">) o a <body>. Se recuerda el último control pulsado para saber quién
// abrió un panel o una ventana.
// Solo controles: no contenedores con tabindex="-1" (<main>, el H1 de focusAfterRender) ni controles deshabilitados.
const CONTROL = 'button, a[href], input, select, textarea, [role="switch"], [tabindex]:not([tabindex="-1"])';
let lastPressed: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const control = e.target instanceof Element ? e.target.closest<HTMLElement>(CONTROL) : null;
      lastPressed = control?.matches(':disabled') ? null : control;
    },
    { capture: true },
  );
  // Quien sigue con el teclado ya no usa el último control pulsado con el ratón.
  document.addEventListener('keydown', () => (lastPressed = null), { capture: true });
}

/**
 * El control que la persona acaba de usar: el enfocado o, si el foco quedó en un ancestro suyo (Safari, ver arriba),
 * el último pulsado.
 */
export function activeControl(): HTMLElement | null {
  const el = document.activeElement;
  const pressed = lastPressed?.isConnected ? lastPressed : null;
  if (pressed && (!el || (el !== pressed && el.contains(pressed)))) return pressed;
  return el instanceof HTMLElement && el !== document.body ? el : pressed;
}

/**
 * Devuelve el foco al control que abrió un panel o bloque en línea al cerrarlo (WCAG 2.4.3). Sin esto, cerrar
 * deja el foco en <body> y quien usa teclado o lector de pantalla vuelve al principio de la página.
 * `remember()` al abrir (el foco está en el botón pulsado); `restore()` al cerrar.
 */
export class ReturnFocus {
  private opener: HTMLElement | null = null;

  constructor(private readonly injector: Injector) {}

  remember(): void {
    this.opener = activeControl();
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

/**
 * Botones "Subir/Bajar" de una lista ordenable: al reordenar, la fila se mueve en el DOM y el botón queda
 * deshabilitado mientras responde la API; en ambos casos el navegador manda el foco a <body> (WCAG 2.4.3).
 * Llamar al pulsar (el foco está en el botón) y ejecutar lo que devuelve al terminar: el foco vuelve al mismo
 * botón del elemento movido (se busca por su aria-label, que nombra al elemento) o, si quedó deshabilitado en
 * un extremo de la lista, al de la dirección contraria.
 */
export function keepMoveFocus(injector: Injector, dir: -1 | 1): () => void {
  const pressed = document.activeElement;
  const label = pressed instanceof HTMLButtonElement ? pressed.getAttribute('aria-label') : null;
  return () => {
    if (!label) return;
    afterNextRender(() => {
      const same = document.querySelector<HTMLButtonElement>(`button[aria-label="${label.replace(/["\\]/g, "\\$&")}"]`);
      const other = (dir < 0 ? same?.nextElementSibling : same?.previousElementSibling) as HTMLButtonElement | null | undefined;
      const target = same && !same.disabled ? same : other instanceof HTMLButtonElement && !other.disabled ? other : null;
      if (target && document.activeElement !== target) target.focus();
    }, { injector });
  };
}
