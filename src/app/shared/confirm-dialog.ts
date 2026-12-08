import { afterRenderEffect, Component, ElementRef, inject, Service, signal, viewChild } from '@angular/core';
import { TPipe } from '../core/i18n';
import { activeControl } from './focus';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  /** Acción destructiva (eliminar, desactivar): botón rojo. */
  danger?: boolean;
}

/**
 * Confirmación antes de una acción (eliminar, activar o desactivar). Una sola ventana para todo el panel:
 * `ask()` resuelve `true` al confirmar y `false` al cancelar, cerrar con Escape o abrir otra.
 */
@Service()
export class ConfirmDialog {
  readonly request = signal<ConfirmOptions | null>(null);
  private resolve: ((ok: boolean) => void) | null = null;

  ask(options: ConfirmOptions): Promise<boolean> {
    this.resolve?.(false);
    this.request.set(options);
    return new Promise((resolve) => (this.resolve = resolve));
  }

  settle(ok: boolean): void {
    const resolve = this.resolve;
    this.resolve = null;
    this.request.set(null);
    resolve?.(ok);
  }
}

/**
 * La ventana, montada una vez en el shell. `<dialog>` modal nativo: atrapa el foco, deja inerte el resto de
 * la página y Escape la cierra. El foco empieza en "Cancelar" para que Enter no confirme por accidente.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [TPipe],
  template: `
    <dialog #dialog class="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-message" (close)="dismissed()">
      @if (confirm.request(); as r) {
        <h2 id="confirm-title" class="text-lg">{{ r.title }}</h2>
        <p id="confirm-message" class="mt-2 text-sm text-pretty text-muted-foreground">{{ r.message }}</p>
        <div class="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" autofocus (click)="confirm.settle(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn" [class]="r.danger ? 'btn-danger' : 'btn-primary'" (click)="confirm.settle(true)">{{ r.confirmLabel }}</button>
        </div>
      }
    </dialog>
  `,
})
export class ConfirmDialogHost {
  protected readonly confirm = inject(ConfirmDialog);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private opener: HTMLElement | null = null;

  constructor() {
    // Después de pintar el contenido, para que showModal() encuentre el botón con autofocus.
    afterRenderEffect(() => {
      const el = this.dialog().nativeElement;
      const open = this.confirm.request() !== null;
      if (open && !el.open) {
        this.opener = activeControl();
        el.showModal();
      } else if (!open && el.open) {
        el.close();
        this.returnFocus();
      }
    });
  }

  /**
   * Al cerrar, `<dialog>` devuelve el foco al elemento enfocado antes de abrir. En Safari pulsar un botón no lo
   * enfoca, así que no hay a quién devolverlo y el foco se pierde: se devuelve al control que abrió la ventana.
   */
  private returnFocus() {
    const opener = this.opener;
    this.opener = null;
    if (!opener?.isConnected) return;
    const active = document.activeElement;
    // Perdido: en <body>, en un ancestro del control (<main>) o todavía dentro de la ventana ya cerrada.
    const lost = !active || (active !== opener && active.contains(opener)) || this.dialog().nativeElement.contains(active);
    if (lost) opener.focus();
  }

  /** Escape o cierre del navegador: cuenta como cancelar. */
  protected dismissed() {
    if (this.confirm.request()) this.confirm.settle(false);
    this.returnFocus();
  }
}
