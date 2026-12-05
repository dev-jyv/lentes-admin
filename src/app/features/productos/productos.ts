import { Component, inject, Injector, OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminProduct, ProductCategory } from '../../api/generated/model';
import { auditWho } from '../../core/audit';
import { CatalogStore } from '../../core/catalogs';
import { formatDateTime } from '../../core/format';
import { CATEGORY_LABEL, toOptions } from '../../core/frame-labels';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { ActiveSwitch } from '../../shared/active-switch';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { ReturnFocus } from '../../shared/focus';

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

@Component({
  selector: 'app-productos',
  imports: [RouterLink, TPipe, ActiveSwitch],
  template: `
    <div class="page-head">
      <h1 class="page-title">{{ 'nav.productos' | t }}</h1>
      <a routerLink="/productos/nuevo" class="btn btn-primary">{{ 'productos.new' | t }}</a>
    </div>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>
    @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }
    @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }
    <div class="mb-4 flex items-center gap-3">
      <label for="catfilter" class="text-sm font-medium">{{ 'productos.filter' | t }}</label>
      <select id="catfilter" class="field" (change)="filterCategory($event)">
        <option value="">{{ 'productos.allCategories' | t }}</option>
        @for (o of categories; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
      </select>
    </div>
    <div class="panel overflow-x-auto">
      <table class="data-table stack">
        <thead>
          <tr>
            <th scope="col">{{ 'common.product' | t }}</th>
            <th scope="col">{{ 'productos.category' | t }}</th>
            <th scope="col">{{ 'audit.createdCol' | t }}</th>
            <th scope="col">{{ 'audit.updatedCol' | t }}</th>
            <th scope="col">{{ 'common.status' | t }}</th>
            <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (p of products(); track p.id) {
            <tr>
              <td class="min-w-44">
                {{ p.name }} <span class="font-normal text-muted-foreground">· {{ p.brand.name }}</span>
                <span class="mt-1 flex gap-3 text-xs font-normal">
                  <a class="link" [routerLink]="['/productos', p.id, 'variantes']" [queryParams]="{ categoria: p.category }">{{ 'inventario.variants' | t }}</a>
                  <a class="link" [routerLink]="['/productos', p.id, 'imagenes']">{{ 'productos.images' | t }}</a>
                </span>
              </td>
              <td [attr.data-label]="'productos.category' | t">
                <span>
                  <span class="block">{{ categoryLabel[p.category] }}</span>
                  @if (detail(p); as d) { <span class="block text-xs text-muted-foreground">{{ d }}</span> }
                </span>
              </td>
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
                <app-active-switch [checked]="p.active" [label]="'productos.activeLabel' | t: { name: p.name }"
                  [disabled]="pending() === p.id" (toggle)="toggleActive(p)" />
              </td>
              <td class="actions space-x-3!">
                <a class="link" [routerLink]="['/productos', p.id, 'editar']">{{ 'common.edit' | t }}</a>
                <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                  [attr.aria-label]="'productos.deleteLabel' | t: { name: p.name }" [disabled]="pending() === p.id" (click)="remove(p)">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                </button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="empty">{{ 'productos.empty' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>
    @if (nextCursor()) {
      <div class="mt-4 flex justify-center"><button type="button" class="btn btn-secondary" (click)="load(true)">{{ 'common.loadMore' | t }}</button></div>
    }
  `,
})
export default class Productos implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly returnFocus = new ReturnFocus(inject(Injector));
  protected readonly catalogs = inject(CatalogStore);
  protected readonly products = signal<AdminProduct[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega de /productos/nuevo o /editar en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Producto con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);
  protected readonly categories = toOptions(CATEGORY_LABEL);
  protected readonly categoryLabel = CATEGORY_LABEL;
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
  /** Tipo y reemplazo (lente de contacto) o forma (armazón), bajo la categoría; las soluciones no llevan. */
  protected detail(p: AdminProduct): string | null {
    if (p.frame) return this.catalogs.label('frame_shape', p.frame.shape);
    if (!p.lens_type) return null;
    return `${this.catalogs.label('lens_type', p.lens_type)} · ${this.catalogs.label('replacement', p.replacement)}`;
  }
  private readonly category = signal<ProductCategory | null>(null);

  async ngOnInit() {
    // El catálogo da las etiquetas de tipo y reemplazo; si falla, la tabla muestra los códigos.
    await Promise.all([this.catalogs.load(), this.load(false)]);
  }

  protected async load(more: boolean) {
    const res = await firstValueFrom(
      this.api.adminListProducts({
        limit: 50,
        ...(this.category() ? { category: this.category()! } : {}),
        ...(more && this.nextCursor() ? { cursor: this.nextCursor()! } : {}),
      }),
    ).catch((e: unknown) => {
      this.loadError.set(problemMessage(e, t('productos.loadFailed')));
      return null;
    });
    if (!res) return;
    this.loadError.set(null);
    this.products.update((list) => (more ? [...list, ...res.items] : res.items));
    this.nextCursor.set(res.next_cursor ?? null);
  }

  protected filterCategory(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    this.category.set((value || null) as ProductCategory | null);
    return this.load(false);
  }

  protected async toggleActive(p: AdminProduct) {
    if (this.pending()) return;
    const activate = !p.active;
    const key = activate ? 'activate' : 'deactivate';
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`productos.${key}Title`),
      message: t(`productos.${key}Message`, { name: p.name }),
      confirmLabel: t(`productos.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    await this.run(p, t(`productos.${key}Failed`), async () => {
      const saved = await firstValueFrom(this.api.adminSetProductActive(p.id, { active: activate }));
      this.products.update((list) => list.map((x) => (x.id === p.id ? saved : x)));
      this.notice.set(t(`productos.${key}d`, { name: p.name }));
    });
  }

  protected async remove(p: AdminProduct) {
    if (this.pending()) return;
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('productos.deleteTitle'),
      message: t('productos.deleteMessage', { name: p.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    const drop = () => this.products.update((list) => list.filter((x) => x.id !== p.id));
    await this.run(p, t('productos.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteProduct(p.id));
      } catch (e) {
        // Otra persona ya lo eliminó: el resultado es el mismo.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      drop();
      this.notice.set(t('productos.deleted', { name: p.name }));
    });
  }

  /** Corre una acción sobre una fila con su botón deshabilitado y devuelve el foco (al H1 si la fila ya no está). */
  private async run(p: AdminProduct, failed: string, action: () => Promise<void>) {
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
