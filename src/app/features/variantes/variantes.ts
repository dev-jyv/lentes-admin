import { Component, computed, ElementRef, inject, Injector, input, OnInit, signal, viewChild } from '@angular/core';
import { disabled, form, FormField, min, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminVariant, VariantInput } from '../../api/generated/model';
import { CatalogStore } from '../../core/catalogs';
import { centsToPesos, formatMxn, pesosToCents } from '../../core/money';
import { importErrors, problemMessage } from '../../core/problem';
import { StockAdjust } from '../inventario/stock-adjust';
import { t, TPipe } from '../../core/i18n';
import { revealErrors } from '../../core/form-errors';
import { FieldFeedback } from '../../shared/field-feedback';
import { focusAfterRender, ReturnFocus } from '../../shared/focus';

interface VariantForm {
  sku: string;
  sphere: number | null;
  cylinder: number | null;
  axis: number | null;
  addition: string;
  dominance: string;
  base_curve: number | null;
  diameter: number | null;
  color: string;
  price_pesos: number | null;
  compare_at_pesos: number | null;
  stock: number;
  on_demand: boolean;
  active: boolean;
}

const empty = (): VariantForm => ({
  sku: '', sphere: null, cylinder: null, axis: null, addition: '', dominance: '', base_curve: null, diameter: null,
  color: '', price_pesos: null, compare_at_pesos: null, stock: 0, on_demand: false, active: true,
});

/** Una tabla con miles de filas congela el navegador: se pinta hasta este tope y se filtra por SKU. */
const MAX_ROWS = 200;

const fmt = (n: number | null | undefined) => (n == null ? '—' : String(n));

