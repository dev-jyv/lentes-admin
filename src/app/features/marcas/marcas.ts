import { Component, inject, Injector, OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminBrand } from '../../api/generated/model';
import { auditWho } from '../../core/audit';
import { formatDateTime } from '../../core/format';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { ActiveSwitch } from '../../shared/active-switch';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { ReturnFocus } from '../../shared/focus';

/** Error con un mensaje ya listo para mostrarse (en lugar del detalle técnico de la API). */
class Explained extends Error {}

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

/** Lista de marcas (activas e inactivas): alta y edición en sus rutas, activar/desactivar y eliminar aquí. */
@Component({
  selector: 'app-marcas',
  imports: [RouterLink, TPipe, ActiveSwitch],
  template: `
    <div class="page-head">
      <h1 class="page-title">{{ 'nav.marcas' | t }}</h1>
      <a routerLink="/marcas/nueva" class="btn btn-primary">{{ 'marcas.new' | t }}</a>
    </div>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>
    @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }
    @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }
    <div class="panel overflow-x-auto">
      <table class="data-table stack">
        <thead>
          <tr>
            <th scope="col">{{ 'marcas.brand' | t }}</th>
            <th scope="col">{{ 'audit.createdCol' | t }}</th>
            <th scope="col">{{ 'audit.updatedCol' | t }}</th>
            <th scope="col">{{ 'common.status' | t }}</th>
            <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (b of brands(); track b.id) {
            <tr>
              <td class="min-w-44">
                {{ b.name }}
                <span class="optic mt-1 block text-xs font-normal text-muted-foreground">{{ b.slug }}</span>
              </td>
              <td [attr.data-label]="'audit.createdCol' | t">
                <span>
                  <span class="block">{{ local(b.created_by_email) }}<wbr />{{ domain(b.created_by_email) }}</span>
                  <span class="block text-xs text-muted-foreground">{{ when(b.created_at) }}</span>
                </span>
              </td>
              <td [attr.data-label]="'audit.updatedCol' | t">
                @if (b.updated_at) {
                  <span>
                    <span class="block">{{ local(b.updated_by_email) }}<wbr />{{ domain(b.updated_by_email) }}</span>
                    <span class="block text-xs text-muted-foreground">{{ when(b.updated_at) }}</span>
                  </span>
                } @else { — }
              </td>
              <td [attr.data-label]="'common.status' | t">
                <app-active-switch [checked]="b.active" [label]="'marcas.activeLabel' | t: { name: b.name }"
                  [disabled]="pending() === b.id" (toggle)="toggleActive(b)" />
              </td>
              <td class="actions space-x-3!">
                <a class="link" [routerLink]="['/marcas', b.id, 'editar']">{{ 'common.edit' | t }}</a>
                <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                  [attr.aria-label]="'marcas.deleteLabel' | t: { name: b.name }" [disabled]="pending() === b.id" (click)="remove(b)">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                </button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">{{ 'marcas.empty' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export default class Marcas implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly returnFocus = new ReturnFocus(inject(Injector));
  protected readonly brands = signal<AdminBrand[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega de /marcas/nueva o /editar en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Marca con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);
  /** Correo partido antes de la @ (con <wbr>) para que las columnas de auditoría no ensanchen la tabla. */
  protected local(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(0, at) : auditWho(email);
  }
  protected domain(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(at) : '';
  }
  protected readonly when = formatDateTime;
  protected readonly trash = TRASH;

  async ngOnInit() {
    try {
      const res = await firstValueFrom(this.api.adminListBrands());
      this.brands.set(res.items);
    } catch (e) {
      this.loadError.set(problemMessage(e, t('marcas.loadFailed')));
    }
  }

  protected async toggleActive(b: AdminBrand) {
    if (this.pending()) return;
    const activate = !b.active;
    const key = activate ? 'activate' : 'deactivate';
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`marcas.${key}Title`),
      message: t(`marcas.${key}Message`, { name: b.name }),
      confirmLabel: t(`marcas.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    await this.run(b, t(`marcas.${key}Failed`), async () => {
      const saved = await firstValueFrom(this.api.adminSetBrandActive(b.id, { active: activate }));
      this.brands.update((list) => list.map((x) => (x.id === b.id ? saved : x)));
      this.notice.set(t(`marcas.${key}d`, { name: b.name }));
    });
  }

  protected async remove(b: AdminBrand) {
    if (this.pending()) return;
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('marcas.deleteTitle'),
      message: t('marcas.deleteMessage', { name: b.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    const drop = () => this.brands.update((list) => list.filter((x) => x.id !== b.id));
    await this.run(b, t('marcas.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteBrand(b.id));
      } catch (e) {
        // Con productos no se elimina: se explica qué hacer en lugar del mensaje técnico.
        if (e instanceof HttpErrorResponse && e.status === 409) throw new Explained(t('marcas.deleteInUse', { name: b.name }));
        // Otra persona ya la eliminó: el resultado es el mismo.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      drop();
      this.notice.set(t('marcas.deleted', { name: b.name }));
    });
  }

  /** Corre una acción sobre una fila con su botón deshabilitado y devuelve el foco (al H1 si la fila ya no está). */
  private async run(b: AdminBrand, failed: string, action: () => Promise<void>) {
    this.pending.set(b.id);
    this.actionError.set(null);
    this.notice.set(null);
    try {
      await action();
    } catch (e) {
      this.actionError.set(e instanceof Explained ? e.message : problemMessage(e, failed));
    } finally {
      this.pending.set(null);
      this.returnFocus.restore();
    }
  }
}
