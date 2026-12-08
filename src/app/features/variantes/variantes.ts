import { HttpErrorResponse } from '@angular/common/http';
import { Location } from '@angular/common';
import { Component, computed, DestroyRef, ElementRef, inject, Injector, input, linkedSignal, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminProduct, AdminVariant } from '../../api/generated/model';
import { CatalogStore } from '../../core/catalogs';
import { t, TPipe } from '../../core/i18n';
import { importErrors, problemMessage } from '../../core/problem';
import { FILTER_DEBOUNCE_MS, filterBySku, nextStep, ROWS_STEP, variantRow } from '../../core/variant-rows';
import { ActiveSwitch } from '../../shared/active-switch';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { focusAfterRender, ReturnFocus } from '../../shared/focus';
import { StockAdjust } from '../inventario/stock-adjust';

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

@Component({
  selector: 'app-variantes',
  imports: [ActiveSwitch, RouterLink, StockAdjust, TPipe],
  template: `
    <a routerLink="/productos" class="back-link">{{ 'imagenes.back' | t }}</a>
    <div class="page-head mt-3">
      <div>
        <h1 class="page-title">{{ 'inventario.variants' | t }}</h1>
        @if (product(); as p) { <p class="page-sub">{{ p.name }} · {{ p.brand.name }}</p> }
      </div>
      <a [routerLink]="['/productos', productId(), 'variantes', 'nueva']" [queryParams]="query()" class="btn btn-primary">{{ 'variantes.new' | t }}</a>
    </div>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>
    @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }

    @if (adjusting(); as v) {
      <div class="mb-8 max-w-3xl">
        <app-stock-adjust [variantId]="v.id" [sku]="v.sku" [stock]="v.stock" (adjusted)="onAdjusted()" (gone)="load()" (closed)="closeAdjust()" />
      </div>
    }

    @if (!isFrame()) {
    <section class="panel mb-8 max-w-3xl p-5" aria-labelledby="imp">
      <h2 id="imp" class="mb-1 text-lg">{{ 'variantes.csvTitle' | t }}</h2>
      <p class="mb-3 text-sm text-muted-foreground">
        {{ 'variantes.csvHelp' | t }}
      </p>
      <label for="csv" class="field-label">{{ 'variantes.csvFile' | t }}</label>
      <input id="csv" type="file" accept=".csv,text/csv" class="mb-4 block" (change)="pickFile($event)" />
      <button type="button" class="btn btn-primary" [disabled]="!file() || importing()" (click)="runImport()">
        {{ importing() ? ('variantes.importing' | t) : ('variantes.import' | t) }}
      </button>
      @if (importOk()) { <p role="status" class="alert-ok mt-3">{{ importOk() }}</p> }
      @if (importError()) { <p role="alert" class="alert-error mt-3">{{ importError() }}</p> }
      @if (rowErrors().length) {
        <ul class="mt-2 max-h-48 list-disc overflow-auto rounded-lg bg-destructive/10 py-2 pr-4 pl-8 text-sm text-destructive">
          @for (e of rowErrors(); track e.row) { <li>{{ 'variantes.rowError' | t: { row: e.row, message: e.message } }}</li> }
        </ul>
      }
    </section>
    }

    @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }
    <!-- Con cientos de variantes la tabla se pinta por tramos; el filtro busca en todas, no solo en las pintadas. -->
    @if (variants().length > rowsStep) {
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <label for="vfilter" class="text-sm font-medium">{{ 'variantes.filterSku' | t }}</label>
        <input id="vfilter" class="field optic" [value]="filterText()" (input)="typeFilter($any($event.target).value)" />
        <p role="status" class="text-sm text-muted-foreground">{{ 'variantes.showing' | t: { shown: visible().length, total: filtered().length } }}</p>
      </div>
    }
    <div class="panel overflow-x-auto">
      <table class="data-table stack">
        <thead><tr>
          <th scope="col">{{ 'common.sku' | t }}</th>
          @if (isFrame()) {
            <th scope="col">{{ 'variantes.color' | t }}</th>
          } @else if (!isSolution()) {
            <th scope="col">{{ 'variantes.rx' | t }}</th>
          }
          <th scope="col" class="text-right">{{ 'common.price' | t }}</th>
          <th scope="col" class="text-right">{{ 'inventario.stock' | t }}</th>
          <th scope="col">{{ 'audit.createdCol' | t }}</th>
          <th scope="col">{{ 'audit.updatedCol' | t }}</th>
          <th scope="col">{{ 'common.status' | t }}</th>
          <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
        </tr></thead>
        <tbody>
          @for (v of visible(); track v.id) {
            @let r = row(v);
            <tr>
              <td class="optic min-w-28 font-medium wrap-anywhere">{{ v.sku }}</td>
              @if (isFrame()) {
                <td [attr.data-label]="'variantes.color' | t">
                  <span class="inline-flex items-center gap-2">
                    @if (swatchOf(v.color); as sw) { <span class="size-3.5 shrink-0 rounded-full border border-border" [style.background]="sw" aria-hidden="true"></span> }
                    {{ colorLabel(v.color) }}
                  </span>
                </td>
              } @else if (!isSolution()) {
                <td [attr.data-label]="'variantes.rx' | t">
                  <span class="optic block max-w-60">
                    <span class="flex flex-wrap gap-x-2.5">
                      @for (x of r.rx; track $index) { <span class="whitespace-nowrap">{{ x }}</span> } @empty { — }
                    </span>
                    @if (r.fit.length) {
                      <span class="flex flex-wrap gap-x-2.5 text-xs text-muted-foreground">
                        @for (x of r.fit; track $index) { <span class="whitespace-nowrap">{{ x }}</span> }
                      </span>
                    }
                  </span>
                </td>
              }
              <td class="text-right font-semibold whitespace-nowrap tabular-nums" [attr.data-label]="'common.price' | t">{{ r.price }}</td>
              <td class="text-right tabular-nums" [attr.data-label]="'inventario.stock' | t">
                <span>
                  @if (v.on_demand) { <span class="pill">{{ 'variantes.onDemand' | t }}</span> } @else {
                    <span class="block">{{ v.stock }}</span>
                    @if (v.reserved > 0) { <span class="block text-xs whitespace-nowrap text-muted-foreground">{{ 'variantes.reservedCount' | t: { count: v.reserved } }}</span> }
                    <button type="button" class="link text-xs" [attr.aria-label]="'variantes.adjustLabel' | t: { sku: v.sku }" (click)="openAdjust(v)">{{ 'inventario.adjust' | t }}</button>
                  }
                </span>
              </td>
              <td [attr.data-label]="'audit.createdCol' | t">
                <span>
                  <span class="block">{{ r.created.local }}<wbr />{{ r.created.domain }}</span>
                  <span class="block text-xs text-muted-foreground">{{ r.created.when }}</span>
                </span>
              </td>
              <td [attr.data-label]="'audit.updatedCol' | t">
                @if (r.updated; as u) {
                  <span>
                    <span class="block">{{ u.local }}<wbr />{{ u.domain }}</span>
                    <span class="block text-xs text-muted-foreground">{{ u.when }}</span>
                  </span>
                } @else { — }
              </td>
              <td [attr.data-label]="'common.status' | t">
                <app-active-switch [checked]="v.active" [label]="'variantes.activeLabel' | t: { sku: v.sku }"
                  [disabled]="pending() === v.id" (toggle)="toggleActive(v)" />
              </td>
              <td class="actions space-x-3!">
                <a class="link" [routerLink]="['/productos', productId(), 'variantes', v.id, 'editar']" [queryParams]="query()"
                  [attr.aria-label]="'variantes.editLabel' | t: { sku: v.sku }">{{ 'common.edit' | t }}</a>
                <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                  [attr.aria-label]="'variantes.deleteLabel' | t: { sku: v.sku }" [disabled]="pending() === v.id" (click)="remove(v)">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                </button>
              </td>
            </tr>
          } @empty {
            <tr><td [attr.colspan]="columns()" class="empty">
              {{ variants().length ? ('variantes.noMatch' | t: { query: filter().trim() }) : ('variantes.empty' | t) }}
            </td></tr>
          }
        </tbody>
      </table>
    </div>
    @if (remaining() > 0) {
      <div class="mt-4 flex justify-center">
        <button type="button" class="btn btn-secondary" (click)="showMore()">{{ 'variantes.showMore' | t: { count: remaining() } }}</button>
      </div>
    }
  `,
})
export default class Variantes implements OnInit {
  /** :productId de la ruta (withComponentInputBinding). */
  readonly productId = input.required<string>();
  /** ?categoria= del enlace en Productos: decide las columnas mientras carga el producto. */
  readonly categoria = input<string>();
  private readonly api = inject(DefaultService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly catalogs = inject(CatalogStore);
  private readonly injector = inject(Injector);
  private readonly returnFocus = new ReturnFocus(this.injector);
  private readonly adjustFocus = new ReturnFocus(this.injector);

  protected readonly product = signal<AdminProduct | null>(null);
  private readonly category = computed(() => this.product()?.category ?? this.categoria() ?? ProductCategory.contact_lens);
  protected readonly isFrame = computed(() => this.category() === ProductCategory.frame);
  protected readonly isSolution = computed(() => this.category() === ProductCategory.solution);
  protected readonly columns = computed(() => (this.isSolution() ? 7 : 8));
  protected readonly query = computed(() => ({ categoria: this.category() }));
  protected colorLabel = (c: string | null | undefined) => this.catalogs.label('frame_color', c);
  protected swatchOf = (c: string | null | undefined) => this.catalogs.swatch('frame_color', c);
  protected readonly row = variantRow;

  protected readonly variants = signal<AdminVariant[]>([]);
  protected readonly rowsStep = ROWS_STEP;
  /** Lo que se escribe en el filtro; `filter` es lo aplicado, unos milisegundos después de la última tecla. */
  protected readonly filterText = signal('');
  protected readonly filter = signal('');
  private filterTimer: ReturnType<typeof setTimeout> | undefined;
  /** Filtro, interruptor, ajuste y eliminar trabajan sobre todas las variantes; solo se pintan `limit` filas. */
  protected readonly filtered = computed(() => filterBySku(this.variants(), this.filter()));
  /** Vuelve al primer tramo cada vez que cambia el filtro. */
  private readonly limit = linkedSignal({ source: this.filter, computation: () => ROWS_STEP });
  protected readonly visible = computed(() => this.filtered().slice(0, this.limit()));
  /** Cuántas agrega el siguiente "Mostrar más" (0: ya se ven todas). */
  protected readonly remaining = computed(() => nextStep(this.visible().length, this.filtered().length));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly adjusting = signal<AdminVariant | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega de /nueva o /editar en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Variante con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);

