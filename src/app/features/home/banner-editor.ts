import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { BannerPlacement, HeroArt, ProductCategory, PromiseIcon } from '../../api/generated/model';
import type { AdminHomeBanner } from '../../api/generated/model';
import { auditSummary } from '../../core/audit';
import {
  bannerBody, bannerFields, bannerFormFrom, emptyBannerForm, HERO_ARTS, MOSAIC_SLOTS, PROMISE_ICONS, REORDER_SLOT,
  type BannerForm,
} from '../../core/banner-form';
import { CatalogStore } from '../../core/catalogs';
import { CATEGORY_LABEL, toOptions } from '../../core/frame-labels';
import { revealErrors } from '../../core/form-errors';
import { IMAGE_TYPES, ImageType, validateImage } from '../../core/images';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { FieldFeedback } from '../../shared/field-feedback';
import { PromiseIconView } from '../../shared/promise-icon';

const PLACEMENT_LABEL: Record<BannerPlacement, string> = t('labels.placement', { returnObjects: true });
const ICON_LABEL: Record<PromiseIcon, string> = t('labels.promiseIcon', { returnObjects: true });
const ART_LABEL: Record<HeroArt, string> = t('labels.heroArt', { returnObjects: true });
const SLOT_LABEL: Record<string, string> = t('homeAdmin.slots', { returnObjects: true });

const PLACEMENTS = Object.values(BannerPlacement) as string[];
const CATEGORIES = Object.values(ProductCategory) as string[];

/** Formulario prellenado de un alta según el enlace que la abrió (`?placement=menu_card&menu=frame`, `?placement=mosaic&slot=…`). */
export function newBannerForm(placement?: string, menu?: string, slot?: string): BannerForm {
  const p = PLACEMENTS.includes(placement ?? '') ? (placement as BannerPlacement) : BannerPlacement.promo_bar;
  const extra: Partial<BannerForm> = {};
  if (p === BannerPlacement.menu_card && CATEGORIES.includes(menu ?? '')) extra.menu = menu as ProductCategory;
  if (p === BannerPlacement.mosaic && (MOSAIC_SLOTS as readonly string[]).includes(slot ?? '')) extra.slot = slot;
  return emptyBannerForm(p, extra);
}

