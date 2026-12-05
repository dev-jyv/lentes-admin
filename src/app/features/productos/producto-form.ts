import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { ProductCategory } from '../../api/generated/model';
import type { AdminBrand, AdminProduct } from '../../api/generated/model';
import { CatalogStore } from '../../core/catalogs';
import { auditSummary } from '../../core/audit';
import { CATEGORY_LABEL, toOptions } from '../../core/frame-labels';
import { problemMessage } from '../../core/problem';
import {
  emptyProductForm, productBody, productFormFrom, productFormSchema, progressiveEligible, WARRANTY,
} from '../../core/product-form';
import { slugify } from '../../core/slug';
import { t, TPipe } from '../../core/i18n';
import { revealErrors } from '../../core/form-errors';
import { FieldFeedback } from '../../shared/field-feedback';

/** Alta (/productos/nuevo) y edición (/productos/:productId/editar) de un producto, cada una en su ruta. */
@Component({
  selector: 'app-producto-form',
  imports: [FormField, FieldFeedback, RouterLink, TPipe],
  template: `
    <a routerLink="/productos" class="back-link">{{ 'imagenes.back' | t }}</a>
    <div class="page-head">
      <h1 class="page-title">{{ title() }}</h1>
    </div>

    @if (original(); as p) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(p) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-3xl p-5">
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="space-y-6" novalidate (submit)="save($event)">
          <fieldset class="form-section sm:grid-cols-2">
            <legend>{{ 'productos.sections.general' | t }}</legend>
            <div class="sm:col-span-2">
              <label for="category" class="field-label">{{ 'productos.category' | t }}</label>
              <select id="category" class="field w-full" [formField]="model.category" [attr.aria-describedby]="editingId() ? 'category-hint' : null">
                @for (o of categories; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
              </select>
              @if (editingId()) { <p id="category-hint" class="field-hint">{{ 'productos.categoryLocked' | t }}</p> }
            </div>
            <div>
              <label for="brand" class="field-label">{{ 'productos.brand' | t }}</label>
              <select id="brand" class="field w-full" [formField]="model.brand_id">
                <option value="">{{ 'common.choose' | t }}</option>
                @for (b of brandOptions(); track b.id) { <option [value]="b.id">{{ b.label }}</option> }
              </select>
            </div>
            <div>
              <label for="pname" class="field-label">{{ 'common.name' | t }}</label>
              <input id="pname" class="field w-full" autocomplete="off" [formField]="model.name" (input)="autoSlug()" />
            </div>
            <div class="sm:col-span-2">
              <label for="pslug" class="field-label">{{ 'marcas.slugUrl' | t }}</label>
              <input id="pslug" class="field optic w-full" autocomplete="off" spellcheck="false" aria-describedby="pslug-hint" [formField]="model.slug" (input)="slugTouched = true" />
              <p id="pslug-hint" class="field-hint">{{ 'productos.slugHint' | t }}</p>
            </div>
          </fieldset>

          @if (isFrame()) {
            <fieldset class="form-section sm:grid-cols-2">
              <legend>{{ 'productos.sections.features' | t }}</legend>
              <div>
                <label for="shape" class="field-label">{{ 'productos.shape' | t }}</label>
                <select id="shape" class="field w-full" [formField]="model.shape">
                  @for (o of shapes(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="fmaterial" class="field-label">{{ 'productos.frameMaterial' | t }}</label>
                <select id="fmaterial" class="field w-full" [formField]="model.frame_material">
                  @for (o of frameMaterials(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="rim" class="field-label">{{ 'productos.rim' | t }}</label>
                <select id="rim" class="field w-full" [formField]="model.rim">
                  @for (o of rims(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="gender" class="field-label">{{ 'productos.gender' | t }}</label>
                <select id="gender" class="field w-full" [formField]="model.gender">
                  @for (o of genders(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="fsize" class="field-label">{{ 'productos.size' | t }}</label>
                <select id="fsize" class="field w-full" [formField]="model.size">
                  <option value="">{{ 'productos.unknown' | t }}</option>
                  @for (o of sizes(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="hinges" class="field-label">{{ 'productos.springHinges' | t }}</label>
                <select id="hinges" class="field w-full" [formField]="model.spring_hinges">
                  @for (o of tri; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="pads" class="field-label">{{ 'productos.nosePads' | t }}</label>
                <select id="pads" class="field w-full" [formField]="model.adjustable_nose_pads">
                  @for (o of tri; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
            </fieldset>

            <fieldset class="form-section grid-cols-2 sm:grid-cols-3">
              <legend>{{ 'productos.sections.measures' | t }}</legend>
              <div>
                <label for="lwidth" class="field-label">{{ 'productos.lensWidth' | t }}</label>
                <input id="lwidth" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.lens_width_mm" />
              </div>
              <div>
                <label for="bridge" class="field-label">{{ 'productos.bridge' | t }}</label>
                <input id="bridge" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.bridge_mm" />
              </div>
              <div>
                <label for="temple" class="field-label">{{ 'productos.temple' | t }}</label>
                <input id="temple" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.temple_mm" />
              </div>
              <div>
                <label for="lheight" class="field-label">{{ 'productos.lensHeight' | t }}</label>
                <input id="lheight" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.lens_height_mm" aria-describedby="progressive" />
                <p id="progressive" class="field-hint" aria-live="polite">
                  {{ 'productos.progressive' | t }}: <span class="font-semibold text-foreground">{{ progressiveText() }}</span>
                </p>
              </div>
              <div>
                <label for="fwidth" class="field-label">{{ 'productos.frameWidth' | t }}</label>
                <input id="fwidth" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.frame_width_mm" />
              </div>
              <div>
                <label for="weight" class="field-label">{{ 'productos.weight' | t }}</label>
                <input id="weight" type="number" inputmode="numeric" class="field optic w-full" [formField]="model.weight_g" />
              </div>
            </fieldset>

            <fieldset class="form-section sm:grid-cols-2">
              <legend>{{ 'productos.includes' | t }}</legend>
              <div id="includes" class="grid gap-x-4 sm:col-span-2 sm:grid-cols-2">
                @for (o of includes(); track o.value) {
                  <label class="check"><input type="checkbox" [formField]="model.includes[o.value]" /> {{ o.label }}</label>
                }
              </div>
              <div>
                <label for="warranty" class="field-label">{{ 'productos.warrantyMonths' | t }}</label>
                <input id="warranty" type="number" inputmode="numeric" class="field w-full" [formField]="model.warranty_months"
                  [attr.aria-describedby]="hasWarranty() ? null : 'warranty-hint'" />
                @if (!hasWarranty()) {
                  <p id="warranty-hint" class="field-hint">{{ 'productos.warrantyHint' | t }}</p>
                }
              </div>
            </fieldset>
          } @else if (!isSolution()) {
            <fieldset class="form-section sm:grid-cols-2">
              <legend>{{ 'productos.sections.specs' | t }}</legend>
              <div>
                <label for="lens" class="field-label">{{ 'productos.lensType' | t }}</label>
                <select id="lens" class="field w-full" [formField]="model.lens_type">
                  @for (o of lensTypes(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="repl" class="field-label">{{ 'productos.replacement' | t }}</label>
                <select id="repl" class="field w-full" [formField]="model.replacement">
                  @for (o of replacements(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="pieces" class="field-label">{{ 'productos.pieces' | t }}</label>
                <input id="pieces" type="number" inputmode="numeric" class="field w-full" [formField]="model.pieces_per_box" />
              </div>
              <div>
                <label for="water" class="field-label">{{ 'productos.water' | t }}</label>
                <input id="water" type="number" inputmode="decimal" step="0.1" class="field w-full" [formField]="model.water_content_pct" />
              </div>
              <div>
                <label for="material" class="field-label">{{ 'productos.material' | t }}</label>
                <input id="material" class="field w-full" [formField]="model.material" />
              </div>
              <div>
                <label for="manufacturer" class="field-label">{{ 'productos.manufacturer' | t }}</label>
                <input id="manufacturer" class="field w-full" [formField]="model.manufacturer" />
              </div>
              <div>
                <label for="uv" class="field-label">{{ 'productos.uvBlocking' | t }}</label>
                <select id="uv" class="field w-full" [formField]="model.uv_blocking">
                  @for (o of tri; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label for="tint" class="field-label">{{ 'productos.visibilityTint' | t }}</label>
                <select id="tint" class="field w-full" [formField]="model.visibility_tint">
                  @for (o of tri; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div class="sm:col-span-2">
                <label for="pnote" class="field-label">{{ 'productos.packageNote' | t }}</label>
                <input id="pnote" class="field w-full" [formField]="model.package_note" />
              </div>
            </fieldset>
          }

          <fieldset class="form-section">
            <legend>{{ 'productos.sections.publish' | t }}</legend>
            <div>
              <label for="desc" class="field-label">{{ 'common.description' | t }}</label>
              <textarea id="desc" rows="4" class="field w-full" [formField]="model.description"></textarea>
            </div>
            <div class="flex flex-wrap gap-x-6">
              @if (!isFrame() && !isSolution()) {
                <label class="check"><input type="checkbox" [formField]="model.requires_prescription" /> {{ 'productos.requiresPrescription' | t }}</label>
              }
              <label class="check"><input type="checkbox" [formField]="model.active" /> {{ 'productos.activeVisible' | t }}</label>
            </div>
          </fieldset>

          @if (error()) { <p role="alert" class="alert-error">{{ error() }}</p> }
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <a routerLink="/productos" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class ProductoForm implements OnInit {
  /** Id de la ruta /productos/:productId/editar; sin él, es un alta. */
  readonly productId = input<string>();

  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  protected readonly catalogs = inject(CatalogStore);
  /** Todas las marcas vivas (activas e inactivas), del listado del admin. */
  private readonly brands = signal<AdminBrand[]>([]);
  protected readonly busy = signal(false);
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);

  protected readonly editingId = computed(() => this.productId() ?? null);
  protected readonly title = computed(() => t(this.editingId() ? 'productos.edit' : 'productos.new'));
  /** Producto en edición tal como llegó: sus valores ocultos se siguen ofreciendo, marcados "(oculto)". */
  protected readonly original = signal<AdminProduct | null>(null);
  protected readonly lensTypes = computed(() => this.catalogs.options('lens_type', this.original()?.lens_type));
  protected readonly replacements = computed(() => this.catalogs.options('replacement', this.original()?.replacement));
  protected readonly categories = toOptions(CATEGORY_LABEL);
  /** Marcas activas; la del producto en edición se conserva aunque esté inactiva, marcada "(inactiva)". */
  protected readonly brandOptions = computed(() => {
    const keep = this.original()?.brand.id;
    return this.brands()
      .filter((b) => b.active || b.id === keep)
      .map((b) => ({ id: b.id, label: b.active ? b.name : t('marcas.inactiveOption', { name: b.name }) }));
  });
  protected readonly shapes = computed(() => this.catalogs.options('frame_shape', this.original()?.frame?.shape));
  protected readonly frameMaterials = computed(() => this.catalogs.options('frame_material', this.original()?.frame?.material));
  protected readonly rims = computed(() => this.catalogs.options('frame_rim', this.original()?.frame?.rim));
  protected readonly genders = computed(() => this.catalogs.options('frame_gender', this.original()?.frame?.gender));
  protected readonly sizes = computed(() => this.catalogs.options('frame_size', this.original()?.frame?.size));
  // Solo las casillas que el formulario tiene (se arma con el catálogo al abrirlo).
  protected readonly includes = computed(() =>
    this.catalogs.options('frame_include', this.original()?.frame?.includes ?? []).filter((o) => o.value in this.state().includes),
  );
  protected readonly tri = [
    { value: '', label: t('productos.unknown') },
    { value: 'yes', label: t('productos.yes') },
    { value: 'no', label: t('productos.no') },
  ];

  protected readonly state = signal(emptyProductForm());
  protected readonly model = form(this.state, productFormSchema(() => this.editingId() !== null));
  protected readonly isFrame = computed(() => this.state().category === ProductCategory.frame);
  protected readonly isSolution = computed(() => this.state().category === ProductCategory.solution);
  protected readonly hasWarranty = computed(() => this.state().includes[WARRANTY] === true);
  protected readonly progressiveText = computed(() => {
    const ok = progressiveEligible(this.state().lens_height_mm);
    return ok == null ? '—' : t(ok ? 'productos.yes' : 'productos.no');
  });
  protected slugTouched = false;
  protected readonly audit = auditSummary;

  async ngOnInit() {
    const id = this.editingId();
    try {
      const [brands, catalogs, product] = await Promise.all([
        firstValueFrom(this.api.adminListBrands()),
        this.catalogs.load(),
        id ? firstValueFrom(this.api.adminGetProduct(id)) : Promise.resolve(null),
      ]);
      this.brands.set(brands.items);
      // Sin catálogo no hay opciones de forma, color, tipo de lente…: se avisa en lugar de ofrecer un formulario vacío.
      if (!catalogs) return this.loadError.set(this.catalogs.error());
      if (product) {
        this.slugTouched = true;
        this.original.set(product);
        this.state.set(productFormFrom(product, this.catalogs.catalogs()));
      } else {
        this.state.set(emptyProductForm(this.catalogs.catalogs()));
      }
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('productos.notFound') : problemMessage(e, t('productos.formLoadFailed')));
    }
  }

  protected autoSlug() {
    if (!this.slugTouched && !this.editingId()) this.state.update((s) => ({ ...s, slug: slugify(s.name) }));
  }

  protected async save(event: Event) {
    event.preventDefault();
    // Doble clic: el segundo submit llega antes de que el render deshabilite el botón.
    if (this.busy()) return;
    if (!revealErrors(this.model)) return this.error.set(t('common.checkRequired'));
    const body = productBody(this.state());
    if (typeof body === 'string') return this.error.set(body);
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      const saved = await firstValueFrom(id ? this.api.adminUpdateProduct(id, body) : this.api.adminCreateProduct(body));
      // La lista anuncia el resultado (aria-live) al volver.
      await this.router.navigate(['/productos'], { state: { notice: t('productos.saved', { name: saved.name }) } });
    } catch (e) {
      this.error.set(problemMessage(e, t('productos.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
