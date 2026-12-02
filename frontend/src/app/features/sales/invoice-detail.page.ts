import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiApi } from '../../core/api/ai.api';
import { DownloadService } from '../../core/api/download.service';
import { PaymentRequest } from '../../core/api/models';
import { SalesApi } from '../../core/api/sales.api';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { AiInsight } from '../../shared/ui/ai-insight';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { PaymentDialog } from '../../shared/ui/payment-dialog';
import { Timeline } from '../../shared/ui/timeline';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-invoice-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, RouterLink, Timeline, MoneyPipe, HumanizePipe, PaymentDialog, Modal, AiInsight],
  template: `
    @if (data.hasValue()) {
      @let v = data.value();
      @let inv = v.invoice;
      <app-page-header [eyebrow]="'Invoice · ' + inv.customerName" [title]="inv.number">
        <a routerLink="/sales/invoices" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Invoices</a>
        <button type="button" class="btn btn-ghost" (click)="pdf()" data-testid="invoice-pdf"><app-icon name="file" [size]="16" />PDF</button>
        @if (canReturn() && inv.status !== 'CREDITED') {
          <button type="button" class="btn btn-ghost" (click)="openReturn()"><app-icon name="undo" [size]="16" />Credit note</button>
        }
        @if (canPay() && inv.balance > 0) {
          <button type="button" class="btn btn-primary" (click)="paying.set(true)" data-testid="record-payment"><app-icon name="wallet" [size]="16" />Record payment</button>
        }
      </app-page-header>

      <div class="grid lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 space-y-4">
          <div class="card p-5 grid sm:grid-cols-4 gap-4">
            <div><p class="label">Total</p><p class="font-display text-xl font-semibold">{{ inv.total | money }}</p></div>
            <div><p class="label">Paid</p><p class="font-display text-xl font-semibold text-pos">{{ inv.amountPaid | money }}</p></div>
            <div><p class="label">Credited</p><p class="font-display text-xl font-semibold">{{ inv.amountCredited | money }}</p></div>
            <div><p class="label">Balance</p><p class="font-display text-xl font-semibold" [class.text-neg]="inv.overdue" data-testid="invoice-balance">{{ inv.balance | money }}</p></div>
          </div>
          <div class="card">
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Disc</th><th class="num">Total</th></tr></thead>
                <tbody>
                  @for (l of v.lines; track l.id) {
                    <tr><td>{{ l.productName }} <span class="text-xs font-mono text-muted">{{ l.sku }}</span></td><td class="num">{{ l.quantity }}</td><td class="num">{{ l.unitPrice | money }}</td><td class="num">{{ l.discountPct }}%</td><td class="num">{{ l.lineTotal | money }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <dl class="ml-auto w-72 p-5 text-sm space-y-1">
              <div class="flex justify-between"><dt class="text-muted">Subtotal</dt><dd>{{ v.subtotal | money }}</dd></div>
              <div class="flex justify-between"><dt class="text-muted">Tax</dt><dd>{{ v.tax | money }}</dd></div>
              <div class="flex justify-between font-semibold border-t border-line pt-2"><dt>Total</dt><dd>{{ inv.total | money }}</dd></div>
            </dl>
          </div>
          <div class="grid md:grid-cols-2 gap-4">
            <div class="card p-5">
              <h3 class="font-display font-semibold mb-2">Payments</h3>
              @for (p of v.payments; track p.id) {
                <div class="stat-row"><span><span class="font-mono text-xs">{{ p.number }}</span> · {{ p.paymentDate }} · {{ p.method | humanize }}</span><span class="font-medium">{{ p.amount | money }}</span></div>
              } @empty {
                <p class="text-sm text-muted">No payments yet.</p>
              }
            </div>
            <div class="card p-5">
              <h3 class="font-display font-semibold mb-2">Credit notes</h3>
              @for (r of v.returns; track r.id) {
                <div class="stat-row"><span><span class="font-mono text-xs">{{ r.number }}</span> · {{ r.reason }}</span><span class="font-medium">{{ r.total | money }}</span></div>
              } @empty {
                <p class="text-sm text-muted">No returns.</p>
              }
            </div>
          </div>
        </div>
        <div class="space-y-4">
          <div class="card p-5">
            <div class="stat-row"><span class="text-muted">Status</span><app-badge [value]="inv.overdue ? 'OVERDUE' : inv.status" /></div>
            <div class="stat-row"><span class="text-muted">Issued</span><span>{{ inv.issueDate }}</span></div>
            <div class="stat-row"><span class="text-muted">Due</span><span>{{ inv.dueDate }}</span></div>
            <div class="stat-row"><span class="text-muted">Sales order</span><a class="text-accent font-mono text-xs" [routerLink]="['/sales/orders', v.salesOrderId]">{{ inv.salesOrderNumber }}</a></div>
            <div class="stat-row"><span class="text-muted">Customer email</span><span class="text-xs">{{ v.customerEmail ?? '—' }}</span></div>
          </div>
          <app-ai-insight title="AI invoice brief" hint="Payment risk, customer context and a suggested follow-up." [source]="summary" />
          <app-timeline entityType="Invoice" [entityId]="inv.id" [version]="inv.balance" />
        </div>
      </div>

      @if (paying()) {
        <app-payment-dialog [title]="'Payment for ' + inv.number" [max]="inv.balance" (closed)="paying.set(false)" (submitted)="pay($event)" />
      }
      @if (returning()) {
        <app-modal title="Issue credit note (sales return)" width="sm:max-w-xl" (closed)="returning.set(false)">
          <div class="space-y-3">
            @for (l of v.lines; track l.id; let i = $index) {
              <div class="flex items-center justify-between gap-3">
                <span class="text-sm">{{ l.productName }} <span class="text-muted text-xs">(sold {{ l.quantity }})</span></span>
                <input type="number" min="0" [max]="l.quantity" class="input !w-24 text-right" [value]="returnQty()[i] ?? 0" (input)="setReturnQty(i, $any($event.target).value)" [attr.aria-label]="'Return quantity for ' + l.productName" />
              </div>
            }
            <label class="label" for="ret-reason">Reason</label>
            <input id="ret-reason" class="input" [value]="returnReason()" (input)="returnReason.set($any($event.target).value)" placeholder="e.g. Damaged in transit" />
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" class="btn btn-ghost" (click)="returning.set(false)">Cancel</button>
              <button type="button" class="btn btn-primary" (click)="submitReturn()">Issue credit note</button>
            </div>
          </div>
        </app-modal>
      }
    } @else if (data.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class InvoiceDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(SalesApi);
  private readonly ai = inject(AiApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly download = inject(DownloadService);
  protected readonly data = this.api.invoice(() => Number(this.id()));
  protected readonly paying = signal(false);
  protected readonly returning = signal(false);
  protected readonly returnQty = signal<number[]>([]);
  protected readonly returnReason = signal('');
  protected readonly canPay = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SALES']));
  protected readonly canReturn = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'ACCOUNTANT', 'WAREHOUSE']));
  protected readonly summary = () => this.ai.invoiceSummary(Number(this.id()));

  protected pdf(): void {
    const inv = this.data.value()!.invoice;
    this.download.save(`/invoices/${inv.id}/pdf`, `${inv.number}.pdf`);
  }

  protected pay(req: PaymentRequest): void {
    this.api.pay(Number(this.id()), req).subscribe(() => {
      this.toast.success('Payment recorded');
      this.paying.set(false);
      this.data.reload();
    });
  }

  protected openReturn(): void {
    this.returnQty.set(this.data.value()!.lines.map(() => 0));
    this.returnReason.set('');
    this.returning.set(true);
  }

  protected setReturnQty(i: number, raw: string): void {
    this.returnQty.update((q) => q.map((v, idx) => (idx === i ? Math.max(0, Number(raw) || 0) : v)));
  }

  protected submitReturn(): void {
    const lines = this.data
      .value()!
      .lines.map((l, i) => ({ productId: l.productId, quantity: this.returnQty()[i] ?? 0 }))
      .filter((l) => l.quantity > 0);
    if (!lines.length || !this.returnReason().trim()) {
      this.toast.error('Enter at least one quantity and a reason.');
      return;
    }
    this.api.createReturn(Number(this.id()), { reason: this.returnReason(), lines }).subscribe(() => {
      this.toast.success('Credit note issued — stock returned and AR reduced');
      this.returning.set(false);
      this.data.reload();
    });
  }
}
