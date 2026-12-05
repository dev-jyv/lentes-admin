import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField, maxLength, min, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminLensTreatment, VisionType } from '../../api/generated/model';
import { auditSummary } from '../../core/audit';
import { toOptions } from '../../core/frame-labels';
import {
  emptyTreatmentForm, MAX_BADGE, MAX_TREATMENT_DESCRIPTION, MAX_TREATMENT_NAME, toggleVision, TREATMENT_ICON_LABEL, TREATMENT_VISIONS,
  treatmentFormFrom, treatmentInput, VISION_LABEL, type TreatmentForm,
} from '../../core/lens-treatments';
import { problemMessage } from '../../core/problem';
import { slugify } from '../../core/slug';
import { t, TPipe } from '../../core/i18n';
import { revealErrors } from '../../core/form-errors';
import { FieldFeedback } from '../../shared/field-feedback';

/** La lista de tratamientos es la pestaña "Tratamientos" de /micas (`?pestana=tratamientos`). */
const TREATMENTS_LIST = '/micas';
const TREATMENTS_TAB = { pestana: 'tratamientos' };

/** Alta (/micas/tratamientos/nuevo) y edición (/micas/tratamientos/:treatmentId/editar) de un tratamiento de micas. */
@Component({
  selector: 'app-tratamiento-form',
  imports: [FormField, FieldFeedback, RouterLink, TPipe],
  template: `
    <a [routerLink]="list" [queryParams]="tab" class="back-link">{{ 'tratamientos.back' | t }}</a>
    <div class="page-head">
      <h1 class="page-title">{{ title() }}</h1>
    </div>

    @if (original(); as tr) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(tr) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-3xl p-5">
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="grid gap-4 sm:grid-cols-2" novalidate (submit)="save($event)">
          <div>
            <label for="tname" class="field-label">{{ 'tratamientos.name' | t }}</label>
            <input id="tname" class="field w-full" autocomplete="off" [formField]="model.name" (input)="autoSlug()" />
          </div>
          <div>
            <label for="tslug" class="field-label">{{ 'common.slug' | t }}</label>
            <input id="tslug" class="field optic w-full" autocomplete="off" spellcheck="false" [formField]="model.slug" (input)="slugTouched = true" />
          </div>
          <div>
            <label for="ticon" class="field-label">{{ 'tratamientos.icon' | t }}</label>
            <select id="ticon" class="field w-full" [formField]="model.icon">
              @for (o of icons; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
            </select>
          </div>
          <div>
            <label for="tprice" class="field-label">{{ 'tratamientos.pricePesos' | t }}</label>
            <input id="tprice" type="number" step="0.01" inputmode="decimal" class="field w-full" [formField]="model.price_pesos" />
          </div>
          <div class="sm:col-span-2">
            <label for="tdesc" class="field-label">{{ 'tratamientos.description' | t }}</label>
            <textarea id="tdesc" rows="2" class="field w-full" [formField]="model.description"></textarea>
          </div>
          <div class="sm:col-span-2">
            <label for="tbadge" class="field-label">{{ 'micas.badge' | t }}</label>
            <input id="tbadge" class="field w-full" [formField]="model.badge" />
          </div>
          <fieldset class="sm:col-span-2" aria-describedby="tvision-hint">
            <legend class="field-label">{{ 'tratamientos.visionTypes' | t }}</legend>
            <div class="flex flex-wrap gap-x-5 gap-y-2">
              @for (v of visions; track v) {
                <label class="check">
                  <input type="checkbox" [value]="v" [checked]="state().vision_types.includes(v)" (change)="setVision(v, $event)" />
                  {{ visionLabel[v] }}
                </label>
              }
            </div>
            <p id="tvision-hint" class="field-hint">{{ 'tratamientos.visionTypesHint' | t }}</p>
          </fieldset>
          <label class="check sm:col-span-2"><input type="checkbox" [formField]="model.active" /> {{ 'micas.activeForSale' | t }}</label>
          @if (error()) { <p role="alert" class="alert-error sm:col-span-2">{{ error() }}</p> }
          <div class="form-actions sm:col-span-2">
            <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <a [routerLink]="list" [queryParams]="tab" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class TratamientoForm implements OnInit {
  /** Id de la ruta /micas/tratamientos/:treatmentId/editar; sin él, es un alta. */
  readonly treatmentId = input<string>();

  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  protected readonly list = TREATMENTS_LIST;
  protected readonly tab = TREATMENTS_TAB;
  protected readonly busy = signal(false);
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly editingId = computed(() => this.treatmentId() ?? null);
  protected readonly title = computed(() => t(this.editingId() ? 'tratamientos.edit' : 'tratamientos.new'));
  protected readonly original = signal<AdminLensTreatment | null>(null);
  protected readonly icons = toOptions(TREATMENT_ICON_LABEL);
  protected readonly visions = TREATMENT_VISIONS;
  protected readonly visionLabel = VISION_LABEL;
  protected readonly audit = auditSummary;
  protected slugTouched = false;

  protected readonly state = signal<TreatmentForm>(emptyTreatmentForm());
  protected readonly model = form(this.state, (f) => {
    required(f.name);
    maxLength(f.name, MAX_TREATMENT_NAME);
    required(f.slug);
    maxLength(f.description, MAX_TREATMENT_DESCRIPTION);
    maxLength(f.badge, MAX_BADGE);
    required(f.price_pesos);
    min(f.price_pesos, 0);
  });

  async ngOnInit() {
    const id = this.editingId();
    if (!id) return this.ready.set(true);
    try {
      const tr = await firstValueFrom(this.api.adminGetLensTreatment(id));
      this.slugTouched = true;
      this.original.set(tr);
      this.state.set(treatmentFormFrom(tr));
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('tratamientos.notFound') : problemMessage(e, t('tratamientos.loadOneFailed')));
    }
  }

  protected autoSlug() {
    if (!this.slugTouched && !this.editingId()) this.state.update((s) => ({ ...s, slug: slugify(s.name) }));
  }

  protected setVision(v: VisionType, event: Event) {
    const on = (event.target as HTMLInputElement).checked;
    this.state.update((s) => ({ ...s, vision_types: toggleVision(s.vision_types, v, on) }));
  }

  protected async save(event: Event) {
    event.preventDefault();
    // Doble clic: el segundo submit llega antes de que el render deshabilite el botón.
    if (this.busy()) return;
    if (!revealErrors(this.model)) return this.error.set(t('common.checkRequired'));
    const body = treatmentInput(this.state());
    if (typeof body === 'string') return this.error.set(body);
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      const saved = await firstValueFrom(id ? this.api.adminUpdateLensTreatment(id, body) : this.api.adminCreateLensTreatment(body));
      // La lista anuncia el resultado (aria-live) al volver, con la pestaña de tratamientos seleccionada.
      await this.router.navigate([this.list], { queryParams: this.tab, state: { notice: t('tratamientos.saved', { name: saved.name }) } });
    } catch (e) {
      this.error.set(problemMessage(e, t('tratamientos.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
