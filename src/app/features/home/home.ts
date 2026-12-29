import { HttpErrorResponse } from '@angular/common/http';
import { Location } from '@angular/common';
import { Component, computed, inject, Injector, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import { BannerPlacement, HeroArt, ProductCategory, PromiseIcon } from '../../api/generated/model';
import type { AdminHomeBanner, AdminProduct, Product } from '../../api/generated/model';
import { MAX_MENU_CARDS, MAX_PROMISES, MOSAIC_SLOTS, REORDER_SLOT, reorderWithin } from '../../core/banner-form';
import { shownBannerIds } from '../../core/banner-status';
import { CatalogStore } from '../../core/catalogs';
import { CATEGORY_LABEL, toOptions } from '../../core/frame-labels';
import { move } from '../../core/images';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { focusAfterRender, keepMoveFocus, ReturnFocus } from '../../shared/focus';
import { BannerTable } from './banner-table';
import { MosaicGrid, type MosaicCell } from './mosaic-grid';

const PLACEMENT_LABEL: Record<BannerPlacement, string> = t('labels.placement', { returnObjects: true });
const ICON_LABEL: Record<PromiseIcon, string> = t('labels.promiseIcon', { returnObjects: true });
const ART_LABEL: Record<HeroArt, string> = t('labels.heroArt', { returnObjects: true });
const SLOT_LABEL: Record<string, string> = t('homeAdmin.slots', { returnObjects: true });

const MAX_FEATURED = 8;

/** Ubicaciones de SPEC 02 que se listan en una tabla simple; megamenú, mosaico y promesas tienen su propia sección. */
const SIMPLE: BannerPlacement[] = [BannerPlacement.promo_bar, BannerPlacement.hero, BannerPlacement.secondary];

type FeaturedItem = Pick<Product, 'id' | 'name' | 'brand'> & { active?: boolean; from_price_cents?: number | null };

@Component({
  selector: 'app-home-content',
  imports: [RouterLink, TPipe, BannerTable, MosaicGrid],
  template: `
    <div class="page-head">
      <h1 class="page-title">{{ 'nav.home' | t }}</h1>
      <a routerLink="/home/banners/nuevo" class="btn btn-primary">{{ 'homeAdmin.newBanner' | t }}</a>
    </div>

    <!-- Resultado de guardar, activar, desactivar o eliminar: se anuncia sin mover el foco. -->
    <p role="status" [class]="notice() ? 'alert-ok mb-4' : 'sr-only'">{{ notice() }}</p>
    @if (actionError()) { <p role="alert" class="alert-error mb-4">{{ actionError() }}</p> }
    @if (loadError()) { <p role="alert" class="alert-error mb-4">{{ loadError() }}</p> }

    @for (group of groups(); track group.value) {
      <section class="mb-8" [attr.aria-labelledby]="'g-' + group.value">
        <h2 [id]="'g-' + group.value" class="mb-3 text-lg">{{ group.label }}</h2>
        <app-banner-table [items]="group.items" [shown]="shown()" [pending]="pending()" [detail]="heroDetail"
          (toggle)="toggleActive($event)" (remove)="remove($event)" (shift)="shift(group.value, $event.index, $event.dir)" />
      </section>
    }

    <section class="mb-8" aria-labelledby="g-menu_card">
      <div class="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 id="g-menu_card" class="text-lg">{{ 'homeAdmin.sections.menu' | t }}</h2>
      </div>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">{{ 'homeAdmin.menuHint' | t: { max: maxMenuCards } }}</p>
      <div class="space-y-4">
        @for (m of menus(); track m.value) {
          <div>
            <app-banner-table [items]="m.items" [shown]="shown()" [pending]="pending()" [caption]="m.label"
              (toggle)="toggleActive($event)" (remove)="remove($event)" (shift)="shiftMenu(m.value, $event.index, $event.dir)" />
            <a routerLink="/home/banners/nuevo" [queryParams]="{ placement: placement.menu_card, menu: m.value }" class="btn btn-secondary btn-sm mt-2">{{ 'homeAdmin.addCard' | t: { menu: m.label } }}</a>
          </div>
        }
      </div>
    </section>

    <section class="mb-8" aria-labelledby="g-mosaic">
      <h2 id="g-mosaic" class="mb-1 text-lg">{{ 'homeAdmin.sections.mosaic' | t }}</h2>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">{{ 'homeAdmin.mosaicHint' | t }}</p>
      <div class="mb-4"><app-mosaic-grid [cells]="mosaicCells()" (pick)="pickCell($event)" /></div>
      <app-banner-table [items]="mosaicItems()" [shown]="shown()" [pending]="pending()" [reorderable]="false" [name]="mosaicName"
        [caption]="'homeAdmin.mosaicAll' | t" (toggle)="toggleActive($event)" (remove)="remove($event)" />
    </section>

    <section class="mb-8" aria-labelledby="g-promise">
      <div class="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 id="g-promise" class="text-lg">{{ 'homeAdmin.sections.promise' | t }}</h2>
        <a routerLink="/home/banners/nuevo" [queryParams]="{ placement: placement.promise }" class="btn btn-secondary btn-sm">{{ 'homeAdmin.addPromise' | t }}</a>
      </div>
      <p class="mb-3 max-w-3xl text-sm text-muted-foreground">{{ 'homeAdmin.promiseHint' | t: { max: maxPromises } }}</p>
      <app-banner-table [items]="promises()" [shown]="shown()" [pending]="pending()" [detail]="iconDetail"
        (toggle)="toggleActive($event)" (remove)="remove($event)" (shift)="shift(placement.promise, $event.index, $event.dir)" />
    </section>

    <section class="max-w-3xl" aria-labelledby="ftitle">
      <h2 id="ftitle" class="mb-1 text-lg">{{ 'homeAdmin.featured' | t }}</h2>
      <p class="mb-4 text-sm text-muted-foreground">{{ 'homeAdmin.featuredHint' | t: { max: maxFeatured } }}</p>
      <div class="mb-4 max-w-xs">
        <label for="fcat" class="field-label">{{ 'productos.category' | t }}</label>
        <select id="fcat" class="field w-full" [disabled]="busy()" (change)="pickCategory($event)">
          @for (o of featuredCategories; track o.value) { <option [value]="o.value" [selected]="o.value === category()">{{ o.label }}</option> }
        </select>
      </div>
      @if (featuredLoadError()) {
        <div class="mb-4 flex flex-wrap items-center gap-3">
          <p role="alert" class="alert-error">{{ featuredLoadError() }}</p>
          <button type="button" class="btn btn-secondary" (click)="retryFeatured()">{{ 'homeAdmin.retryFeatured' | t }}</button>
        </div>
      } @else if (!featuredReady()) {
        <p role="status" class="mb-4 text-sm text-muted-foreground">{{ 'homeAdmin.loadingFeatured' | t }}</p>
      } @else {
        <ol class="panel mb-4 divide-y divide-border text-sm">
          @for (p of featured(); track p.id; let i = $index) {
            <li class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <span class="flex flex-wrap items-center gap-2"><span class="grid size-6 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums">{{ i + 1 }}</span> <span class="font-medium">{{ p.name }}</span> <span class="text-muted-foreground">{{ p.brand.name }}</span>
                @if (hidden(p)) { <span class="pill bg-destructive/10 text-destructive">{{ 'homeAdmin.notShown' | t }}</span> }
              </span>
              <span class="flex items-center gap-2">
                <button type="button" class="btn btn-secondary btn-icon" [attr.aria-label]="'micas.moveUp' | t: { name: p.name }" [disabled]="i === 0 || busy()" (click)="shiftFeatured(i, -1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                <button type="button" class="btn btn-secondary btn-icon" [attr.aria-label]="'micas.moveDown' | t: { name: p.name }" [disabled]="i === featured().length - 1 || busy()" (click)="shiftFeatured(i, 1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                <button type="button" class="link" [disabled]="busy()" (click)="removeFeatured(p.id)">{{ 'homeAdmin.removeFeatured' | t }}</button>
              </span>
            </li>
          } @empty {
            <li class="px-4 py-6 text-center text-muted-foreground">{{ 'homeAdmin.noFeatured' | t }}</li>
          }
        </ol>
      }
      <form class="mb-3 flex items-end gap-2" novalidate (submit)="search($event)">
        <div class="grow">
          <label for="fq" class="field-label">{{ 'homeAdmin.searchProduct' | t }}</label>
          <input id="fq" class="field w-full" [value]="query()" (input)="query.set($any($event.target).value)" />
        </div>
        <button type="submit" class="btn btn-secondary">{{ 'homeAdmin.search' | t }}</button>
      </form>
      @if (featuredError()) { <p role="alert" class="alert-error mb-2">{{ featuredError() }}</p> }
      <ul class="mb-4 divide-y divide-border text-sm">
        @for (p of results(); track p.id) {
          <li class="flex items-center justify-between gap-3 py-2">
            <span><span class="text-muted-foreground">{{ p.brand.name }}</span> {{ p.name }}</span>
            <button type="button" class="link" [disabled]="busy() || !featuredReady() || isFeatured(p.id) || featured().length >= maxFeatured" (click)="addFeatured(p)">{{ 'homeAdmin.add' | t }}</button>
          </li>
        }
      </ul>
      <button type="button" class="btn btn-primary" [disabled]="busy() || !featuredReady()" (click)="saveFeatured()">{{ 'homeAdmin.saveFeatured' | t }}</button>
      @if (featuredOk()) { <p role="status" class="alert-ok mt-3">{{ featuredOk() }}</p> }
    </section>
  `,
})
export default class HomeContent implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmDialog);
  private readonly injector = inject(Injector);
  private readonly returnFocus = new ReturnFocus(this.injector);
  private readonly catalogs = inject(CatalogStore);

  protected readonly banners = signal<AdminHomeBanner[]>([]);
  protected readonly busy = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** Mensaje tras guardar (llega de /home/banners/nuevo o /editar en el estado de la navegación) o tras una acción. */
  protected readonly notice = signal<string | null>(
    (inject(Location).getState() as { notice?: string } | null)?.notice ?? null,
  );
  /** Banner con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  protected readonly pending = signal<string | null>(null);

  protected readonly maxFeatured = MAX_FEATURED;
  protected readonly maxMenuCards = MAX_MENU_CARDS;
  protected readonly maxPromises = MAX_PROMISES;
  protected readonly placement = BannerPlacement;
  protected readonly categories = toOptions(CATEGORY_LABEL);

  /** Etiqueta de una celda: los tipos de lente usan la etiqueta del catálogo (SPEC 16). */
  protected readonly slotLabel = (slot: string | null | undefined): string => {
    if (!slot) return '—';
    if (slot.startsWith('lens_type:')) return this.catalogs.label('lens_type', slot.slice('lens_type:'.length));
    return SLOT_LABEL[slot] ?? slot;
  };

  protected readonly shown = computed(() => shownBannerIds(this.banners()));
  private readonly sorted = computed(() => [...this.banners()].sort((a, b) => a.position - b.position));
  private readonly of = (p: BannerPlacement) => this.sorted().filter((b) => b.placement === p);
  protected readonly groups = computed(() =>
    SIMPLE.map((value) => ({ value, label: PLACEMENT_LABEL[value], items: this.of(value) })),
  );
  protected readonly menus = computed(() =>
    this.categories.map((c) => ({ ...c, items: this.of(BannerPlacement.menu_card).filter((b) => b.menu === c.value) })),
  );
  protected readonly mosaicItems = computed(() =>
    [...this.of(BannerPlacement.mosaic)].sort((a, b) => MOSAIC_SLOTS.indexOf(a.slot as never) - MOSAIC_SLOTS.indexOf(b.slot as never)),
  );
  /** La celda muestra el banner vigente que la tienda usa en ese slot. */
  protected readonly mosaicCells = computed<MosaicCell[]>(() => {
    const shown = this.shown();
    this.catalogs.catalogs();
    return MOSAIC_SLOTS.map((slot) => ({
      slot,
      label: this.slotLabel(slot),
      banner: this.mosaicItems().find((b) => b.slot === slot && shown.has(b.id)) ?? null,
    }));
  });
  protected readonly promises = computed(() => this.of(BannerPlacement.promise));

  protected readonly heroDetail = (b: AdminHomeBanner) =>
    b.placement === BannerPlacement.hero && !b.image_key && b.art ? t('homeAdmin.artDetail', { art: ART_LABEL[b.art] }) : null;
  protected readonly iconDetail = (b: AdminHomeBanner) => (b.icon ? ICON_LABEL[b.icon] : null);
  protected readonly mosaicName = (b: AdminHomeBanner) =>
    b.slot === REORDER_SLOT ? `${this.slotLabel(b.slot)} · ${b.title}` : this.slotLabel(b.slot);

  /** El home solo tiene destacados de armazones y lentes de contacto: la API rechaza las soluciones. */
  protected readonly featuredCategories = this.categories.filter((c) => c.value !== ProductCategory.solution);
  protected readonly category = signal<ProductCategory>(ProductCategory.frame);
  protected readonly featured = signal<FeaturedItem[]>([]);
  /** La lista de la categoría elegida ya cargó. Sin esto, guardar mientras carga (o si falló) borraría los destacados. */
  protected readonly featuredReady = signal(false);
  /** Número de la última carga de destacados: una respuesta de una carga anterior (otra categoría) se descarta. */
  private featuredRequest = 0;
  protected readonly results = signal<Product[]>([]);
  protected readonly query = signal('');
  /** Número de la última búsqueda: la respuesta de una anterior no reemplaza los resultados. */
  private searchRequest = 0;
  protected readonly featuredLoadError = signal<string | null>(null);
  /** Error al buscar o al guardar; el de carga va aparte porque explica por qué no se puede guardar. */
  protected readonly featuredError = signal<string | null>(null);
  protected readonly featuredOk = signal<string | null>(null);
  protected hidden = (p: FeaturedItem) => p.active === false || p.from_price_cents == null;
  protected isFeatured = (id: string) => this.featured().some((p) => p.id === id);

  async ngOnInit() {
    // El catálogo solo aporta etiquetas de tipos de lente; si falla, se usa el código legible.
    await Promise.all([this.loadBanners(), this.loadFeatured(), this.catalogs.load()]);
  }

  private async loadBanners() {
    try {
      this.banners.set((await firstValueFrom(this.api.adminListHomeBanners())).items);
    } catch (e) {
      this.loadError.set(problemMessage(e, t('homeAdmin.loadFailed')));
    }
  }

  /** Una celda del mosaico: edita su banner vigente o crea uno para ese slot. */
  protected pickCell(cell: MosaicCell) {
    if (cell.banner) return this.router.navigate(['/home/banners', cell.banner.id, 'editar']);
    return this.router.navigate(['/home/banners/nuevo'], { queryParams: { placement: BannerPlacement.mosaic, slot: cell.slot } });
  }

  private async reorder(placement: BannerPlacement, ids: string[], dir: -1 | 1) {
    const refocus = keepMoveFocus(this.injector, dir);
    try {
      await firstValueFrom(this.api.adminReorderHomeBanners({ placement, banner_ids: ids }));
      await this.loadBanners();
    } catch (e) {
      this.loadError.set(problemMessage(e, t('common.reorderFailed')));
    }
    refocus();
  }

  protected shift(placement: BannerPlacement, index: number, dir: -1 | 1) {
    return this.reorder(placement, reorderWithin(this.of(placement), () => true, index, dir), dir);
  }

  /** Las tarjetas se ordenan dentro de su menú; la API recibe todas las tarjetas de ambos menús. */
  protected shiftMenu(menu: ProductCategory, index: number, dir: -1 | 1) {
    const all = this.of(BannerPlacement.menu_card);
    return this.reorder(BannerPlacement.menu_card, reorderWithin(all, (b) => b.menu === menu, index, dir), dir);
  }

  /** Nombre visible de un banner: su título, o su celda si es una foto del mosaico. */
  private nameOf(b: AdminHomeBanner): string {
    return b.title || (b.slot ? this.slotLabel(b.slot) : PLACEMENT_LABEL[b.placement]);
  }

  protected async toggleActive(b: AdminHomeBanner) {
    if (this.pending()) return;
    const activate = !b.active;
    const key = activate ? 'activate' : 'deactivate';
    const name = this.nameOf(b);
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t(`homeAdmin.${key}Title`),
      message: t(`homeAdmin.${key}Message`, { name }),
      confirmLabel: t(`homeAdmin.${key}`),
      danger: !activate,
    });
    if (!ok) return;
    await this.run(b, t(`homeAdmin.${key}Failed`), async () => {
      const saved = await firstValueFrom(this.api.adminSetHomeBannerActive(b.id, { active: activate }));
      this.banners.update((list) => list.map((x) => (x.id === b.id ? saved : x)));
      this.notice.set(t(`homeAdmin.${key}d`, { name }));
    });
  }

  protected async remove(b: AdminHomeBanner) {
    if (this.pending()) return;
    const name = this.nameOf(b);
    this.returnFocus.remember();
    const ok = await this.confirm.ask({
      title: t('homeAdmin.deleteTitle'),
      message: t('homeAdmin.deleteMessage', { name }),
      confirmLabel: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    await this.run(b, t('homeAdmin.deleteFailed'), async () => {
      try {
        await firstValueFrom(this.api.adminDeleteHomeBanner(b.id));
      } catch (e) {
        // Otra persona ya lo eliminó: el resultado es el mismo.
        if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e;
      }
      this.banners.update((list) => list.filter((x) => x.id !== b.id));
      this.notice.set(t('homeAdmin.deleted', { name }));
    });
  }

  /** Corre una acción sobre una fila con su botón deshabilitado y devuelve el foco (al H1 si la fila ya no está). */
  private async run(b: AdminHomeBanner, failed: string, action: () => Promise<void>) {
    this.pending.set(b.id);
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

  private async loadFeatured() {
    const request = ++this.featuredRequest;
    this.featuredReady.set(false);
    this.featured.set([]);
    this.featuredLoadError.set(null);
    this.featuredError.set(null);
    try {
      const res = await firstValueFrom(this.api.adminListHomeFeatured({ category: this.category() }));
      if (request !== this.featuredRequest) return;
      this.featured.set(res.items as AdminProduct[]);
      this.featuredReady.set(true);
    } catch (e) {
      if (request !== this.featuredRequest) return;
      this.featuredLoadError.set(problemMessage(e, t('homeAdmin.featuredLoadFailed')));
    }
  }

  /** El botón desaparece al reintentar: el foco pasa a la categoría. */
  protected retryFeatured() {
    focusAfterRender(this.injector, () => document.getElementById('fcat'));
    return this.loadFeatured();
  }

  protected pickCategory(event: Event) {
    this.category.set((event.target as HTMLSelectElement).value as ProductCategory);
    this.searchRequest++;
    this.results.set([]);
    this.featuredOk.set(null);
    return this.loadFeatured();
  }

  protected async search(event: Event) {
    event.preventDefault();
    const request = ++this.searchRequest;
    this.featuredError.set(null);
    try {
      const res = await firstValueFrom(this.api.listProducts({ category: this.category(), q: this.query().trim(), limit: 20 }));
      if (request !== this.searchRequest) return;
      this.results.set(res.items);
    } catch (e) {
      if (request !== this.searchRequest) return;
      this.featuredError.set(problemMessage(e, t('homeAdmin.searchFailed')));
    }
  }

  protected addFeatured(p: Product) {
    this.featuredOk.set(null);
    this.featured.update((list) => [...list, p]);
  }

  protected removeFeatured(id: string) {
    this.featuredOk.set(null);
    this.featured.update((list) => list.filter((p) => p.id !== id));
  }

  protected shiftFeatured(index: number, dir: -1 | 1) {
    this.featuredOk.set(null);
    const refocus = keepMoveFocus(this.injector, dir);
    this.featured.update((list) => move(list, index, dir));
    refocus();
  }

  protected async saveFeatured() {
    if (this.busy() || !this.featuredReady()) return;
    this.busy.set(true);
    this.featuredError.set(null);
    this.featuredOk.set(null);
    try {
      const res = await firstValueFrom(
        this.api.adminSetHomeFeatured({ category: this.category(), product_ids: this.featured().map((p) => p.id) }),
      );
      this.featured.set(res.items as AdminProduct[]);
      this.featuredOk.set(t('homeAdmin.featuredSaved'));
    } catch (e) {
      this.featuredError.set(problemMessage(e, t('homeAdmin.featuredSaveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
