import { Component, input, output } from '@angular/core';
import { TPipe } from '../core/i18n';

/**
 * Interruptor Activo/Inactivo para las tablas del panel. No cambia nada por sí mismo: emite `toggle` y la
 * página confirma y llama a la API. El estado se lee también en texto, no solo por el color.
 */
@Component({
  selector: 'app-active-switch',
  imports: [TPipe],
  template: `
    <button type="button" role="switch" class="switch-row" [attr.aria-checked]="checked()" [attr.aria-label]="label()"
      [disabled]="disabled()" [attr.aria-busy]="disabled() || null" (click)="toggle.emit()">
      <span class="switch" aria-hidden="true"><span class="switch-thumb"></span></span>
      <span aria-hidden="true">{{ checked() ? ('common.active' | t) : ('common.inactive' | t) }}</span>
    </button>
  `,
})
export class ActiveSwitch {
  readonly checked = input.required<boolean>();
  /** Nombre accesible, p. ej. "Activo: Acuvue Oasys". */
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly toggle = output<void>();
}