  protected readonly file = signal<File | null>(null);
  protected readonly importing = signal(false);
  protected readonly importOk = signal<string | null>(null);
  protected readonly importError = signal<string | null>(null);
  protected readonly rowErrors = signal<{ row: number; message: string }[]>([]);

  protected readonly trash = TRASH;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.filterTimer));
  }

  /** Cada tecla reinicia la espera: con cientos de filas, pintar en cada pulsación traba la escritura. */
  protected typeFilter(value: string) {
    this.filterText.set(value);
    clearTimeout(this.filterTimer);
    this.filterTimer = setTimeout(() => this.filter.set(value), FILTER_DEBOUNCE_MS);
  }

  /** Pinta el siguiente tramo y lleva el foco a su primera fila, para seguir desde ahí con teclado o lector. */
  protected showMore() {
    const first = this.visible().length;
    this.limit.update((n) => n + ROWS_STEP);
    focusAfterRender(this.injector, () => this.host.nativeElement.querySelectorAll('tbody tr')[first]?.querySelector('td'));
  }

  async ngOnInit() {
    const product = firstValueFrom(this.api.adminGetProduct(this.productId())).catch(() => null);
    await Promise.all([this.load(), product.then((p) => this.product.set(p))]);
    // Las etiquetas y muestras de color de un armazón salen del catálogo.
    if (this.isFrame() && !(await this.catalogs.load())) this.loadError.set(this.catalogs.error());
  }

  protected async load() {
    try {
      const res = await firstValueFrom(this.api.adminListVariants({ product_id: this.productId() }));
      this.variants.set(res.items);
      this.loadError.set(null);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('variantes.productNotFound') : problemMessage(e, t('variantes.loadFailed')));
    }
  }

  protected openAdjust(v: AdminVariant) {
    this.adjustFocus.remember();
    this.adjusting.set(v);
  }

  /** Cierra el ajuste y devuelve el foco al "Ajustar" de la fila. */
  protected closeAdjust() {
    this.adjusting.set(null);
    this.adjustFocus.restore();
  }

  protected async onAdjusted() {
    const id = this.adjusting()?.id;
    await this.load();
    this.adjusting.set(this.variants().find((v) => v.id === id) ?? null);
  }

  protected async toggleActive(v: AdminVariant) {
    if (this.pending()) return;
    const activate = !v.active;
    const key = activate ? 'activate' : 'deactivate';
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`variantes.${key}Title`),
      message: t(`variantes.${key}Message`, { sku: v.sku }),
      confirmLabel: t(`variantes.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    await this.run(v, t(`variantes.${key}Failed`), async () => {
      const saved = await firstValueFrom(this.api.adminSetVariantActive(v.id, { active: activate }));
      this.variants.update((list) => list.map((x) => (x.id === v.id ? saved : x)));
      this.notice.set(t(`variantes.${key}d`, { sku: v.sku }));
    });
  }

  protected async remove(v: AdminVariant) {
    if (this.pending()) return;
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('variantes.deleteTitle'),
      message: t('variantes.deleteMessage', { sku: v.sku }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    await this.run(v, t('variantes.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteVariant(v.id));
      } catch (e) {
        // Otra persona ya la eliminó: el resultado es el mismo.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      this.variants.update((list) => list.filter((x) => x.id !== v.id));
      if (this.adjusting()?.id === v.id) this.adjusting.set(null);
      this.notice.set(t('variantes.deleted', { sku: v.sku }));
    });
  }

  /** Corre una acción sobre una fila con sus botones deshabilitados y devuelve el foco (al H1 si la fila ya no está). */
  private async run(v: AdminVariant, failed: string, action: () => Promise<void>) {
    this.pending.set(v.id);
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

  protected pickFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    this.importOk.set(null);
    this.importError.set(null);
    this.rowErrors.set([]);
    if (f && f.size > 5 * 1024 * 1024) {
      this.file.set(null);
      return this.importError.set(t('variantes.fileTooLarge'));
    }
    this.file.set(f);
  }

  protected async runImport() {
    const f = this.file();
    if (!f) return;
    this.importing.set(true);
    this.importOk.set(null);
    this.importError.set(null);
    this.rowErrors.set([]);
    try {
      const res = await firstValueFrom(this.api.adminImportVariants(f, { headers: { 'Content-Type': 'text/csv' } }));
      this.importOk.set(t('variantes.importDone', { created: res.created, updated: res.updated }));
      await this.load();
    } catch (e) {
      this.importError.set(problemMessage(e, t('variantes.importFailed')));
      this.rowErrors.set(importErrors(e));
    } finally {
      this.importing.set(false);
    }
  }
}
