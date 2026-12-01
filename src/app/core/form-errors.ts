import type { FieldTree } from '@angular/forms/signals';
import { t } from './i18n';

/** Lo mínimo de un error de Signal Forms que el panel sabe explicar. */
export interface FieldErrorLike {
  kind: string;
  message?: string;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
}

/** Texto del primer error de un campo, en español; los validadores con `message` propio mandan. */
export function fieldErrorText(errors: readonly FieldErrorLike[]): string | null {
  const e = errors[0];
  if (!e) return null;
  if (e.message) return e.message;
  switch (e.kind) {
    case 'required':
      return t('forms.required');
    case 'min':
      return t('forms.min', { min: e.min });
    case 'max':
      return t('forms.max', { max: e.max });
    case 'minLength':
      return t('forms.minLength', { min: e.minLength });
    case 'maxLength':
      return t('forms.maxLength', { max: e.maxLength });
    default:
      return t('forms.invalid');
  }
}

/**
 * Al enviar: si el formulario es válido devuelve true. Si no, marca todos los campos como tocados
 * (así cada uno muestra su error) y lleva el foco al primero con error.
 */
export function revealErrors(form: FieldTree<unknown>): boolean {
  const state = form();
  if (!state.invalid()) return true;
  state.markAsTouched();
  state.errorSummary()[0]?.fieldTree().focusBoundControl();
  return false;
}
