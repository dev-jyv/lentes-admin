import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField, maxLength, readonly, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { CatalogKind } from '../../api/generated/model';
import type { CatalogValue } from '../../api/generated/model';
import { auditSummary } from '../../core/audit';
import {
  catalogCode, CatalogStore, catalogValueInput, catalogValuePatch, isFixedCatalog, MAX_CATALOG_LABEL, normalizeSwatch,
  type CatalogValueForm,
} from '../../core/catalogs';
import { revealErrors } from '../../core/form-errors';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { FieldFeedback } from '../../shared/field-feedback';
import { KIND_LABEL, toKind } from './catalogos';

/** Alta (/catalogos/:catalog/nuevo) y edición (/catalogos/:catalog/:code/editar) de un valor de catálogo. */
@Component({
  selector: 'app-catalogo-valor-form',
  imports: [FormField, FieldFeedback, RouterLink, TPipe],
  template: `
    <a routerLink="/catalogos" [queryParams]="back()" class="back-link">{{ 'catalogos.back' | t }}</a>
    <div class="page-head">
      <h1 class="page-title">{{ title() }}</h1>
    </div>

    @if (original(); as v) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(v) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-3xl p-5">
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="grid gap-4 sm:grid-cols-2" novalidate (submit)="save($event)">
          <div>
            <label for="vlabel" class="field-label">{{ 'catalogos.label' | t }}</label>
            <input id="vlabel" class="field w-full" autocomplete="off" [formField]="model.label" (input)="autoCode()" />
          </div>
          <div>
            <label for="vcode" class="field-label">{{ 'catalogos.code' | t }}</label>
            <input id="vcode" class="field optic w-full" autocomplete="off" spellcheck="false" aria-describedby="vcode-hint"
              [formField]="model.code" (input)="codeTouched = true" />
            <p id="vcode-hint" class="field-hint">{{ editingCode() ? ('catalogos.codeLocked' | t) : ('catalogos.codeHint' | t) }}</p>
          </div>
          @if (isColor()) {
            <div class="sm:col-span-2">
              <label for="vswatch" class="field-label">{{ 'catalogos.swatch' | t }}</label>
              <div class="flex flex-wrap items-center gap-3">
                <span class="size-10 shrink-0 rounded-full border border-border" [style.background]="preview()" role="img" [attr.aria-label]="'catalogos.swatchPreview' | t"></span>
                <input id="vswatch" class="field optic min-w-0 flex-1" aria-describedby="vswatch-hint" placeholder="#1a1a1a" [formField]="model.swatch" />
                <label class="btn btn-secondary">
                  <input type="color" class="size-5 cursor-pointer border-0 bg-transparent p-0" [value]="pickerValue()" (input)="pickColor($event)" />
                  {{ 'catalogos.pickColor' | t }}
                </label>
              </div>
              <p id="vswatch-hint" class="field-hint">{{ 'catalogos.swatchHint' | t }}</p>
            </div>
          }
          @if (error()) { <p role="alert" class="alert-error sm:col-span-2">{{ error() }}</p> }
          <div class="form-actions sm:col-span-2">
            <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <a routerLink="/catalogos" [queryParams]="back()" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class CatalogoValorForm implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  private readonly store = inject(CatalogStore);

  /** Parámetros de la ruta (withComponentInputBinding). */
  readonly catalog = input.required<string>();
  readonly code = input<string>();

  protected readonly kind = computed(() => toKind(this.catalog()));
  protected readonly editingCode = computed(() => this.code() ?? null);
  protected readonly isColor = computed(() => this.kind() === CatalogKind.frame_color);
  protected readonly title = computed(() => {
    const kind = this.kind();
    const action = t(this.editingCode() ? 'catalogos.edit' : 'catalogos.new');
    return kind ? `${action} · ${KIND_LABEL[kind]}` : action;
  });
  /** La lista vuelve con este catálogo seleccionado. */
  protected readonly back = computed(() => (this.kind() ? { catalogo: this.kind() } : {}));

  protected readonly busy = signal(false);
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** Valor en edición tal como llegó (para la auditoría). */
  protected readonly original = signal<CatalogValue | null>(null);
  protected codeTouched = false;
  protected readonly audit = auditSummary;

  private readonly state = signal<CatalogValueForm>({ label: '', code: '', swatch: '' });
  protected readonly model = form(this.state, (f) => {
    required(f.label);
    maxLength(f.label, MAX_CATALOG_LABEL);
    maxLength(f.code, 40);
    // El código no cambia después de creado (SPEC 16, punto 6).
    readonly(f.code, () => this.editingCode() !== null);
  });
  protected readonly preview = computed(() => normalizeSwatch(this.state().swatch) ?? 'transparent');
  /** El selector nativo solo entiende #rrggbb: con un degradado muestra su primer color. */
  protected readonly pickerValue = computed(() => /#[0-9a-f]{6}/i.exec(this.state().swatch)?.[0].toLowerCase() ?? '#000000');

  async ngOnInit() {
    const kind = this.kind();
    const code = this.editingCode();
    if (!kind) return this.loadError.set(t('catalogos.kindNotFound'));
    if (!code) {
      // Tipo de lente y reemplazo no admiten valores nuevos (la lista no ofrece el botón; esto cubre el enlace directo).
      if (isFixedCatalog(kind)) return this.loadError.set(t('catalogos.errors.fixed'));
      return this.ready.set(true);
    }
    try {
      const value = await firstValueFrom(this.api.adminGetCatalogValue(kind, code));
      this.codeTouched = true;
      this.original.set(value);
      this.state.set({ label: value.label, code: value.code, swatch: value.swatch ?? '' });
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('catalogos.notFound') : problemMessage(e, t('catalogos.loadFailed')));
    }
  }

  protected autoCode() {
    if (!this.codeTouched && !this.editingCode()) this.state.update((s) => ({ ...s, code: catalogCode(s.label) }));
  }

  protected pickColor(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.state.update((s) => ({ ...s, swatch: value }));
  }

  protected async save(event: Event) {
    event.preventDefault();
    // Doble clic: el segundo submit llega antes de que el render deshabilite el botón.
    if (this.busy()) return;
    const kind = this.kind();
    if (!kind) return;
    if (!revealErrors(this.model)) return this.error.set(t('common.checkRequired'));
    const code = this.editingCode();
    const s = this.state();
    const body = code ? catalogValuePatch(kind, s) : catalogValueInput(kind, s);
    if (typeof body === 'string') return this.error.set(body);
    this.busy.set(true);
    this.error.set(null);
    try {
      const request = code
        ? this.api.adminUpdateCatalogValue(kind, code, body)
        : this.api.adminCreateCatalogValue(kind, { ...body, label: body.label ?? s.label.trim() });
      const saved = await firstValueFrom(request);
      // Las demás pantallas leen el catálogo de la sesión: se deja al día.
      this.store.upsert(kind, saved);
      // La lista anuncia el resultado (aria-live) al volver, con este catálogo seleccionado.
      await this.router.navigate(['/catalogos'], {
        queryParams: { catalogo: kind },
        state: { notice: t('catalogos.saved', { label: saved.label }) },
      });
    } catch (e) {
      this.error.set(problemMessage(e, t('catalogos.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
