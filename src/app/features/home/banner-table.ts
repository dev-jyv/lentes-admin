import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminHomeBanner, PromiseIcon } from '../../api/generated/model';
import { auditWho } from '../../core/audit';
import { bannerStatus, type BannerStatus } from '../../core/banner-status';
import { utcToCdmxInput } from '../../core/cdmx-time';
import { formatDateTime } from '../../core/format';
import { t, TPipe } from '../../core/i18n';
import { ActiveSwitch } from '../../shared/active-switch';
import { PromiseIconView } from '../../shared/promise-icon';

// El código del estado lo fija core/banner-status; aquí solo se traduce para mostrarlo.
const STATUS_LABEL: Record<BannerStatus, string> = {
  Vigente: t('labels.bannerStatus.current'),
  Programado: t('labels.bannerStatus.scheduled'),
  Vencido: t('labels.bannerStatus.expired'),
  Inactivo: t('labels.bannerStatus.inactive'),
};

const STATUS_DOT: Record<BannerStatus, string> = {
  Vigente: 'bg-good',
  Programado: 'bg-primary',
  Vencido: 'bg-muted-foreground',
  Inactivo: 'bg-muted-foreground',
};

const TRASH = 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-12.5M9 7V4.5h6V7';

/**
 * Tabla de banners de una ubicación: interruptor, estado calculado y vigencia, auditoría, orden y acciones. No llama a
 * la API: emite `toggle`, `remove` y `shift`, y la página confirma y guarda.
 */
@Component({
  selector: 'app-banner-table',
  imports: [RouterLink, TPipe, ActiveSwitch, PromiseIconView],
  template: `
    <div class="panel overflow-x-auto">
      <table class="data-table stack">
        @if (caption()) { <caption>{{ caption() }}</caption> }
        <thead>
          <tr>
            <th scope="col">{{ 'homeAdmin.bannerTitle' | t }}</th>
            <th scope="col">{{ 'homeAdmin.statusValidity' | t }}</th>
            <th scope="col">{{ 'audit.createdCol' | t }}</th>
            <th scope="col">{{ 'audit.updatedCol' | t }}</th>
            <th scope="col"><span class="sr-only">{{ 'common.actions' | t }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (b of items(); track b.id; let i = $index) {
            <tr>
              <td class="min-w-40 font-medium">
                <span class="inline-flex items-center gap-2">
                  @if (b.icon) { <app-promise-icon class="size-5 text-primary" [icon]="iconOf(b)" /> }
                  {{ name()(b) }}
                </span>
                @if (detail()(b); as d) { <span class="block text-xs font-normal text-muted-foreground">{{ d }}</span> }
              </td>
              <td [attr.data-label]="'homeAdmin.statusValidity' | t">
                <span>
                  <app-active-switch [checked]="b.active" [label]="'homeAdmin.activeLabel' | t: { name: name()(b) }"
                    [disabled]="pending() === b.id" (toggle)="toggle.emit(b)" />
                  @if (b.active || shown().has(b.id)) {
                    <span class="flex flex-wrap items-center gap-1.5">
                      @if (b.active) { <span class="pill"><span class="size-1.5 rounded-full" [class]="tone(b)" aria-hidden="true"></span>{{ status(b) }}</span> }
                      @if (shown().has(b.id)) { <span class="pill bg-secondary font-semibold">{{ 'homeAdmin.shown' | t }}</span> }
                    </span>
                  }
                  <span class="mt-1 block text-xs text-muted-foreground">{{ range(b) }}</span>
                </span>
              </td>
              <td [attr.data-label]="'audit.createdCol' | t">
                <span>
                  <span class="block">{{ local(b.created_by_email) }}<wbr />{{ domain(b.created_by_email) }}</span>
                  <span class="block text-xs text-muted-foreground">{{ when(b.created_at) }}</span>
                </span>
              </td>
              <td [attr.data-label]="'audit.updatedCol' | t">
                @if (b.updated_at) {
                  <span>
                    <span class="block">{{ local(b.updated_by_email) }}<wbr />{{ domain(b.updated_by_email) }}</span>
                    <span class="block text-xs text-muted-foreground">{{ when(b.updated_at) }}</span>
                  </span>
                } @else { — }
              </td>
              <td class="actions space-x-2!">
                @if (reorderable()) {
                  <button type="button" class="btn btn-secondary btn-icon align-middle" [attr.aria-label]="'micas.moveUp' | t: { name: name()(b) }" [disabled]="i === 0" (click)="shift.emit({ index: i, dir: -1 })"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                  <button type="button" class="btn btn-secondary btn-icon align-middle" [attr.aria-label]="'micas.moveDown' | t: { name: name()(b) }" [disabled]="i === items().length - 1" (click)="shift.emit({ index: i, dir: 1 })"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                }
                <a class="link" [routerLink]="['/home/banners', b.id, 'editar']" [attr.aria-label]="'homeAdmin.editLabel' | t: { name: name()(b) }">{{ 'common.edit' | t }}</a>
                <button type="button" class="btn btn-ghost btn-icon align-middle text-destructive hover:text-destructive"
                  [attr.aria-label]="'homeAdmin.deleteLabel' | t: { name: name()(b) }" [disabled]="pending() === b.id" (click)="remove.emit(b)">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="trash" /></svg>
                </button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="5" class="empty">{{ 'homeAdmin.noBanners' | t }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class BannerTable {
  readonly items = input.required<AdminHomeBanner[]>();
  readonly shown = input.required<Set<string>>();
  /** Banner con una petición en curso: su interruptor y su botón de eliminar quedan deshabilitados. */
  readonly pending = input<string | null>(null);
  readonly caption = input<string>('');
  readonly reorderable = input(true);
  /** Nombre visible de cada fila (una celda del mosaico con foto no tiene título: se muestra su celda). */
  readonly name = input<(b: AdminHomeBanner) => string>((b) => b.title);
  /** Texto secundario opcional bajo el nombre. */
  readonly detail = input<(b: AdminHomeBanner) => string | null>(() => null);

  readonly toggle = output<AdminHomeBanner>();
  readonly remove = output<AdminHomeBanner>();
  readonly shift = output<{ index: number; dir: -1 | 1 }>();

  protected readonly trash = TRASH;
  protected readonly when = formatDateTime;
  protected status = (b: AdminHomeBanner) => STATUS_LABEL[bannerStatus(b)];
  protected tone = (b: AdminHomeBanner) => STATUS_DOT[bannerStatus(b)];
  protected iconOf = (b: AdminHomeBanner) => b.icon as PromiseIcon;
  protected range = (b: AdminHomeBanner) =>
    t('homeAdmin.range', { start: utcToCdmxInput(b.starts_at).replace('T', ' ') || t('homeAdmin.noStart'), end: utcToCdmxInput(b.ends_at).replace('T', ' ') || t('homeAdmin.noEnd') });
  /** Correo partido antes de la @ (con <wbr>) para que las columnas de auditoría no ensanchen la tabla. */
  protected local(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(0, at) : auditWho(email);
  }
  protected domain(email: string | null): string {
    const at = email?.indexOf('@') ?? -1;
    return at > 0 ? email!.slice(at) : '';
  }
}
