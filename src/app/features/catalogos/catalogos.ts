import { Component, computed, inject, Injector, input, linkedSignal, OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { CatalogKind } from '../../api/generated/model';
import type { CatalogValue } from '../../api/generated/model';
import { auditWho } from '../../core/audit';
import { CATALOG_KINDS, CatalogStore, isFixedCatalog } from '../../core/catalogs';
import { formatDateTime } from '../../core/format';
import { move } from '../../core/images';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { ActiveSwitch } from '../../shared/active-switch';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { keepMoveFocus, ReturnFocus } from '../../shared/focus';

export const KIND_LABEL: Record<CatalogKind, string> = t('catalogos.kinds', { returnObjects: true });

/** El catálogo de `?catalogo=` (o de la ruta del formulario), si es uno de los 9. */
export const toKind = (value: string | null | undefined): CatalogKind | null =>
  CATALOG_KINDS.find((k) => k === value) ?? null;

/** Un valor se puede eliminar solo si no es de sistema y ningún producto lo usa; si no, se desactiva. */
export const canDelete = (v: CatalogValue): boolean => !v.system && (v.product_count ?? 0) === 0;

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

@Component({
  selector: 'app-catalogos',
  imports: [RouterLink, TPipe, ActiveSwitch],
  template: `
    <div class="page-head mb-2 lg:mb-3">
      <h1 class="page-title">{{ 'nav.catalogos' | t }}</h1>
      @if (!fixed()) {
        <a class="btn btn-primary" [routerLink]="['/catalogos', kind(), 'nuevo']">{{ 'catalogos.new' | t }}</a>
      }
    </div>
    <p class="mb-5 max-w-3xl text-sm text-muted-foreground">{{ 'catalogos.hint' | t }}</p>

    <div role="group" [attr.aria-label]="'catalogos.listLabel' | t" class="mb-5 flex flex-wrap gap-2">
      @for (k of kinds; track k.value) {
        <button type="button" class="chip" [attr.aria-pressed]="kind() === k.value" (click)="select(k.value)">{{ k.label }}</button>
      }
    </div>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>

    <section [attr.aria-labelledby]="'k-' + kind()">
      <h2 [id]="'k-' + kind()" class="mb-1 text-lg">{{ kindLabel() }}</h2>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">{{ fixed() ? ('catalogos.fixedHint' | t) : ('catalogos.openHint' | t) }}</p>
      @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }
      @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }
      <div class="panel overflow-x-auto">
        <table class="data-table stack">
          <thead>
            <tr>
              <th scope="col">{{ 'catalogos.labelColumn' | t }}</th>
              <th scope="col" class="text-right">{{ 'catalogos.products' | t }}</th>
              <th scope="col">{{ 'audit.createdCol' | t }}</th>
              <th scope="col">{{ 'audit.updatedCol' | t }}</th>
              <th scope="col">{{ 'common.status' | t }}</th>
              <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
            </tr>
          </thead>
          <tbody>
            @for (v of values(); track v.code; let i = $index) {
              <tr>
                <td class="min-w-40 font-medium">
                  <span class="inline-flex items-center gap-2">
                    @if (v.swatch) { <span class="size-4 shrink-0 rounded-full border border-border" [style.background]="v.swatch" aria-hidden="true"></span> }
                    {{ v.label }}
                  </span>
                  <span class="optic block text-xs font-normal text-muted-foreground">{{ v.code }}</span>
                </td>
                <td class="text-right tabular-nums" [attr.data-label]="'catalogos.products' | t">{{ v.product_count ?? 0 }}</td>
                <td [attr.data-label]="'audit.createdCol' | t">
                  <span>
                    <span class="block">{{ local(v.created_by_email) }}<wbr />{{ domain(v.created_by_email) }}</span>
                    <span class="block text-xs text-muted-foreground">{{ when(v.created_at) }}</span>
                  </span>
                </td>
                <td [attr.data-label]="'audit.updatedCol' | t">
                  @if (v.updated_at) {
                    <span>
                      <span class="block">{{ local(v.updated_by_email) }}<wbr />{{ domain(v.updated_by_email) }}</span>
                      <span class="block text-xs text-muted-foreground">{{ when(v.updated_at) }}</span>
                    </span>
                  } @else { — }
                </td>
                <td [attr.data-label]="'common.status' | t">
                  <span class="inline-flex flex-wrap items-center gap-1.5">
                    <app-active-switch [checked]="v.active" [label]="'catalogos.activeLabel' | t: { label: v.label }"
                      [disabled]="pending() === v.code" (toggle)="toggleActive(v)" />
                    @if (v.system) { <span class="pill bg-secondary">{{ 'catalogos.system' | t }}</span> }
                  </span>
                </td>
                <td class="actions space-x-1.5!">
                  <button type="button" class="btn btn-secondary btn-icon align-middle" [attr.aria-label]="'micas.moveUp' | t: { name: v.label }" [disabled]="i === 0 || pending() !== null" (click)="shift(i, -1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                  <button type="button" class="btn btn-secondary btn-icon align-middle" [attr.aria-label]="'micas.moveDown' | t: { name: v.label }" [disabled]="i === values().length - 1 || pending() !== null" (click)="shift(i, 1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                  <a class="link ml-1.5 align-middle" [routerLink]="['/catalogos', kind(), v.code, 'editar']" [attr.aria-label]="'catalogos.editLabel' | t: { label: v.label }">{{ 'common.edit' | t }}</a>
                  @if (deletable(v)) {
                    <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                      [attr.aria-label]="'catalogos.deleteLabel' | t: { label: v.label }" [disabled]="pending() === v.code" (click)="remove(v)">
                      <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                    </button>
                  } @else {
                    <!-- Sin bote (en uso o de sistema): el hueco mantiene alineados Editar y las flechas. -->
                    <span class="inline-block size-8 align-middle" aria-hidden="true"></span>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">{{ 'catalogos.empty' | t }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export default class Catalogos implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly confirm = inject(ConfirmDialog);
  private readonly injector = inject(Injector);
  private readonly returnFocus = new ReturnFocus(this.injector);
  private readonly store = inject(CatalogStore);

  /** ?catalogo= (withComponentInputBinding): el formulario vuelve con el catálogo que se estaba viendo. */
  readonly catalogo = input<string>();
  protected readonly kinds = CATALOG_KINDS.map((value) => ({ value, label: KIND_LABEL[value] }));
  protected readonly kind = linkedSignal<CatalogKind>(() => toKind(this.catalogo()) ?? CatalogKind.frame_shape);
  protected readonly kindLabel = computed(() => KIND_LABEL[this.kind()]);
  protected readonly fixed = computed(() => isFixedCatalog(this.kind()));
  protected readonly values = computed(() => this.store.values(this.kind()));
  protected readonly deletable = canDelete;

  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega del formulario en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Código con una petición en curso (o '*' al reordenar): sus controles quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);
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
    // Siempre se pide de nuevo: los conteos de uso cambian al editar productos.
    if (!(await this.store.load(true))) this.loadError.set(this.store.error());
  }

  /** Cambia de catálogo y lo deja en la URL, para que Atrás y la recarga vuelvan al mismo. */
  protected select(kind: CatalogKind) {
    this.kind.set(kind);
    this.actionError.set(null);
    this.notice.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { catalogo: kind }, replaceUrl: true });
  }

  protected async toggleActive(v: CatalogValue) {
    if (this.pending()) return;
    const kind = this.kind();
    const activate = !v.active;
    const key = activate ? 'activate' : 'deactivate';
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`catalogos.${key}Title`),
      message: t(`catalogos.${key}Message`, { label: v.label }),
      confirmLabel: t(`catalogos.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    // Un PATCH con solo `active` es el interruptor (equivale a ActiveInput en los demás recursos).
    await this.run(v.code, t(`catalogos.${key}Failed`), async () => {
      this.store.upsert(kind, await firstValueFrom(this.api.adminUpdateCatalogValue(kind, v.code, { active: activate })));
      this.notice.set(t(`catalogos.${key}d`, { label: v.label }));
    });
  }

  protected async remove(v: CatalogValue) {
    if (this.pending()) return;
    const kind = this.kind();
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('catalogos.deleteTitle'),
      message: t('catalogos.deleteMessage', { label: v.label, code: v.code }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    await this.run(v.code, t('catalogos.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteCatalogValue(kind, v.code));
      } catch (e) {
        // Otra persona ya lo eliminó: el resultado es el mismo. Un 409 (de sistema o en uso) trae su mensaje.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      this.store.remove(kind, v.code);
      this.notice.set(t('catalogos.deleted', { label: v.label }));
    });
  }

  protected async shift(index: number, dir: -1 | 1) {
    if (this.pending()) return;
    const kind = this.kind();
    const codes = move(this.values(), index, dir).map((v) => v.code);
    const refocus = keepMoveFocus(this.injector, dir);
    this.pending.set('*');
    this.actionError.set(null);
    try {
      this.store.setKind(kind, (await firstValueFrom(this.api.adminReorderCatalog(kind, { codes }))).items);
    } catch (e) {
      this.actionError.set(problemMessage(e, t('common.reorderFailed')));
    } finally {
      this.pending.set(null);
      refocus();
    }
  }

  /** Corre una acción sobre una fila con sus controles deshabilitados y devuelve el foco (al H1 si la fila ya no está). */
  private async run(code: string, failed: string, action: () => Promise<void>) {
    this.pending.set(code);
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
