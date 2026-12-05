import { Component, inject, Injector, OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminLensPackage } from '../../api/generated/model';
import { auditWho } from '../../core/audit';
import { formatDateTime } from '../../core/format';
import { move } from '../../core/images';
import { VISION_LABEL } from '../../core/lens-treatments';
import { formatMxn } from '../../core/money';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { ActiveSwitch } from '../../shared/active-switch';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { keepMoveFocus, ReturnFocus } from '../../shared/focus';

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

/**
 * Pestaña "Necesidades visuales" de Micas: la lista de paquetes de micas, con su orden, interruptor de activo y
 * botón de eliminar. El alta y la edición viven en /micas/paquetes/nuevo y /micas/paquetes/:id/editar.
 */
@Component({
  selector: 'app-lens-packages',
  imports: [RouterLink, TPipe, ActiveSwitch],
  template: `
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg">{{ 'micas.tabs.packages' | t }}</h2>
      <a routerLink="/micas/paquetes/nuevo" class="btn btn-primary">{{ 'micas.new' | t }}</a>
    </div>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>
    @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }
    @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }
    <div class="panel overflow-x-auto">
      <table class="data-table stack">
        <thead>
          <tr>
            <th scope="col">{{ 'micas.package' | t }}</th>
            <th scope="col" class="text-right">{{ 'common.price' | t }}</th>
            <th scope="col">{{ 'audit.createdCol' | t }}</th>
            <th scope="col">{{ 'audit.updatedCol' | t }}</th>
            <th scope="col">{{ 'common.status' | t }}</th>
            <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (p of packages(); track p.id; let i = $index) {
            <tr>
              <td class="min-w-44">
                {{ p.name }} @if (p.badge) { <span class="pill ml-1">{{ p.badge }}</span> }
                <span class="mt-1 block text-xs font-normal text-muted-foreground">
                  {{ visionLabel[p.vision_type] }} · {{ p.requires_prescription ? ('micas.withRx' | t) : ('micas.withoutRx' | t) }}
                </span>
              </td>
              <td class="text-right font-semibold tabular-nums" [attr.data-label]="'common.price' | t">{{ money(p.price_cents) }}</td>
              <td [attr.data-label]="'audit.createdCol' | t">
                <span>
                  <span class="block">{{ local(p.created_by_email) }}<wbr />{{ domain(p.created_by_email) }}</span>
                  <span class="block text-xs text-muted-foreground">{{ when(p.created_at) }}</span>
                </span>
              </td>
              <td [attr.data-label]="'audit.updatedCol' | t">
                @if (p.updated_at) {
                  <span>
                    <span class="block">{{ local(p.updated_by_email) }}<wbr />{{ domain(p.updated_by_email) }}</span>
                    <span class="block text-xs text-muted-foreground">{{ when(p.updated_at) }}</span>
                  </span>
                } @else { — }
              </td>
              <td [attr.data-label]="'common.status' | t">
                <app-active-switch [checked]="p.active" [label]="'micas.activeLabel' | t: { name: p.name }"
                  [disabled]="pending() === p.id" (toggle)="toggleActive(p)" />
              </td>
              <td class="actions space-x-3!">
                <span class="inline-flex gap-1 align-middle">
                  <button type="button" class="btn btn-secondary btn-icon" [attr.aria-label]="'micas.moveUp' | t: { name: p.name }" [disabled]="i === 0 || reordering()" (click)="shift(i, -1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                  <button type="button" class="btn btn-secondary btn-icon" [attr.aria-label]="'micas.moveDown' | t: { name: p.name }" [disabled]="i === packages().length - 1 || reordering()" (click)="shift(i, 1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                </span>
                <a class="link" [routerLink]="['/micas/paquetes', p.id, 'editar']">{{ 'common.edit' | t }}</a>
                <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                  [attr.aria-label]="'micas.deleteLabel' | t: { name: p.name }" [disabled]="pending() === p.id" (click)="remove(p)">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                </button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="empty">{{ 'micas.empty' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export default class LensPackages implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly injector = inject(Injector);
  private readonly returnFocus = new ReturnFocus(this.injector);
  protected readonly packages = signal<AdminLensPackage[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega de /micas/paquetes/nuevo o /editar en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Paquete con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);
  protected readonly reordering = signal(false);
  protected readonly visionLabel = VISION_LABEL;
  protected readonly money = formatMxn;
  protected readonly when = formatDateTime;
  protected readonly trash = TRASH;
  /** Correo partido antes de la @ (con <wbr>) para que las columnas de auditoría no ensanchen la tabla. */
  protected local(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(0, at) : auditWho(email);
  }
  protected domain(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(at) : '';
  }

  async ngOnInit() {
    try {
      this.packages.set((await firstValueFrom(this.api.adminListLensPackages())).items);
    } catch (e) {
      this.loadError.set(problemMessage(e, t('micas.loadFailed')));
    }
  }

  protected async shift(index: number, dir: -1 | 1) {
    if (this.reordering()) return;
    const ids = move(this.packages(), index, dir).map((p) => p.id);
    const refocus = keepMoveFocus(this.injector, dir);
    this.reordering.set(true);
    try {
      this.packages.set((await firstValueFrom(this.api.adminReorderLensPackages({ package_ids: ids }))).items);
    } catch (e) {
      this.loadError.set(problemMessage(e, t('common.reorderFailed')));
    } finally {
      this.reordering.set(false);
      refocus();
    }
  }

  protected async toggleActive(p: AdminLensPackage) {
    if (this.pending()) return;
    const activate = !p.active;
    const key = activate ? 'activate' : 'deactivate';
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`micas.${key}Title`),
      message: t(`micas.${key}Message`, { name: p.name }),
      confirmLabel: t(`micas.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    await this.run(p, t(`micas.${key}Failed`), async () => {
      const saved = await firstValueFrom(this.api.adminSetLensPackageActive(p.id, { active: activate }));
      this.packages.update((list) => list.map((x) => (x.id === p.id ? saved : x)));
      this.notice.set(t(`micas.${key}d`, { name: p.name }));
    });
  }

  protected async remove(p: AdminLensPackage) {
    if (this.pending()) return;
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('micas.deleteTitle'),
      message: t('micas.deleteMessage', { name: p.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    await this.run(p, t('micas.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteLensPackage(p.id));
      } catch (e) {
        // Otra persona ya lo eliminó: el resultado es el mismo.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      this.packages.update((list) => list.filter((x) => x.id !== p.id));
      this.notice.set(t('micas.deleted', { name: p.name }));
    });
  }

  /** Corre una acción sobre una fila con sus controles deshabilitados y devuelve el foco (al H1 si la fila ya no está). */
  private async run(p: AdminLensPackage, failed: string, action: () => Promise<void>) {
    this.pending.set(p.id);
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