/** Alta (/home/banners/nuevo) y edición (/home/banners/:bannerId/editar) de un banner, cada una en su ruta. */
@Component({
  selector: 'app-banner-editor',
  imports: [FormField, FieldFeedback, RouterLink, TPipe, PromiseIconView],
  template: `
    <a routerLink="/home" class="back-link">{{ 'homeAdmin.back' | t }}</a>
    <div class="page-head">
      <h1 class="page-title">{{ title() }}</h1>
    </div>

    @if (original(); as b) { <p class="mb-5 text-sm text-muted-foreground">{{ audit(b) }}</p> }

    @if (loadError()) {
      <p role="alert" class="alert-error mb-4">{{ loadError() }}</p>
    } @else if (ready()) {
      <div class="panel-raised max-w-3xl p-5">
        <p class="text-sm text-muted-foreground">{{ 'homeAdmin.honesty' | t }}</p>
        <p class="field-hint mt-1 mb-5">{{ 'forms.requiredNote' | t }}</p>
        <form class="grid gap-4 sm:grid-cols-2" novalidate (submit)="save($event)">
          <div>
            <label for="placement" class="field-label">{{ 'homeAdmin.placement' | t }}</label>
            <select id="placement" class="field w-full" [formField]="model.placement">
              @for (o of placements; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
            </select>
          </div>
          @if (fields().menu) {
            <div>
              <label for="menu" class="field-label">{{ 'homeAdmin.menu' | t }}</label>
              <select id="menu" class="field w-full" [formField]="model.menu">
                <option value="">{{ 'common.choose' | t }}</option>
                @for (o of categories; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
              </select>
            </div>
          }
          @if (fields().slot) {
            <div>
              <label for="slot" class="field-label">{{ 'homeAdmin.slot' | t }}</label>
              <select id="slot" class="field w-full" [attr.aria-describedby]="state().slot ? 'slot-hint' : null" [formField]="model.slot">
                <option value="">{{ 'common.choose' | t }}</option>
                @for (o of slots(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
              </select>
              @if (state().slot && state().slot !== reorderSlot) {
                <p id="slot-hint" class="field-hint">{{ 'homeAdmin.slotPhotoHint' | t }}</p>
              }
              @if (state().slot === reorderSlot) {
                <p id="slot-hint" class="field-hint">{{ 'homeAdmin.slotReorderHint' | t }}</p>
              }
            </div>
          }
          @if (fields().icon) {
            <fieldset class="sm:col-span-2" [attr.aria-describedby]="state().icon === 'delivery' ? 'icon-warning' : null">
              <legend class="field-label">{{ 'homeAdmin.icon' | t }}</legend>
              <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                @for (o of icons; track o.value) {
                  <label class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-input px-3 text-sm has-checked:border-primary has-checked:bg-accent">
                    <input type="radio" [value]="o.value" [formField]="model.icon" />
                    <app-promise-icon class="size-5 text-primary" [icon]="o.value" />
                    {{ o.label }}
                  </label>
                }
              </div>
              @if (state().icon === 'delivery') {
                <p id="icon-warning" class="mt-2 rounded-lg bg-sun-soft px-3 py-2 text-sm text-foreground">{{ 'homeAdmin.deliveryWarning' | t }}</p>
              }
            </fieldset>
          }
          @if (fields().heroMode) {
            <fieldset class="sm:col-span-2">
              <legend class="field-label">{{ 'homeAdmin.heroMode' | t }}</legend>
              <div class="flex flex-wrap gap-4 text-sm">
                <label class="flex items-center gap-2"><input type="radio" value="image" [formField]="model.hero_mode" /> {{ 'homeAdmin.heroImage' | t }}</label>
                <label class="flex items-center gap-2"><input type="radio" value="art" [formField]="model.hero_mode" /> {{ 'homeAdmin.heroArt' | t }}</label>
              </div>
            </fieldset>
          }
          @if (fields().art) {
            <div>
              <label for="art" class="field-label">{{ 'homeAdmin.art' | t }}</label>
              <select id="art" class="field w-full" aria-describedby="art-hint" [formField]="model.art">
                <option value="">{{ 'common.choose' | t }}</option>
                @for (o of arts; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
              </select>
              <p id="art-hint" class="field-hint">{{ 'homeAdmin.artHint' | t }}</p>
            </div>
          }
          @if (fields().title) {
            <div>
              <label for="title" class="field-label">{{ 'homeAdmin.titleMax' | t: { max: fields().titleMax } }}</label>
              <input id="title" class="field w-full" [formField]="model.title" />
            </div>
          }
          @if (fields().subtitle) {
            <div class="sm:col-span-2">
              <label for="subtitle" class="field-label">{{ 'homeAdmin.subtitleMax' | t: { max: fields().subtitleMax } }}</label>
              <input id="subtitle" class="field w-full" [formField]="model.subtitle" />
            </div>
          }
          @if (fields().ctaLabel) {
            <div>
              <label for="cta" class="field-label">{{ fields().ctaLabel === 'optional' ? ('homeAdmin.ctaLabelOptional' | t) : ('homeAdmin.ctaLabel' | t) }}</label>
              <input id="cta" class="field w-full" [formField]="model.cta_label" />
            </div>
          }
          @if (fields().ctaHref) {
            <div>
              <label for="href" class="field-label">{{ fields().ctaHref === 'optional' ? ('homeAdmin.hrefOptional' | t) : ('homeAdmin.href' | t) }}</label>
              <input id="href" class="field w-full" placeholder="/armazones" [formField]="model.cta_href" />
            </div>
          }
          @if (fields().image) {
            <div>
              <label for="img" class="field-label">{{ 'homeAdmin.image' | t }}</label>
              <input id="img" type="file" [accept]="accept" class="block" (change)="upload($event)" [disabled]="uploading()" />
              @if (preview()) { <img [src]="preview()" [attr.alt]="'homeAdmin.previewAlt' | t" class="mt-2 h-24 rounded-lg object-cover" /> }
            </div>
            <div>
              <label for="alt" class="field-label">{{ 'homeAdmin.imageAlt' | t }}</label>
              <input id="alt" class="field w-full" [formField]="model.image_alt" />
            </div>
          }
          <div>
            <label for="starts" class="field-label">{{ 'homeAdmin.starts' | t }}</label>
            <input id="starts" type="datetime-local" class="field w-full" [formField]="model.starts_at" />
          </div>
          <div>
            <label for="ends" class="field-label">{{ 'homeAdmin.ends' | t }}</label>
            <input id="ends" type="datetime-local" class="field w-full" [formField]="model.ends_at" />
          </div>
          <label class="check sm:col-span-2"><input type="checkbox" [formField]="model.active" /> {{ 'common.active' | t }}</label>
          @if (error()) { <p role="alert" class="alert-error sm:col-span-2">{{ error() }}</p> }
          <div class="form-actions sm:col-span-2">
            <button type="submit" class="btn btn-primary" [disabled]="busy() || uploading()" [attr.aria-busy]="busy()">{{ busy() ? ('forms.saving' | t) : ('common.save' | t) }}</button>
            <a routerLink="/home" class="btn btn-secondary">{{ 'common.cancel' | t }}</a>
          </div>
        </form>
      </div>
    }
  `,
})
export default class BannerEditor implements OnInit {
  /** Id de la ruta /home/banners/:bannerId/editar; sin él, es un alta. */
  readonly bannerId = input<string>();
  /** Query params del alta: ubicación, megamenú (`menu_card`) o celda (`mosaic`) desde los que se abrió. */
  readonly placement = input<string>();
  readonly menu = input<string>();
  readonly slot = input<string>();

