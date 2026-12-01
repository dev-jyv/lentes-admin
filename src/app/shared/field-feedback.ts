import { afterRenderEffect, DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { fieldErrorText } from '../core/form-errors';

let seq = 0;

/**
 * Error en línea para cada `.field` con `[formField]`: tras tocar el campo (o intentar guardar)
 * marca `aria-invalid` y escribe el motivo debajo, enlazado con `aria-describedby`.
 * Se agrega al DOM a mano para no repetir el mismo bloque en cada campo de cada formulario.
 */
@Directive({ selector: '.field[formField]' })
export class FieldFeedback {
  private readonly formField = inject(FormField);
  private readonly el: HTMLElement = inject(ElementRef).nativeElement;
  private msg?: HTMLParagraphElement;

  constructor() {
    afterRenderEffect(() => {
      const s = this.formField.state();
      this.render(s.touched() && s.invalid() ? fieldErrorText(s.errors()) : null);
    });
    inject(DestroyRef).onDestroy(() => this.msg?.remove());
  }

  private render(text: string | null) {
    if (!text && !this.msg) return;
    if (!this.msg) {
      this.msg = document.createElement('p');
      this.msg.id = `${this.el.id || 'campo-' + ++seq}-error`;
      this.msg.className = 'field-error';
      // Si el campo vive en un envoltorio posicionado (p. ej. con botón de mostrar), el aviso va después de él.
      const anchor = this.el.parentElement?.classList.contains('relative') ? this.el.parentElement : this.el;
      anchor.after(this.msg);
    }
    this.msg.textContent = text ?? '';
    this.msg.hidden = !text;
    const ids = (this.el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== this.msg!.id);
    if (text) {
      this.el.setAttribute('aria-invalid', 'true');
      ids.unshift(this.msg.id);
    } else {
      this.el.removeAttribute('aria-invalid');
    }
    if (ids.length) this.el.setAttribute('aria-describedby', ids.join(' '));
    else this.el.removeAttribute('aria-describedby');
  }
}