@Component({
  selector: 'app-variantes',
  imports: [FormField, FieldFeedback, RouterLink, StockAdjust, TPipe],
  template: `
    <a routerLink="/productos" class="back-link">{{ 'imagenes.back' | t }}</a>
    <div class="page-head mt-3">
      <h1 class="page-title">{{ 'inventario.variants' | t }}</h1>
      <button type="button" class="btn btn-primary" (click)="startCreate()">{{ 'variantes.new' | t }}</button>
    </div>

    @if (editing()) {
      <section class="panel-raised mb-8 max-w-3xl p-5" aria-labelledby="vtitle">
        <h2 #formTitle id="vtitle" tabindex="-1" class="mb-3 scroll-mt-20 text-lg outline-none">{{ editingId() ? ('variantes.edit' | t) : ('variantes.new' | t) }}</h2>
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="space-y-6" novalidate (submit)="save($event)">
          <fieldset class="form-section grid-cols-2 sm:grid-cols-4">
            <legend>{{ (isFrame() ? 'variantes.sections.variant' : 'variantes.sections.rx') | t }}</legend>
            <div class="col-span-2 sm:col-span-4">
              <label for="sku" class="field-label">{{ 'common.sku' | t }}</label>
              <input id="sku" class="field optic w-full" autocomplete="off" spellcheck="false" [formField]="model.sku" />
            </div>
            @if (isFrame()) {
              <div class="col-span-2">
                <label for="fcolor" class="field-label">{{ 'variantes.color' | t }}</label>
                <select id="fcolor" class="field w-full" [formField]="model.color">
                  <option value="">{{ 'common.choose' | t }}</option>
                  @for (o of frameColors(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
            } @else {
              <div>
                <label for="sphere" class="field-label">{{ 'variantes.sphere' | t }}</label>
                <input id="sphere" type="number" inputmode="decimal" step="0.25" class="field optic w-full" [formField]="model.sphere" />
              </div>
              <div>
                <label for="cyl" class="field-label">{{ 'variantes.cylinder' | t }}</label>
                <input id="cyl" type="number" inputmode="decimal" step="0.25" class="field optic w-full" [formField]="model.cylinder" />
              </div>
              <div>
                <label for="axis" class="field-label">{{ 'variantes.axis' | t }}</label>
                <input id="axis" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.axis" />
              </div>
              <div>
                <label for="add" class="field-label">{{ 'variantes.addition' | t }}</label>
                <input id="add" class="field optic w-full" autocomplete="off" [formField]="model.addition" />
              </div>
              <div>
                <label for="bc" class="field-label">{{ 'variantes.baseCurve' | t }}</label>
                <input id="bc" type="number" inputmode="decimal" step="0.1" class="field optic w-full" [formField]="model.base_curve" />
              </div>
              <div>
                <label for="dia" class="field-label">{{ 'variantes.diameter' | t }}</label>
                <input id="dia" type="number" inputmode="decimal" step="0.1" class="field optic w-full" [formField]="model.diameter" />
              </div>
              <div>
                <label for="dom" class="field-label">{{ 'variantes.dominance' | t }}</label>
                <select id="dom" class="field w-full" [formField]="model.dominance">
                  <option value="">{{ 'variantes.noDominance' | t }}</option>
                  <option value="D">D</option>
                  <option value="N">N</option>
                </select>
              </div>
              <div>
                <label for="color" class="field-label">{{ 'variantes.cosmeticColor' | t }}</label>
                <input id="color" class="field w-full" [formField]="model.color" />
              </div>
            }
          </fieldset>

          <fieldset class="form-section sm:grid-cols-3">
            <legend>{{ 'variantes.sections.sale' | t }}</legend>
            <div>
              <label for="price" class="field-label">{{ 'micas.pricePesos' | t }}</label>
              <input id="price" type="number" inputmode="decimal" step="0.01" class="field w-full tabular-nums" [formField]="model.price_pesos" />
            </div>
            <div>
              <label for="cmp" class="field-label">{{ 'variantes.listPrice' | t }}</label>
              <input id="cmp" type="number" inputmode="decimal" step="0.01" class="field w-full tabular-nums" aria-describedby="cmp-hint" [formField]="model.compare_at_pesos" />
              <p id="cmp-hint" class="field-hint">{{ 'variantes.listPriceHint' | t }}</p>
            </div>
            <div>
              <label for="stock" class="field-label">{{ 'inventario.stock' | t }}</label>
              <input id="stock" type="number" inputmode="numeric" class="field w-full tabular-nums" [attr.aria-describedby]="editingId() ? 'stock-hint' : null" [formField]="model.stock" />
              @if (editingId()) { <p id="stock-hint" class="field-hint">{{ 'variantes.useAdjustHint' | t }}</p> }
            </div>
            <div class="flex flex-col sm:col-span-3">
              @if (!isFrame()) {
                <label class="check"><input type="checkbox" [formField]="model.on_demand" /> {{ 'variantes.onDemandHelp' | t }}</label>
              }
              <label class="check"><input type="checkbox" [formField]="model.active" /> {{ 'variantes.activeForSale' | t }}</label>
            </div>
          </fieldset>

          @if (error()) { <p role="alert" class="alert-error">{{ error() }}</p> }
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <button type="button" class="btn btn-secondary" (click)="close()">{{ 'common.cancel' | t }}</button>
          </div>
        </form>
      </section>
    }

    @if (adjusting(); as v) {
      <div class="mb-8 max-w-3xl">
        <app-stock-adjust [variantId]="v.id" [sku]="v.sku" [stock]="v.stock" (adjusted)="onAdjusted()" (closed)="closeAdjust()" />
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
    @if (variants().length > maxRows) {
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <label for="vfilter" class="text-sm font-medium">{{ 'variantes.filterSku' | t }}</label>
        <input id="vfilter" class="field optic" [value]="filter()" (input)="filter.set($any($event.target).value)" />
        <p role="status" class="text-sm text-muted-foreground">{{ 'variantes.showing' | t: { shown: visible().length, total: filtered().length } }}</p>
      </div>
    }
    <div class="panel overflow-x-auto">
      <table class="data-table">
        <thead><tr>
          <th>{{ 'common.sku' | t }}</th>
          @if (isFrame()) { <th>{{ 'variantes.color' | t }}</th> } @else {
            <th class="text-right">{{ 'variantes.abbr.sphere' | t }}</th><th class="text-right">{{ 'variantes.abbr.cylinder' | t }}</th><th class="text-right">{{ 'variantes.axis' | t }}</th>
            <th class="text-right">{{ 'variantes.abbr.addition' | t }}</th><th class="text-center">{{ 'variantes.abbr.dominance' | t }}</th><th class="text-right">{{ 'variantes.abbr.baseCurve' | t }}</th><th class="text-right">{{ 'variantes.abbr.diameter' | t }}</th>
          }
          <th class="text-right">{{ 'common.price' | t }}</th><th class="text-right">{{ 'inventario.stock' | t }}</th><th class="text-right">{{ 'inventario.reserved' | t }}</th><th>{{ 'common.status' | t }}</th><th><span class="sr-only">{{ 'common.edit' | t }}</span></th>
        </tr></thead>
        <tbody>
          @for (v of visible(); track v.id) {
            <tr>
              <td class="optic font-medium">{{ v.sku }}</td>
              @if (isFrame()) {
                <td>
                  <span class="inline-flex items-center gap-2">
                    @if (swatchOf(v.color); as sw) { <span class="size-3.5 shrink-0 rounded-full border border-border" [style.background]="sw" aria-hidden="true"></span> }
                    {{ colorLabel(v.color) }}
                  </span>
                </td>
              } @else {
                <td class="optic text-right">{{ f(v.sphere) }}</td><td class="optic text-right">{{ f(v.cylinder) }}</td><td class="optic text-right">{{ f(v.axis) }}</td>
                <td class="optic text-right">{{ v.addition ?? '—' }}</td><td class="optic text-center">{{ v.dominance ?? '—' }}</td><td class="optic text-right">{{ f(v.base_curve) }}</td><td class="optic text-right">{{ f(v.diameter) }}</td>
              }
              <td class="text-right font-semibold tabular-nums">{{ money(v.price_cents) }}</td>
              <td class="text-right tabular-nums">@if (v.on_demand) { <span class="pill">{{ 'variantes.onDemand' | t }}</span> } @else { {{ v.stock }} }</td>
              <td class="text-right tabular-nums">{{ v.reserved }}</td>
              <td><span class="pill"><span class="size-1.5 rounded-full" [class]="v.active ? 'bg-good' : 'bg-muted-foreground'" aria-hidden="true"></span>{{ v.active ? ('variantes.active' | t) : ('variantes.inactive' | t) }}</span></td>
              <td class="actions">
                <button type="button" class="link" (click)="startEdit(v)">{{ 'common.edit' | t }}</button>
                @if (!v.on_demand) {
                  <button type="button" class="link" (click)="openAdjust(v)">{{ 'variantes.adjustStock' | t }}</button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="13" class="empty">{{ 'variantes.empty' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export default class Variantes implements OnInit {
  /** :productId de la ruta (withComponentInputBinding). */
  readonly productId = input.required<string>();
  /** ?categoria= del enlace en Productos (withComponentInputBinding). Sin ella se asume lente de contacto; la API valida de todos modos. */
  readonly categoria = input<string>();
  protected readonly isFrame = computed(() => this.categoria() === 'frame');
  private readonly catalogs = inject(CatalogStore);
  /** Color de la variante en edición: si está oculto en el catálogo se ofrece igual, marcado "(oculto)". */
  private readonly originalColor = signal<string | null>(null);
  protected readonly frameColors = computed(() => this.catalogs.options('frame_color', this.originalColor()));
  protected colorLabel = (c: string | null | undefined) => this.catalogs.label('frame_color', c);
  protected swatchOf = (c: string | null | undefined) => this.catalogs.swatch('frame_color', c);
  private readonly api = inject(DefaultService);
  private readonly injector = inject(Injector);
  private readonly returnFocus = new ReturnFocus(this.injector);
  protected readonly formTitle = viewChild<ElementRef<HTMLElement>>('formTitle');
  protected readonly variants = signal<AdminVariant[]>([]);
  protected readonly maxRows = MAX_ROWS;
  protected readonly filter = signal('');
  protected readonly filtered = computed(() => {
    const q = this.filter().trim().toLowerCase();
    return q ? this.variants().filter((v) => v.sku.toLowerCase().includes(q)) : this.variants();
  });
  protected readonly visible = computed(() => this.filtered().slice(0, MAX_ROWS));
  protected readonly editing = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly adjusting = signal<AdminVariant | null>(null);
  private readonly adjustFocus = new ReturnFocus(this.injector);

  protected openAdjust(v: AdminVariant) {
    this.adjustFocus.remember();
    this.adjusting.set(v);
  }

  /** Cierra el ajuste y devuelve el foco al "Ajustar existencia" de la fila. */
  protected closeAdjust() {
    this.adjusting.set(null);
    this.adjustFocus.restore();
  }
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);

  protected readonly file = signal<File | null>(null);
  protected readonly importing = signal(false);
  protected readonly importOk = signal<string | null>(null);
  protected readonly importError = signal<string | null>(null);
  protected readonly rowErrors = signal<{ row: number; message: string }[]>([]);

  protected f = fmt;
  protected money = formatMxn;

  private readonly state = signal<VariantForm>(empty());
  protected readonly model = form(this.state, (p) => {
    required(p.sku);
    required(p.base_curve, { when: () => !this.isFrame() });
    required(p.diameter, { when: () => !this.isFrame() });
    required(p.color, { when: () => this.isFrame() });
    required(p.price_pesos);
    min(p.price_pesos, 0.01);
    min(p.stock, 0);
    // Al editar, la existencia solo cambia con "Ajustar existencia" (queda motivo e historial).
    disabled(p.stock, ({ valueOf }) => this.editingId() !== null || valueOf(p.on_demand));
  });

  async ngOnInit() {
    const [catalogs] = await Promise.all([this.isFrame() ? this.catalogs.load() : Promise.resolve(null), this.load()]);
    if (this.isFrame() && !catalogs) this.loadError.set(this.catalogs.error());
  }

  private async load() {
    try {
      const res = await firstValueFrom(this.api.adminListVariants({ product_id: this.productId() }));
      this.variants.set(res.items);
      this.loadError.set(null);
    } catch (e) {
      this.loadError.set(problemMessage(e, t('variantes.loadFailed')));
    }
  }

  protected startCreate() {
    this.editingId.set(null);
    this.originalColor.set(null);
    this.state.set(empty());
    this.error.set(null);
    this.model().reset();
    this.returnFocus.remember();
    this.editing.set(true);
    focusAfterRender(this.injector, this.formTitle);
  }

  protected startEdit(v: AdminVariant) {
    this.editingId.set(v.id);
    this.originalColor.set(v.color ?? null);
    this.state.set({
      sku: v.sku, sphere: v.sphere ?? null, cylinder: v.cylinder ?? null, axis: v.axis ?? null,
      addition: v.addition ?? '', dominance: v.dominance ?? '', base_curve: v.base_curve ?? null, diameter: v.diameter ?? null, color: v.color ?? '',
      price_pesos: centsToPesos(v.price_cents),
      compare_at_pesos: v.compare_at_cents == null ? null : centsToPesos(v.compare_at_cents),
      stock: v.stock, on_demand: v.on_demand, active: v.active,
    });
    this.error.set(null);
    this.model().reset();
    this.returnFocus.remember();
    this.editing.set(true);
    focusAfterRender(this.injector, this.formTitle);
  }

  /** Cierra el formulario y devuelve el foco al botón que lo abrió. */
  protected close() {
    this.editing.set(false);
    this.returnFocus.restore();
  }

  protected async save(event: Event) {
    event.preventDefault();
    if (this.busy()) return;
    if (!revealErrors(this.model)) return this.error.set(t('common.checkRequired'));
    const s = this.state();
    const body: VariantInput = {
      product_id: this.productId(), sku: s.sku.trim(),
      ...(this.isFrame()
        ? {}
        : {
            sphere: s.sphere, cylinder: s.cylinder, axis: s.axis, addition: s.addition.trim() || null,
            dominance: s.dominance || null, on_demand: s.on_demand,
            base_curve: s.base_curve, diameter: s.diameter,
          }),
      color: s.color.trim() || null,
      price_cents: pesosToCents(s.price_pesos!),
      compare_at_cents: s.compare_at_pesos == null ? null : pesosToCents(s.compare_at_pesos),
      stock: s.on_demand ? 0 : s.stock, active: s.active,
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      await firstValueFrom(id ? this.api.adminUpdateVariant(id, body) : this.api.adminCreateVariant(body));
      await this.load();
      this.close();
    } catch (e) {
      this.error.set(problemMessage(e, t('variantes.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }

  protected async onAdjusted() {
    const id = this.adjusting()?.id;
    await this.load();
    this.adjusting.set(this.variants().find((v) => v.id === id) ?? null);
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
