import { HttpErrorResponse } from '@angular/common/http';
import { Location } from '@angular/common';
import { Component, inject, Injector, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminLensTreatment } from '../../api/generated/model';
import { auditWho } from '../../core/audit';
import { formatDateTime } from '../../core/format';
import { move } from '../../core/images';
import { TREATMENT_ICON_LABEL, VISION_LABEL } from '../../core/lens-treatments';
import { formatMxn } from '../../core/money';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { ActiveSwitch } from '../../shared/active-switch';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { keepMoveFocus, ReturnFocus } from '../../shared/focus';

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

/**
 * Pestaña "Tratamientos" de Micas (SPEC 17): orden, activar/desactivar y eliminar (lógico). El alta y la edición
 * viven en /micas/tratamientos/nuevo y /micas/tratamientos/:id/editar.
 */
@Component({
  selector: 'app-lens-treatments',
  imports: [RouterLink, TPipe, ActiveSwitch],
  template: `
    <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg">{{ 'micas.tabs.treatments' | t }}</h2>
      <a routerLink="/micas/tratamientos/nuevo" class="btn btn-primary">{{ 'tratamientos.new' | t }}</a>
    </div>
    <p class="mb-4 max-w-3xl text-sm text-muted-foreground">{{ 'tratamientos.hint' | t }}</p>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>
    @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }
    @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }
    <div class="panel overflow-x-auto">
      <table class="data-table stack">
        <thead>
          <tr>
            <th scope="col">{{ 'tratamientos.treatment' | t }}</th>
            <th scope="col" class="text-right">{{ 'common.price' | t }}</th>
            <th scope="col">{{ 'audit.createdCol' | t }}</th>
            <th scope="col">{{ 'audit.updatedCol' | t }}</th>
            <th scope="col">{{ 'common.status' | t }}</th>
            <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (tr of treatments(); track tr.id; let i = $index) {
            <tr>
              <td class="min-w-44">
                {{ tr.name }} @if (tr.badge) { <span class="pill ml-1">{{ tr.badge }}</span> }
                <span class="mt-1 block text-xs font-normal text-muted-foreground">{{ iconLabel[tr.icon] }} · {{ visionsOf(tr) }}</span>
              </td>
              <td class="text-right font-semibold tabular-nums" [attr.data-label]="'common.price' | t">{{ money(tr.price_cents) }}</td>
              <td [attr.data-label]="'audit.createdCol' | t">
                <span>
                  <span class="block">{{ local(tr.created_by_email) }}<wbr />{{ domain(tr.created_by_email) }}</span>
                  <span class="block text-xs text-muted-foreground">{{ when(tr.created_at) }}</span>
                </span>
              </td>
              <td [attr.data-label]="'audit.updatedCol' | t">
                @if (tr.updated_at) {
                  <span>
                    <span class="block">{{ local(tr.updated_by_email) }}<wbr />{{ domain(tr.updated_by_email) }}</span>
                    <span class="block text-xs text-muted-foreground">{{ when(tr.updated_at) }}</span>
                  </span>
                } @else { — }
              </td>
              <td [attr.data-label]="'common.status' | t">
                <app-active-switch [checked]="tr.active" [label]="'tratamientos.activeLabel' | t: { name: tr.name }"
                  [disabled]="pending() === tr.id" (toggle)="toggleActive(tr)" />
              </td>
              <td class="actions space-x-2!">
                <button type="button" class="btn btn-secondary btn-icon align-middle" [attr.aria-label]="'micas.moveUp' | t: { name: tr.name }" [disabled]="i === 0 || reordering()" (click)="shift(i, -1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                <button type="button" class="btn btn-secondary btn-icon align-middle" [attr.aria-label]="'micas.moveDown' | t: { name: tr.name }" [disabled]="i === treatments().length - 1 || reordering()" (click)="shift(i, 1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                <a class="link" [routerLink]="['/micas/tratamientos', tr.id, 'editar']">{{ 'common.edit' | t }}</a>
                <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                  [attr.aria-label]="'tratamientos.deleteLabel' | t: { name: tr.name }" [disabled]="pending() === tr.id" (click)="remove(tr)">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                </button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="empty">{{ 'tratamientos.empty' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export default class LensTreatments implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly injector = inject(Injector);
  private readonly returnFocus = new ReturnFocus(this.injector);
  protected readonly treatments = signal<AdminLensTreatment[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega del formulario en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Tratamiento con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);
  /** Orden en curso: subir y bajar quedan deshabilitados para no enviar un orden viejo. */
  protected readonly reordering = signal(false);
  protected readonly iconLabel = TREATMENT_ICON_LABEL;
  protected readonly money = formatMxn;
  protected readonly when = formatDateTime;
  protected readonly trash = TRASH;

  async ngOnInit() {
    try {
      this.treatments.set((await firstValueFrom(this.api.adminListLensTreatments())).items);
    } catch (e) {
      this.loadError.set(problemMessage(e, t('tratamientos.loadFailed')));
    }
  }

  protected visionsOf(tr: AdminLensTreatment): string {
    return tr.vision_types.map((v) => VISION_LABEL[v] ?? v).join(', ');
  }

  /** Correo partido antes de la @ (con <wbr>) para que las columnas de auditoría no ensanchen la tabla. */
  protected local(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(0, at) : auditWho(email);
  }
  protected domain(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(at) : '';
  }

  protected async shift(index: number, dir: -1 | 1) {
    if (this.reordering()) return;
    const ids = move(this.treatments(), index, dir).map((x) => x.id);
    const refocus = keepMoveFocus(this.injector, dir);
    this.reordering.set(true);
    this.actionError.set(null);
    try {
      this.treatments.set((await firstValueFrom(this.api.adminReorderLensTreatments({ treatment_ids: ids }))).items);
    } catch (e) {
      // Otra persona pudo eliminar o crear uno: se recarga la lista para que el siguiente orden sea válido.
      this.actionError.set(problemMessage(e, t('common.reorderFailed')));
      await this.ngOnInit();
    } finally {
      this.reordering.set(false);
      refocus();
    }
  }

  protected async toggleActive(tr: AdminLensTreatment) {
    if (this.pending()) return;
    const activate = !tr.active;
    const key = activate ? 'activate' : 'deactivate';
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`tratamientos.${key}Title`),
      message: t(`tratamientos.${key}Message`, { name: tr.name }),
      confirmLabel: t(`tratamientos.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    await this.run(tr, t(`tratamientos.${key}Failed`), async () => {
      const saved = await firstValueFrom(this.api.adminSetLensTreatmentActive(tr.id, { active: activate }));
      this.treatments.update((list) => list.map((x) => (x.id === tr.id ? saved : x)));
      this.notice.set(t(`tratamientos.${key}d`, { name: tr.name }));
    });
  }

  protected async remove(tr: AdminLensTreatment) {
    if (this.pending()) return;
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('tratamientos.deleteTitle'),
      message: t('tratamientos.deleteMessage', { name: tr.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    await this.run(tr, t('tratamientos.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteLensTreatment(tr.id));
      } catch (e) {
        // Otra persona ya lo eliminó: el resultado es el mismo.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      this.treatments.update((list) => list.filter((x) => x.id !== tr.id));
      this.notice.set(t('tratamientos.deleted', { name: tr.name }));
    });
  }

  /** Corre una acción sobre una fila con su botón deshabilitado y devuelve el foco (al H1 si la fila ya no está). */
  private async run(tr: AdminLensTreatment, failed: string, action: () => Promise<void>) {
    this.pending.set(tr.id);
    this.actionError.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (e) {
      this.actionError.set(problemMessage(e, failed));
    } finally {
      this.pending.set(null);
      this.returnFocus.restore();
    }
  }
}