  private readonly api = inject(DefaultService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly catalogs = inject(CatalogStore);

  protected readonly busy = signal(false);
  protected readonly uploading = signal(false);
  protected readonly ready = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  private readonly imageKey = signal<string | null>(null);
  protected readonly preview = signal<string | null>(null);
  /** Banner en edición tal como llegó (para la auditoría). */
  protected readonly original = signal<AdminHomeBanner | null>(null);

  protected readonly editingId = computed(() => this.bannerId() ?? null);
  protected readonly title = computed(() => t(this.editingId() ? 'homeAdmin.editBanner' : 'homeAdmin.newBanner'));
  protected readonly audit = auditSummary;

  protected readonly accept = IMAGE_TYPES.join(',');
  protected readonly reorderSlot = REORDER_SLOT;
  protected readonly placements = toOptions(PLACEMENT_LABEL);
  protected readonly categories = toOptions(CATEGORY_LABEL);
  protected readonly icons = PROMISE_ICONS.map((value) => ({ value, label: ICON_LABEL[value] }));
  protected readonly arts = HERO_ARTS.map((value) => ({ value, label: ART_LABEL[value] }));
  /** Los tipos de lente se nombran con la etiqueta del catálogo (SPEC 16). */
  protected readonly slots = computed(() => {
    this.catalogs.catalogs(); // se recalcula cuando llega el catálogo
    return MOSAIC_SLOTS.map((value) => ({
      value,
      label: value.startsWith('lens_type:') ? this.catalogs.label('lens_type', value.slice('lens_type:'.length)) : (SLOT_LABEL[value] ?? value),
    }));
  });

  protected readonly state = signal<BannerForm>(emptyBannerForm());
  protected readonly fields = computed(() => bannerFields(this.state()));
  protected readonly model = form(this.state, (f) => {
    required(f.title, { when: () => this.fields().title === 'required' });
  });

  async ngOnInit() {
    const id = this.editingId();
    // El catálogo solo aporta etiquetas de tipos de lente; si falla, se usa el código legible.
    void this.catalogs.load();
    try {
      if (id) {
        const b = await firstValueFrom(this.api.adminGetHomeBanner(id));
        this.original.set(b);
        this.state.set(bannerFormFrom(b));
        this.imageKey.set(b.image_key ?? null);
        this.preview.set(b.image_url ?? null);
      } else {
        this.state.set(newBannerForm(this.placement(), this.menu(), this.slot()));
      }
      this.model().reset();
      this.ready.set(true);
    } catch (e) {
      const gone = e instanceof HttpErrorResponse && e.status === 404;
      this.loadError.set(gone ? t('homeAdmin.notFound') : problemMessage(e, t('homeAdmin.loadOneFailed')));
    }
  }

  protected async upload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const invalid = validateImage(file);
    if (invalid) return this.error.set(invalid);
    this.uploading.set(true);
    this.error.set(null);
    try {
      // 1) URL prefirmada  2) PUT directo a R2 (sin Bearer: no empieza con /v1)
      const { upload_url, r2_key } = await firstValueFrom(
        this.api.adminCreateBannerImageUploadUrl({ content_type: file.type as ImageType, size_bytes: file.size }),
      );
      await firstValueFrom(this.http.put(upload_url, file, { headers: { 'Content-Type': file.type } }));
      this.imageKey.set(r2_key);
      this.preview.set(URL.createObjectURL(file));
    } catch (e) {
      this.error.set(problemMessage(e, t('homeAdmin.uploadFailed')));
    } finally {
      this.uploading.set(false);
    }
  }

  protected async save(event: Event) {
    event.preventDefault();
    // Doble clic: el segundo submit llega antes de que el render deshabilite el botón.
    if (this.busy()) return;
    if (!revealErrors(this.model)) return this.error.set(t('common.checkRequired'));
    const body = bannerBody(this.state(), this.imageKey());
    if (typeof body === 'string') return this.error.set(body);
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      const saved = await firstValueFrom(id ? this.api.adminUpdateHomeBanner(id, body) : this.api.adminCreateHomeBanner(body));
      // La lista anuncia el resultado (aria-live) al volver.
      await this.router.navigate(['/home'], { state: { notice: t('homeAdmin.saved', { name: bannerName(saved, this.slots()) }) } });
    } catch (e) {
      // 409: otro banner del mosaico vigente en la misma celda; la API dice cuál y qué hacer.
      this.error.set(problemMessage(e, t('homeAdmin.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}

/** Nombre visible de un banner: su título, o su celda si es una foto del mosaico (no lleva título). */
function bannerName(b: AdminHomeBanner, slots: { value: string; label: string }[]): string {
  return b.title || slots.find((s) => s.value === b.slot)?.label || PLACEMENT_LABEL[b.placement];
}
