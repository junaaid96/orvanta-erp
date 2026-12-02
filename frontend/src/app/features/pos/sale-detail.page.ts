import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { PosApi } from '../../core/api/pos.api';
import { POS_PAYMENT_METHODS, PosPaymentMethod, PosSessionSummary } from '../../core/api/models';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';
import { HumanizePipe, TakaPipe } from '../../shared/util/pipes';
import { PosReceiptView } from './pos-receipt';

@Component({
  selector: 'app-pos-sale-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, PosReceiptView, Badge, Icon, Modal, RouterLink, TakaPipe, HumanizePipe, DatePipe, Timeline],
  template: `
    @if (receipt.value(); as r) {
      <app-page-header eyebrow="Point of sale · Receipt" [title]="r.number" [subtitle]="r.outletName + ' · ' + r.registerCode + ' · ' + r.cashierName" />
      <div class="grid lg:grid-cols-[340px_1fr] gap-4 items-start">
        <div class="space-y-3">
          <app-pos-receipt [receipt]="r" />
          <div class="flex gap-2 justify-center">
            <button type="button" class="btn btn-ghost" (click)="print()" data-testid="reprint"><app-icon name="download" [size]="15" />Print</button>
            @if (canRefund() && returnable().length) {
              <button type="button" class="btn btn-primary" (click)="startRefund()" data-testid="start-refund"><app-icon name="undo" [size]="15" />Return items</button>
            }
          </div>
        </div>
        <div class="space-y-4">
          <div class="card p-5">
            <div class="flex items-center justify-between">
              <p class="font-display text-lg font-semibold">Summary</p>
              <app-badge [value]="r.status" />
            </div>
            <div class="grid sm:grid-cols-4 gap-3 mt-4">
              <div><p class="label">Total</p><p class="font-semibold">{{ r.total | taka }}</p></div>
              <div><p class="label">Refunded</p><p class="font-semibold" data-testid="refunded-total">{{ r.refundedTotal | taka }}</p></div>
              <div><p class="label">Customer</p><p class="font-semibold">{{ r.customerName ?? 'Walk-in' }}</p></div>
              <div><p class="label">Journal</p>
                @if (r.journalNumber) {
                  <p class="font-mono text-xs mt-1">{{ r.journalNumber }}</p>
                } @else {
                  <p>—</p>
                }
              </div>
            </div>
          </div>
          @if (r.refunds.length) {
            <div class="card p-5">
              <p class="font-display text-lg font-semibold mb-2">Refunds</p>
              @for (f of r.refunds; track f.id) {
                <div class="stat-row"><span><span class="font-mono text-xs">{{ f.number }}</span> · {{ f.refundedAt | date: 'dd MMM HH:mm' }} · {{ f.method | humanize }} · {{ f.reason }}</span><span class="font-medium">{{ f.total | taka }}</span></div>
              }
            </div>
          }
          <div class="card p-5">
            <p class="font-display text-lg font-semibold mb-3">Activity</p>
            <app-timeline entityType="PosSale" [entityId]="r.id" [version]="r.refundedTotal" />
          </div>
          <a routerLink="/pos/sales" class="btn btn-ghost">← All receipts</a>
        </div>
      </div>

      @if (refunding()) {
        <app-modal title="Return items" width="sm:max-w-xl" (closed)="refunding.set(false)">
          @if (session(); as s) {
            <form class="space-y-4" (submit)="submitRefund($event)" data-testid="refund-form">
              <p class="text-sm text-muted">Refund goes through your open session {{ s.number }} on {{ s.registerCode }}; returned items go back into stock.</p>
              <div class="rounded-xl border border-line divide-y divide-line">
                @for (l of returnable(); track l.id) {
                  <div class="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span class="min-w-0"><span class="font-medium">{{ l.name }}</span><br /><span class="text-xs text-muted">{{ l.left }} of {{ l.quantity }} returnable · {{ l.unit | taka }} each</span></span>
                    <input type="number" min="0" [max]="l.left" class="input h-9 w-20" [value]="qty()[l.id] || 0" (input)="setQty(l.id, +$any($event.target).value, l.left)" [attr.data-testid]="'refund-qty-' + l.lineNo" [attr.aria-label]="'Return quantity for ' + l.name" />
                  </div>
                }
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="label" for="refund-method">Refund to</label>
                  <select id="refund-method" class="input" [value]="method()" (change)="method.set($any($event.target).value)" data-testid="refund-method">
                    @for (m of methods; track m) {
                      <option [value]="m">{{ m | humanize }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label class="label" for="refund-reason">Reason</label>
                  <input id="refund-reason" class="input" [value]="reason()" (input)="reason.set($any($event.target).value)" placeholder="Damaged, wrong size…" data-testid="refund-reason" />
                </div>
              </div>
              <div class="flex justify-between items-center">
                <p class="text-sm">Estimated refund <span class="font-semibold" data-testid="refund-estimate">{{ estimate() | taka }}</span></p>
                <div class="flex gap-2">
                  <button type="button" class="btn btn-ghost" (click)="refunding.set(false)">Cancel</button>
                  <button type="submit" class="btn btn-primary" [disabled]="!canSubmit()" data-testid="refund-submit">Refund</button>
                </div>
              </div>
            </form>
          } @else {
            <p class="text-sm">Open a register first: refunds are paid out of your till session.</p>
            <a routerLink="/pos" class="btn btn-primary mt-4">Go to the terminal</a>
          }
        </app-modal>
      }
    } @else if (receipt.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class PosSaleDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(PosApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly receipt = this.api.receipt(() => Number(this.id()));
  protected readonly methods = POS_PAYMENT_METHODS;
  protected readonly canRefund = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'SALES', 'CASHIER']));
  protected readonly refunding = signal(false);
  protected readonly session = signal<PosSessionSummary | null>(null);
  protected readonly qty = signal<Record<number, number>>({});
  protected readonly method = signal<PosPaymentMethod>('CASH');
  protected readonly reason = signal('');

  protected readonly returnable = computed(() =>
    (this.receipt.value()?.lines ?? [])
      .map((l) => ({ ...l, left: l.quantity - l.returnedQty, unit: l.total / l.quantity }))
      .filter((l) => l.left > 0),
  );
  protected readonly estimate = computed(() => {
    const q = this.qty();
    return Math.round(this.returnable().reduce((a, l) => a + (q[l.id] ?? 0) * l.unit, 0) * 100) / 100;
  });
  protected readonly canSubmit = computed(() => this.estimate() > 0 && this.reason().trim().length > 0);

  protected print(): void {
    window.print();
  }

  protected startRefund(): void {
    const me = (this.auth.user()?.username ?? '').toLowerCase();
    this.qty.set({});
    this.reason.set('');
    this.findMySession(me);
    this.refunding.set(true);
  }

  private findMySession(me: string): void {
    this.api.openSessions().subscribe((list) => this.session.set(list.find((s) => s.cashier.toLowerCase() === me) ?? null));
  }

  protected setQty(id: number, value: number, max: number): void {
    this.qty.update((q) => ({ ...q, [id]: Math.max(0, Math.min(max, Math.trunc(value) || 0)) }));
  }

  protected submitRefund(event: Event): void {
    event.preventDefault();
    const s = this.session();
    const r = this.receipt.value();
    if (!s || !r || !this.canSubmit()) return;
    const lines = Object.entries(this.qty())
      .filter(([, q]) => q > 0)
      .map(([id, q]) => ({ saleLineId: Number(id), quantity: q }));
    this.api.refund(r.id, { sessionId: s.id, lines, method: this.method(), reason: this.reason().trim() }).subscribe((after) => {
      this.refunding.set(false);
      this.receipt.set(after);
      this.toast.success(`Refunded ${after.refundedTotal.toFixed(2)} on ${after.number}`);
    });
  }
}
