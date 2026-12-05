import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField, maxLength, min, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { VisionType } from '../../api/generated/model';
import type { AdminLensPackage, LensPackageInput } from '../../api/generated/model';
import { auditSummary } from '../../core/audit';
import { toOptions } from '../../core/frame-labels';
import { MAX_BADGE, VISION_LABEL } from '../../core/lens-treatments';
import { centsToPesos, pesosToCents } from '../../core/money';
import { problemMessage } from '../../core/problem';
import { slugify } from '../../core/slug';
import { t, TPipe } from '../../core/i18n';
import { revealErrors } from '../../core/form-errors';
import { FieldFeedback } from '../../shared/field-feedback';

interface PackageForm {
  name: string;
  slug: string;
  description: string;
  vision_type: VisionType;
  badge: string;
  price_pesos: number | null;
  active: boolean;
}

const empty = (): PackageForm => ({
  name: '', slug: '', description: '', vision_type: VisionType.single_vision, badge: '', price_pesos: null, active: true,
});

/** La lista de paquetes es la pestaña por defecto de Micas; se pide explícita por si cambia. */
const LIST = ['/micas'];
const LIST_QUERY = { pestana: 'paquetes' };

/** Alta (/micas/paquetes/nuevo) y edición (/micas/paquetes/:packageId/editar) de un paquete de micas. */
@Component({
  selector: 'app-paquete-form',
  imports: [FormField, FieldFeedback, RouterLink, TPipe],
  template: `
    <a [routerLink]="list" [queryParams]="listQuery" class="back-link">{{ 'micas.back' | t }}</a>
    <div class="page-head">
      <h1 class="page-title">{{ title() }}</h1>
    </div>

    @if (original(); as p) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(p) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-3xl p-5">
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="grid gap-4 sm:grid-cols-2" novalidate (submit)="save($event)">
          <div>
            <label for="pname" class="field-label">{{ 'common.name' | t }}</label>
            <input id="pname" class="field w-full" autocomplete="off" [formField]="model.name" (input)="autoSlug()" />
          </div>
          <div>
            <label for="pslug" class="field-label">{{ 'common.slug' | t }}</label>
            <input id="pslug" class="field optic w-full" autocomplete="off" spellcheck="false" [formField]="model.slug" (input)="slugTouched = true" />
          </div>
          <div>
            <label for="vision" class="field-label">{{ 'micas.visionType' | t }}</label>
            <select id="vision" class="field w-full" aria-describedby="vision-hint" [formField]="model.vision_type">
              @for (o of visions; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
            </select>
            <p id="vision-hint" class="field-hint">{{ 'micas.visionHint' | t }}</p>
          </div>
          <div>
            <label for="price" class="field-label">{{ 'micas.pricePesos' | t }}</label>
            <input id="price" type="number" inputmode="decimal" step="0.01" class="field w-full" [formField]="model.price_pesos" />
          </div>
          <div class="sm:col-span-2">
            <label for="pbadge" class="field-label">{{ 'micas.badge' | t }}</label>
            <input id="pbadge" class="field w-full" aria-describedby="pbadge-hint" [formField]="model.badge" />
            <p id="pbadge-hint" class="field-hint">{{ 'micas.badgeHint' | t }}</p>
          </div>
          <div class="sm:col-span-2">
            <label for="desc" class="field-label">{{ 'common.description' | t }}</label>
            <textarea id="desc" rows="2" class="field w-full" [formField]="model.description"></textarea>
          </div>
          <label class="check sm:col-span-2"><input type="checkbox" [formField]="model.active" /> {{ 'micas.activeForSale' | t }}</label>
          @if (error()) { <p role="alert" class="alert-error sm:col-span-2">{{ error() }}</p> }
          <div class="form-actions sm:col-span-2">
            <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <a [routerLink]="list" [queryParams]="listQuery" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class PaqueteForm implements OnInit {
  /** Id de la ruta /micas/paquetes/:packageId/editar; sin él, es un alta. */
  readonly packageId = input<string>();

  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  protected readonly list = LIST;
  protected readonly listQuery = LIST_QUERY;
  protected readonly busy = signal(false);
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** Paquete en edición tal como llegó (para la auditoría). */
  protected readonly original = signal<AdminLensPackage | null>(null);
  protected readonly editingId = computed(() => this.packageId() ?? null);
  protected readonly title = computed(() => t(this.editingId() ? 'micas.edit' : 'micas.new'));
  protected readonly visions = toOptions(VISION_LABEL);
  protected readonly audit = auditSummary;
  protected slugTouched = false;

  private readonly state = signal<PackageForm>(empty());
  protected readonly model = form(this.state, (f) => {
    required(f.name);
    required(f.slug);
    required(f.price_pesos);
    min(f.price_pesos, 0);
    maxLength(f.badge, MAX_BADGE);
  });

  async ngOnInit() {
    const id = this.editingId();
    if (!id) return this.ready.set(true);
    try {
      const p = await firstValueFrom(this.api.adminGetLensPackage(id));
      this.slugTouched = true;
      this.original.set(p);
      this.state.set({
        name: p.name, slug: p.slug, description: p.description ?? '', vision_type: p.vision_type, badge: p.badge ?? '',
        price_pesos: centsToPesos(p.price_cents), active: p.active,
      });
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('micas.notFound') : problemMessage(e, t('micas.loadOneFailed')));
    }
  }

  protected autoSlug() {
    if (!this.slugTouched && !this.editingId()) this.state.update((s) => ({ ...s, slug: slugify(s.name) }));
  }

  protected async save(event: Event) {
    event.preventDefault();
    // Doble clic: el segundo submit llega antes de que el render deshabilite el botón.
    if (this.busy()) return;
    if (!revealErrors(this.model)) return this.error.set(t(this.state().badge.length > MAX_BADGE ? 'common.checkLength' : 'common.checkRequired'));
    const s = this.state();
    const body: LensPackageInput = {
      name: s.name.trim(), slug: s.slug.trim(), description: s.description.trim() || null, vision_type: s.vision_type,
      badge: s.badge.trim() || null, price_cents: pesosToCents(s.price_pesos!), active: s.active,
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      const saved = await firstValueFrom(id ? this.api.adminUpdateLensPackage(id, body) : this.api.adminCreateLensPackage(body));
      // La lista anuncia el resultado (aria-live) al volver.
      await this.router.navigate(LIST, { queryParams: LIST_QUERY, state: { notice: t('micas.saved', { name: saved.name }) } });
    } catch (e) {
      this.error.set(problemMessage(e, t('micas.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
