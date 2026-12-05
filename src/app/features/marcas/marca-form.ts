import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminBrand } from '../../api/generated/model';
import { auditSummary } from '../../core/audit';
import { revealErrors } from '../../core/form-errors';
import { problemMessage } from '../../core/problem';
import { slugify } from '../../core/slug';
import { t, TPipe } from '../../core/i18n';
import { FieldFeedback } from '../../shared/field-feedback';

/** Alta (/marcas/nueva) y edición (/marcas/:brandId/editar) de una marca, cada una en su ruta. */
@Component({
  selector: 'app-marca-form',
  imports: [FormField, FieldFeedback, RouterLink, TPipe],
  template: `
    <a routerLink="/marcas" class="back-link">{{ 'marcas.back' | t }}</a>
    <div class="page-head">
      <h1 class="page-title">{{ title() }}</h1>
    </div>

    @if (original(); as b) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(b) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-xl p-5">
        <p class="field-hint mt-0 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="space-y-4" novalidate (submit)="save($event)">
          <div>
            <label for="name" class="field-label">{{ 'common.name' | t }}</label>
            <input id="name" class="field w-full" autocomplete="off" [formField]="model.name" (input)="autoSlug()" />
          </div>
          <div>
            <label for="slug" class="field-label">{{ 'marcas.slugUrl' | t }}</label>
            <input id="slug" class="field optic w-full" autocomplete="off" spellcheck="false" aria-describedby="slug-hint"
              [formField]="model.slug" (input)="slugTouched = true" />
            <p id="slug-hint" class="field-hint">{{ 'marcas.slugHint' | t }}</p>
          </div>
          @if (error()) { <p role="alert" class="alert-error">{{ error() }}</p> }
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <a routerLink="/marcas" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class MarcaForm implements OnInit {
  /** Id de la ruta /marcas/:brandId/editar; sin él, es un alta. */
  readonly brandId = input<string>();

  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** Marca en edición tal como llegó (para la línea de auditoría). */
  protected readonly original = signal<AdminBrand | null>(null);

  protected readonly editingId = computed(() => this.brandId() ?? null);
  protected readonly title = computed(() => t(this.editingId() ? 'marcas.edit' : 'marcas.new'));
  protected readonly audit = auditSummary;
  protected slugTouched = false;

  private readonly state = signal({ name: '', slug: '' });
  protected readonly model = form(this.state, (f) => {
    required(f.name);
    required(f.slug);
  });

  async ngOnInit() {
    const id = this.editingId();
    if (!id) return this.ready.set(true);
    try {
      const brand = await firstValueFrom(this.api.adminGetBrand(id));
      this.slugTouched = true;
      this.original.set(brand);
      this.state.set({ name: brand.name, slug: brand.slug });
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('marcas.notFound') : problemMessage(e, t('marcas.loadOneFailed')));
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
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      const body = { name: this.state().name.trim(), slug: this.state().slug.trim() };
      const saved = await firstValueFrom(id ? this.api.adminUpdateBrand(id, body) : this.api.adminCreateBrand(body));
      // La lista anuncia el resultado (aria-live) al volver.
      await this.router.navigate(['/marcas'], { state: { notice: t('marcas.saved', { name: saved.name }) } });
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : 0;
      if (status === 409) this.error.set(t('marcas.duplicate'));
      else if (status === 404) this.error.set(t('marcas.notFound'));
      else this.error.set(problemMessage(e, t('marcas.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
