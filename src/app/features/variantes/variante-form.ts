import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { disabled, form, FormField, min, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminProduct, AdminVariant } from '../../api/generated/model';
import { auditSummary } from '../../core/audit';
import { CatalogStore } from '../../core/catalogs';
import { revealErrors } from '../../core/form-errors';
import { t, TPipe } from '../../core/i18n';
import { problemMessage } from '../../core/problem';
import { emptyVariantForm, variantBody, variantFormFrom } from '../../core/variant-form';
import { FieldFeedback } from '../../shared/field-feedback';

/**
 * Alta (/productos/:productId/variantes/nueva) y edición (/productos/:productId/variantes/:variantId/editar) de una
 * variante, cada una en su ruta. La categoría sale del producto, así que el enlace directo y la recarga funcionan.
 */
@Component({
  selector: 'app-variante-form',
  imports: [FormField, FieldFeedback, RouterLink, TPipe],
  template: `
    <a [routerLink]="listLink()" [queryParams]="listQuery()" class="back-link">{{ 'variantes.back' | t }}</a>
    <div class="page-head">
      <div>
        <h1 class="page-title">{{ title() }}</h1>
        @if (product(); as p) { <p class="page-sub">{{ p.name }} · {{ p.brand.name }}</p> }
      </div>
    </div>

    @if (original(); as v) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(v) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-3xl p-5">
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="space-y-6" novalidate (submit)="save($event)">
          <fieldset class="form-section grid-cols-2 sm:grid-cols-4">
            <legend>{{ (isLens() ? 'variantes.sections.rx' : 'variantes.sections.variant') | t }}</legend>
            <div class="col-span-2 sm:col-span-4">
              <label for="sku" class="field-label">{{ 'common.sku' | t }}</label>
              <input id="sku" class="field optic w-full" autocomplete="off" spellcheck="false" aria-describedby="sku-hint" [formField]="model.sku" />
              <p id="sku-hint" class="field-hint">{{ 'variantes.skuHint' | t }}</p>
            </div>
            @if (isFrame()) {
              <div class="col-span-2">
                <label for="fcolor" class="field-label">{{ 'variantes.color' | t }}</label>
                <select id="fcolor" class="field w-full" [formField]="model.color">
                  <option value="">{{ 'common.choose' | t }}</option>
                  @for (o of frameColors(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
            } @else if (isLens()) {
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
            <a [routerLink]="listLink()" [queryParams]="listQuery()" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class VarianteForm implements OnInit {
  /** :productId de la ruta. */
  readonly productId = input.required<string>();
  /** :variantId de /editar; sin él, es un alta. */
  readonly variantId = input<string>();

  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  private readonly catalogs = inject(CatalogStore);
  protected readonly product = signal<AdminProduct | null>(null);
  /** Variante en edición tal como llegó (auditoría y color oculto del catálogo). */
  protected readonly original = signal<AdminVariant | null>(null);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);

  protected readonly editingId = computed(() => this.variantId() ?? null);
  protected readonly title = computed(() => t(this.editingId() ? 'variantes.edit' : 'variantes.new'));
  private readonly category = computed(() => this.product()?.category ?? ProductCategory.contact_lens);
  protected readonly isFrame = computed(() => this.category() === ProductCategory.frame);
  protected readonly isLens = computed(() => this.category() === ProductCategory.contact_lens);
  protected readonly frameColors = computed(() => this.catalogs.options('frame_color', this.original()?.color ?? null));
  protected readonly listLink = computed(() => ['/productos', this.productId(), 'variantes']);
  /** La lista también acepta ?categoria= (mientras carga el producto). */
  protected readonly listQuery = computed(() => (this.product() ? { categoria: this.product()!.category } : {}));
  protected readonly audit = auditSummary;

  protected readonly state = signal(emptyVariantForm());
  protected readonly model = form(this.state, (p) => {
    required(p.sku);
    required(p.base_curve, { when: () => this.isLens() });
    required(p.diameter, { when: () => this.isLens() });
    required(p.color, { when: () => this.isFrame() });
    required(p.price_pesos);
    min(p.price_pesos, 0.01);
    min(p.stock, 0);
    // Al editar, la existencia solo cambia con "Ajustar existencia" en la lista (queda motivo e historial).
    disabled(p.stock, ({ valueOf }) => this.editingId() !== null || valueOf(p.on_demand));
  });

  async ngOnInit() {
    const id = this.editingId();
    let what = 'product';
    try {
      const [product, variant] = await Promise.all([
        firstValueFrom(this.api.adminGetProduct(this.productId())),
        id ? firstValueFrom(this.api.adminGetVariant(id)).catch((e: unknown) => { what = 'variant'; throw e; }) : Promise.resolve(null),
      ]);
      // Una variante de otro producto no se edita desde esta ruta.
      if (variant && variant.product_id !== product.id) return this.loadError.set(t('variantes.notFound'));
      this.product.set(product);
      // Sin catálogo no hay colores de armazón: se avisa en lugar de ofrecer un formulario vacío.
      if (product.category === ProductCategory.frame && !(await this.catalogs.load())) return this.loadError.set(this.catalogs.error());
      if (variant) {
        this.original.set(variant);
        this.state.set(variantFormFrom(variant));
      }
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      if (!gone) return this.loadError.set(problemMessage(e, t('variantes.loadOneFailed')));
      this.loadError.set(t(what === 'variant' ? 'variantes.notFound' : 'variantes.productNotFound'));
    }
  }

  protected async save(event: Event) {
    event.preventDefault();
    // Doble clic: el segundo submit llega antes de que el render deshabilite el botón.
    if (this.busy()) return;
    if (!revealErrors(this.model)) return this.error.set(t('common.checkRequired'));
    const body = variantBody(this.state(), this.category(), this.productId());
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      const saved = await firstValueFrom(id ? this.api.adminUpdateVariant(id, body) : this.api.adminCreateVariant(body));
      // La lista anuncia el resultado (role=status) al volver.
      await this.router.navigate(this.listLink(), {
        queryParams: this.listQuery(),
        state: { notice: t('variantes.saved', { sku: saved.sku }) },
      });
    } catch (e) {
      this.error.set(problemMessage(e, t('variantes.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
