import { Component, inject, Injector, OnInit, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { AdminPrescription, RxStatus } from '../../api/generated/model';
import { formatDate, formatDateTime } from '../../core/format';
import { parsePd, PD_MAX, PD_MIN } from '../../core/pd';
import { problemMessage } from '../../core/problem';
import { t, TPipe } from '../../core/i18n';
import { focusAfterRender, pageHeading } from '../../shared/focus';

const TABS: { value: RxStatus; label: string }[] = [
  { value: 'pending', label: t('recetas.tabs.pending') },
  { value: 'approved', label: t('recetas.tabs.approved') },
  { value: 'rejected', label: t('recetas.tabs.rejected') },
];

const fmt = (n: number | null | undefined) => (n == null ? '—' : n > 0 ? `+${n.toFixed(2)}` : n.toFixed(2));

@Component({
  selector: 'app-recetas',
  imports: [TPipe],
  template: `
    <h1 class="page-head page-title">{{ 'nav.recetas' | t }}</h1>
    <div role="group" [attr.aria-label]="'common.status' | t" class="mb-4 flex gap-2 overflow-x-auto">
      @for (t of tabs; track t.value) {
        <button type="button" [attr.aria-pressed]="tab() === t.value" class="chip" (click)="select(t.value)">{{ t.label }}</button>
      }
    </div>
    @if (error()) { <p role="alert" class="alert-error mb-4">{{ error() }}</p> }
    <p role="status" class="sr-only">{{ notice() }}</p>
    <ul class="panel divide-y divide-border">
      @for (r of items(); track r.id) {
        <li class="space-y-4 p-4 text-sm sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 space-y-1">
              <p class="flex flex-wrap items-center gap-2 font-semibold">{{ r.customer_email }} <span class="pill font-medium">{{ r.kind === 'glasses' ? ('common.frames' | t) : ('common.contactLenses' | t) }}</span></p>
              <p class="text-muted-foreground">{{ meta(r) }}</p>
              <p class="text-xs text-muted-foreground">{{ 'recetas.uploaded' | t: { date: dt(r.created_at) } }}</p>
            </div>
            @if (r.file_url) { <a [href]="r.file_url" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">{{ 'pedido.viewFile' | t }}</a> }
          </div>
          @if (!hasValues(r)) {
            <p class="text-muted-foreground">{{ 'recetas.photoOnly' | t }}</p>
          } @else {
          <table class="w-full max-w-md overflow-hidden rounded-lg bg-muted/60 text-sm">
            <caption class="sr-only">{{ 'recetas.grid.caption' | t }}</caption>
            <thead class="text-xs text-muted-foreground">
              <tr>
                <th scope="col" class="px-3 py-2 text-left font-semibold">{{ 'recetas.grid.eye' | t }}</th>
                <th scope="col" class="px-3 py-2 text-right font-semibold">{{ 'variantes.abbr.sphere' | t }}</th>
                <th scope="col" class="px-3 py-2 text-right font-semibold">{{ 'variantes.abbr.cylinder' | t }}</th>
                <th scope="col" class="px-3 py-2 text-right font-semibold">{{ 'recetas.grid.axis' | t }}</th>
                <th scope="col" class="px-3 py-2 text-right font-semibold">{{ 'variantes.abbr.addition' | t }}</th>
              </tr>
            </thead>
            <tbody class="optic">
              <tr class="border-t border-border">
                <th scope="row" class="px-3 py-2 text-left font-sans font-semibold">{{ 'recetas.grid.od' | t }}</th>
                <td class="px-3 py-2 text-right">{{ f(r.od_sphere) }}</td><td class="px-3 py-2 text-right">{{ f(r.od_cylinder) }}</td>
                <td class="px-3 py-2 text-right">{{ r.od_axis ?? '—' }}</td><td class="px-3 py-2 text-right">{{ r.od_addition ?? '—' }}</td>
              </tr>
              <tr class="border-t border-border">
                <th scope="row" class="px-3 py-2 text-left font-sans font-semibold">{{ 'recetas.grid.os' | t }}</th>
                <td class="px-3 py-2 text-right">{{ f(r.os_sphere) }}</td><td class="px-3 py-2 text-right">{{ f(r.os_cylinder) }}</td>
                <td class="px-3 py-2 text-right">{{ r.os_axis ?? '—' }}</td><td class="px-3 py-2 text-right">{{ r.os_addition ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
          }
          @if (r.kind === 'glasses') {
            <!-- Estado por receta: lo capturado y el error de una fila no se mezclan con los de otra. -->
            <form class="space-y-1.5" novalidate (submit)="savePd($event, r)">
              <label [attr.for]="'pd-' + r.id" class="field-label">{{ 'recetas.pdLabel' | t }}</label>
              <div class="flex flex-wrap items-center gap-2">
                <input [id]="'pd-' + r.id" type="text" inputmode="decimal" autocomplete="off" class="field w-28"
                  [value]="pdValue(r)" (input)="setPd(r.id, val($event))"
                  [attr.aria-invalid]="pdErrors()[r.id] ? true : null" [attr.aria-describedby]="pdDescribedBy(r)" />
                <button type="submit" class="btn btn-secondary" [disabled]="busy()">{{ 'common.save' | t }}</button>
              </div>
              @if (pdErrors()[r.id]; as err) { <p [id]="'pd-error-' + r.id" role="alert" class="field-error">{{ err }}</p> }
              @if (!r.pd_mm) { <p [id]="'pd-hint-' + r.id" class="field-hint mt-0">{{ 'recetas.pdRequired' | t }}</p> }
            </form>
          }
          @if (r.status === 'rejected' && r.reject_reason) { <p class="alert-error">{{ 'recetas.reason' | t: { reason: r.reject_reason } }}</p> }
          @if (r.status === 'pending') {
            @if (rejecting() === r.id) {
              <div class="space-y-2">
                <label [attr.for]="'reason-' + r.id" class="field-label">{{ 'recetas.rejectLabel' | t }}</label>
                <textarea [id]="'reason-' + r.id" rows="2" class="field w-full" [value]="reason()" (input)="reason.set(val($event))"></textarea>
                <div class="flex gap-2">
                  <button type="button" class="btn btn-danger" [disabled]="busy() || !reason().trim()" (click)="review(r, 'rejected')">{{ 'recetas.reject' | t }}</button>
                  <button type="button" class="btn btn-secondary" (click)="cancelReject(r.id)">{{ 'common.cancel' | t }}</button>
                </div>
              </div>
            } @else {
              <div class="flex gap-2">
                <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="review(r, 'approved')">{{ 'recetas.approve' | t }}</button>
                <button type="button" [id]="'reject-' + r.id" class="btn btn-secondary" (click)="startReject(r.id)">{{ 'recetas.reject' | t }}</button>
              </div>
            }
          }
        </li>
      } @empty {
        <li class="px-5 py-10 text-center text-muted-foreground">{{ 'recetas.empty' | t }}</li>
      }
    </ul>
  `,
})
export default class Recetas implements OnInit {
  private readonly api = inject(DefaultService);
  private readonly injector = inject(Injector);
  protected readonly tabs = TABS;
  protected readonly tab = signal<RxStatus>('pending');
  protected readonly items = signal<AdminPrescription[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly rejecting = signal<string | null>(null);
  protected readonly reason = signal('');
  protected f = fmt;
  protected dt = formatDateTime;
  protected val = (e: Event) => (e.target as HTMLTextAreaElement).value;

  // Médico, cédula y fechas son opcionales (SPEC 29 de lentes-web): solo se muestra lo que trae la receta.
  protected meta(r: AdminPrescription): string {
    const parts = [
      r.doctor_name ? t('recetas.doctor', { name: r.doctor_name }) : t('recetas.noDoctor'),
      r.doctor_license ? t('recetas.license', { license: r.doctor_license }) : null,
      r.issued_at ? t('recetas.issued', { date: formatDate(r.issued_at) }) : null,
      r.expires_at ? t('recetas.validUntil', { date: formatDate(r.expires_at) }) : null,
    ];
    return parts.filter(Boolean).join(' · ');
  }

  // Una receta solo con foto no trae graduación: la tabla quedaría en blanco.
  protected hasValues(r: AdminPrescription): boolean {
    return [r.od_sphere, r.os_sphere, r.od_cylinder, r.os_cylinder, r.od_axis, r.os_axis, r.od_addition, r.os_addition].some((v) => v != null && v !== '');
  }

  ngOnInit() {
    return this.load();
  }

  protected select(status: RxStatus) {
    this.tab.set(status);
    this.rejecting.set(null);
    this.pdErrors.set({});
    this.notice.set('');
    // La lista cambia sin mover el foco: se anuncia cuántas recetas hay en la pestaña (WCAG 4.1.3).
    return this.load().then(() => {
      if (!this.error()) this.notice.set(t('recetas.results', { count: this.items().length }));
    });
  }

  private async load() {
    try {
      const res = await firstValueFrom(this.api.adminListPrescriptions({ status: this.tab() }));
      this.items.set(res.items);
      this.error.set(null);
    } catch (e) {
      this.error.set(problemMessage(e, t('recetas.loadFailed')));
    }
  }

  /** Distancia pupilar capturada y su error, por id de receta (antes un solo valor compartido entre filas). */
  protected readonly pdDrafts = signal<Record<string, string>>({});
  protected readonly pdErrors = signal<Record<string, string>>({});
  /** Aviso para lectores de pantalla tras guardar una distancia pupilar. */
  protected readonly notice = signal('');

  protected pdValue(r: AdminPrescription): string {
    return this.pdDrafts()[r.id] ?? (r.pd_mm != null ? String(r.pd_mm) : '');
  }

  protected setPd(id: string, value: string) {
    this.pdDrafts.update((d) => ({ ...d, [id]: value }));
    if (this.pdErrors()[id]) this.setPdError(id, null);
  }

  protected pdDescribedBy(r: AdminPrescription): string | null {
    const ids = [this.pdErrors()[r.id] ? 'pd-error-' + r.id : '', r.pd_mm ? '' : 'pd-hint-' + r.id].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  private setPdError(id: string, message: string | null) {
    this.pdErrors.update(({ [id]: _, ...rest }) => (message ? { ...rest, [id]: message } : rest));
  }

  // El error queda junto a su campo (aria-invalid + aria-describedby) y se anuncia (role="alert"); antes salía
  // arriba de la lista, lejos de la receta, y sin decir a cuál correspondía (WCAG 3.3.1, 1.3.1).
  protected async savePd(event: Event, r: AdminPrescription) {
    event.preventDefault();
    if (this.busy()) return;
    this.notice.set('');
    const parsed = parsePd(this.pdValue(r));
    if (!parsed.ok) {
      return this.setPdError(r.id, t(parsed.error === 'missing' ? 'recetas.pdMissing' : 'recetas.pdRange', { min: PD_MIN, max: PD_MAX }));
    }
    this.busy.set(true);
    this.setPdError(r.id, null);
    try {
      await firstValueFrom(this.api.adminReviewPrescription(r.id, { pd_mm: parsed.value }));
      this.pdDrafts.update(({ [r.id]: _, ...rest }) => rest);
      await this.load();
      this.notice.set(t('recetas.pdSaved', { email: r.customer_email }));
    } catch (e) {
      this.setPdError(r.id, problemMessage(e, t('recetas.pdFailed')));
    } finally {
      this.busy.set(false);
    }
  }

  // El motivo reemplaza los botones de la fila: el foco va al campo y, al cancelar, vuelve a "Rechazar" (WCAG 2.4.3).
  protected startReject(id: string) {
    this.reason.set('');
    this.rejecting.set(id);
    focusAfterRender(this.injector, () => document.getElementById('reason-' + id));
  }

  protected cancelReject(id: string) {
    this.rejecting.set(null);
    focusAfterRender(this.injector, () => document.getElementById('reject-' + id) ?? pageHeading());
  }

  protected async review(r: AdminPrescription, status: 'approved' | 'rejected') {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.adminReviewPrescription(r.id, status === 'rejected' ? { status, reject_reason: this.reason().trim() } : { status }),
      );
      this.rejecting.set(null);
      await this.load();
      // La receta revisada sale de la lista: el foco va al título de la vista.
      focusAfterRender(this.injector, pageHeading);
    } catch (e) {
      this.error.set(problemMessage(e, t('recetas.reviewFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
