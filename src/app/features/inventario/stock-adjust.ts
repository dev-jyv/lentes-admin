import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, Injector, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DefaultService } from '../../api/generated/default/default.service';
import type { ManualStockReason, StockAdjustment, StockReason } from '../../api/generated/model';
import { formatDateTime } from '../../core/format';
import { problemMessage } from '../../core/problem';
import { MANUAL_REASONS, REASON_LABEL, validateAdjustment } from '../../core/stock';
import { t, TPipe } from '../../core/i18n';
import { focusAfterRender } from '../../shared/focus';

@Component({
  selector: 'app-stock-adjust',
  imports: [TPipe],
  template: `
    <section class="panel-raised space-y-4 p-5" [attr.aria-labelledby]="'adjust-title-' + variantId()">
      <h2 [id]="'adjust-title-' + variantId()" class="text-lg">{{ 'stock.adjustTitle' | t: { sku: sku() } }} <span class="font-normal text-muted-foreground">{{ 'stock.current' | t: { stock: stock() } }}</span></h2>
      <form class="grid gap-3 sm:grid-cols-3" (submit)="save($event)">
        <div>
          <label [attr.for]="'delta-' + variantId()" class="field-label">{{ 'stock.quantity' | t }}</label>
          <input [id]="'delta-' + variantId()" type="number" step="1" class="field w-full" [value]="delta() ?? ''" (input)="setDelta($event)"
            [attr.aria-invalid]="invalidField() === 'delta' || null" [attr.aria-describedby]="invalidField() === 'delta' ? errorId() : null" />
        </div>
        <div>
          <label [attr.for]="'reason-' + variantId()" class="field-label">{{ 'stock.reason' | t }}</label>
          <select [id]="'reason-' + variantId()" class="field w-full" (change)="reason.set(asReason($event))">
            @for (r of reasons; track r.value) { <option [value]="r.value" [selected]="r.value === reason()">{{ r.label }}</option> }
          </select>
        </div>
        <div>
          <label [attr.for]="'note-' + variantId()" class="field-label">{{ 'stock.note' | t }} @if (reason() === 'other') { {{ 'stock.required' | t }} }</label>
          <input [id]="'note-' + variantId()" class="field w-full" [value]="note()" (input)="note.set(val($event))"
            [attr.aria-invalid]="invalidField() === 'note' || null" [attr.aria-describedby]="invalidField() === 'note' ? errorId() : null" />
        </div>
        @if (error()) { <p [id]="errorId()" role="alert" class="alert-error sm:col-span-3">{{ error() }}</p> }
        @if (ok()) { <p role="status" class="alert-ok sm:col-span-3">{{ ok() }}</p> }
        <div class="flex flex-wrap gap-2 sm:col-span-3">
          <button type="submit" class="btn btn-primary" [disabled]="busy()" [attr.aria-busy]="busy()">{{ 'stock.register' | t }}</button>
          <button type="button" class="btn btn-secondary" (click)="toggleHistory()">{{ showHistory() ? ('stock.hideHistory' | t) : ('stock.showHistory' | t) }}</button>
          <button type="button" class="btn btn-secondary" (click)="closed.emit()">{{ 'common.close' | t }}</button>
        </div>
      </form>
      @if (showHistory()) {
        <div class="-mx-5 overflow-x-auto border-t border-border">
        <table class="data-table">
          <thead><tr><th scope="col">{{ 'common.date' | t }}</th><th scope="col">{{ 'stock.change' | t }}</th><th scope="col">{{ 'stock.after' | t }}</th><th scope="col">{{ 'stock.reason' | t }}</th><th scope="col">{{ 'stock.who' | t }}</th></tr></thead>
          <tbody>
            @for (a of history(); track a.id) {
              <tr>
                <td>{{ dt(a.created_at) }}</td>
                <td class="tabular-nums" [class.text-destructive]="a.delta < 0">{{ a.delta > 0 ? '+' : '' }}{{ a.delta }}</td>
                <td>{{ a.stock_after }}</td>
                <td>{{ label(a.reason) }}@if (a.note) { <span class="text-muted-foreground"> · {{ a.note }}</span> }</td>
                <td>{{ a.actor_email }}</td>
              </tr>
            } @empty { <tr><td colspan="5" class="empty">{{ 'stock.noHistory' | t }}</td></tr> }
          </tbody>
        </table>
        </div>
      }
    </section>
  `,
})
export class StockAdjust {
  readonly variantId = input.required<string>();
  readonly sku = input.required<string>();
  readonly stock = input.required<number>();
  /** Nueva existencia tras un ajuste exitoso. */
  readonly adjusted = output<number>();
  readonly closed = output<void>();
  /** La variante ya no existe (se eliminó mientras el panel estaba abierto): la página recarga su lista. */
  readonly gone = output<void>();

  private readonly api = inject(DefaultService);

  constructor() {
    // Se abre arriba de la tabla, lejos del botón "Ajustar": el foco va a su título (WCAG 2.4.3).
    focusAfterRender(inject(Injector), () => document.getElementById('adjust-title-' + this.variantId()));
  }
  protected readonly delta = signal<number | null>(null);
  protected readonly reason = signal<ManualStockReason>('receipt');
  protected readonly note = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly ok = signal<string | null>(null);
  protected readonly showHistory = signal(false);
  /** Campo al que corresponde el error de validación: se marca con aria-invalid y apunta al mensaje (WCAG 3.3.1). */
  protected readonly invalidField = signal<'delta' | 'note' | null>(null);
  protected readonly errorId = () => 'adjust-error-' + this.variantId();
  protected readonly history = signal<StockAdjustment[]>([]);

  protected readonly reasons = MANUAL_REASONS.map((value) => ({ value, label: REASON_LABEL[value] }));
  protected label = (r: StockReason) => REASON_LABEL[r];
  protected dt = formatDateTime;
  protected val = (e: Event) => (e.target as HTMLInputElement).value;
  protected asReason = (e: Event) => (e.target as HTMLSelectElement).value as ManualStockReason;

  protected setDelta(e: Event) {
    const v = this.val(e);
    this.delta.set(v === '' ? null : Number(v));
  }

  protected async toggleHistory() {
    this.showHistory.update((v) => !v);
    if (this.showHistory()) await this.loadHistory();
  }

  private async loadHistory() {
    try {
      this.history.set((await firstValueFrom(this.api.adminListStockAdjustments(this.variantId()))).items);
    } catch (e) {
      this.error.set(problemMessage(e, t('stock.historyFailed')));
    }
  }

  protected async save(event: Event) {
    event.preventDefault();
    if (this.busy()) return;
    this.ok.set(null);
    const invalid = validateAdjustment(this.delta(), this.reason(), this.note(), this.stock());
    this.invalidField.set(invalid ? (invalid === t('stock.noteRequired') ? 'note' : 'delta') : null);
    if (invalid) return this.error.set(invalid);
    this.busy.set(true);
    this.error.set(null);
    try {
      const adj = await firstValueFrom(
        this.api.adminCreateStockAdjustment(this.variantId(), {
          delta: this.delta()!, reason: this.reason(), ...(this.note().trim() ? { note: this.note().trim() } : {}),
        }),
      );
      this.adjusted.emit(adj.stock_after);
      this.ok.set(t('stock.done', { stock: adj.stock_after }));
      this.delta.set(null);
      this.note.set('');
      if (this.showHistory()) await this.loadHistory();
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) {
        this.error.set(t('stock.gone'));
        this.gone.emit();
      } else {
        this.error.set(problemMessage(e, t('stock.saveFailed')));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
