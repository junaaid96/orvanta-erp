import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiApi } from '../../core/api/ai.api';
import { PaymentRequest, PurchaseOrderView } from '../../core/api/models';
import { PoAction, PurchasingApi } from '../../core/api/purchasing.api';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmService } from '../../core/state/confirm.service';
import { ToastService } from '../../core/state/toast.service';
import { AiInsight } from '../../shared/ui/ai-insight';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { PaymentDialog } from '../../shared/ui/payment-dialog';
import { Timeline } from '../../shared/ui/timeline';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

interface Btn {
  action: PoAction | 'receive' | 'pay';
  label: string;
  primary: boolean;
}

@Component({
  selector: 'app-po-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, RouterLink, Timeline, MoneyPipe, HumanizePipe, PaymentDialog, Modal, AiInsight],
  template: `
    @if (data.hasValue()) {
      @let v = data.value();
      @let o = v.order;
      <app-page-header [eyebrow]="'Purchase order · ' + o.supplierName" [title]="o.number">
        <a routerLink="/purchasing/orders" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Purchase orders</a>
        @if (o.status === 'DRAFT' && canCreate()) {
          <a [routerLink]="['/purchasing/orders', o.id, 'edit']" class="btn btn-ghost"><app-icon name="edit" [size]="16" />Edit</a>
        }
        @for (b of buttons(); track b.action) {
          <button type="button" [class]="b.primary ? 'btn btn-primary' : 'btn btn-ghost'" [disabled]="busy()" (click)="run(b.action)" [attr.data-testid]="'po-' + b.action">{{ b.label }}</button>
        }
      </app-page-header>

      @if (o.status === 'PENDING_APPROVAL') {
        <div class="card p-4 mb-4 flex items-center gap-3 border-amber-500/40 bg-amber-500/5">
          <app-icon name="shield" class="text-amber-600" />
          <p class="text-sm">This order exceeds the approval threshold. A manager other than <span class="font-medium">{{ o.createdBy }}</span> must approve it before goods can be received.</p>
        </div>
      }

      <div class="grid lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 space-y-4">
          <div class="card p-5 grid sm:grid-cols-4 gap-4">
            <div><p class="label">Total</p><p class="font-display text-xl font-semibold">{{ o.total | money }}</p></div>
            <div><p class="label">Received value</p><p class="font-display text-xl font-semibold">{{ o.receivedValue | money }}</p></div>
            <div><p class="label">Paid</p><p class="font-display text-xl font-semibold text-pos">{{ o.amountPaid | money }}</p></div>
            <div><p class="label">Payable now</p><p class="font-display text-xl font-semibold">{{ o.payable | money }}</p></div>
          </div>
          <div class="card">
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>Product</th><th class="num">Ordered</th><th class="num">Received</th><th class="num">Unit cost</th><th class="num">Total</th></tr></thead>
                <tbody>
                  @for (l of v.lines; track l.id) {
                    <tr>
                      <td>{{ l.productName }} <span class="text-xs font-mono text-muted">{{ l.sku }}</span></td>
                      <td class="num">{{ l.quantity }}</td>
                      <td class="num"><span [class.text-pos]="l.receivedQty === l.quantity">{{ l.receivedQty }}</span></td>
                      <td class="num">{{ l.unitCost | money }}</td>
                      <td class="num font-medium">{{ l.lineTotal | money }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
          <div class="grid md:grid-cols-2 gap-4">
            <div class="card p-5">
              <h3 class="font-display font-semibold mb-2">Goods receipts</h3>
              @for (r of v.receipts; track r.id) {
                <div class="stat-row"><span><span class="font-mono text-xs">{{ r.number }}</span> · {{ r.receiptDate }} · {{ r.createdBy }}</span><span class="font-medium">{{ r.total | money }}</span></div>
              } @empty {
                <p class="text-sm text-muted">Nothing received yet.</p>
              }
            </div>
            <div class="card p-5">
              <h3 class="font-display font-semibold mb-2">Supplier payments</h3>
              @for (p of v.payments; track p.id) {
                <div class="stat-row"><span><span class="font-mono text-xs">{{ p.number }}</span> · {{ p.paymentDate }} · {{ p.method | humanize }}</span><span class="font-medium">{{ p.amount | money }}</span></div>
              } @empty {
                <p class="text-sm text-muted">No payments yet.</p>
              }
            </div>
          </div>
        </div>
        <div class="space-y-4">
          <div class="card p-5">
            <div class="stat-row"><span class="text-muted">Status</span><app-badge [value]="o.status" /></div>
            <div class="stat-row"><span class="text-muted">Order date</span><span>{{ o.orderDate }}</span></div>
            <div class="stat-row"><span class="text-muted">Expected</span><span>{{ o.expectedDate ?? '—' }}</span></div>
            <div class="stat-row"><span class="text-muted">Warehouse</span><span class="font-mono text-xs">{{ o.warehouseCode }}</span></div>
            <div class="stat-row"><span class="text-muted">Created by</span><span>{{ o.createdBy }}</span></div>
            <div class="stat-row"><span class="text-muted">Approved by</span><span>{{ v.approvedBy ?? '—' }}</span></div>
          </div>
          <app-ai-insight title="AI purchase brief" hint="Why this order, supplier context and what to check on arrival." [source]="summary" />
          <app-timeline entityType="PurchaseOrder" [entityId]="o.id" [version]="o.status + o.amountPaid" />
        </div>
      </div>

      @if (paying()) {
        <app-payment-dialog [title]="'Pay ' + o.supplierName" [max]="o.payable" (closed)="paying.set(false)" (submitted)="pay($event)" />
      }
      @if (receiving()) {
        <app-modal title="Receive goods" width="sm:max-w-xl" (closed)="receiving.set(false)">
          <div class="space-y-3" data-testid="receive-form">
            @for (l of v.lines; track l.id; let i = $index) {
              <div class="flex items-center justify-between gap-3">
                <span class="text-sm">{{ l.productName }} <span class="text-muted text-xs">({{ l.receivedQty }}/{{ l.quantity }} received)</span></span>
                <input type="number" min="0" [max]="l.quantity - l.receivedQty" class="input !w-24 text-right" [value]="receiveQty()[i]" (input)="setQty(i, $any($event.target).value)" [attr.aria-label]="'Receive quantity for ' + l.productName" />
              </div>
            }
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" class="btn btn-ghost" (click)="receiving.set(false)">Cancel</button>
              <button type="button" class="btn btn-primary" (click)="receive(v)" data-testid="receive-submit">Post receipt</button>
            </div>
          </div>
        </app-modal>
      }
    } @else if (data.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class PoDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(PurchasingApi);
  private readonly ai = inject(AiApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  protected readonly data = this.api.order(() => Number(this.id()));
  protected readonly busy = signal(false);
  protected readonly paying = signal(false);
  protected readonly receiving = signal(false);
  protected readonly receiveQty = signal<number[]>([]);
  protected readonly summary = () => this.ai.purchaseOrderSummary(Number(this.id()));
  protected readonly canCreate = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE']));

  protected readonly buttons = computed<Btn[]>(() => {
    if (!this.data.hasValue()) return [];
    const o = this.data.value().order;
    const can = (...roles: ('ADMIN' | 'MANAGER' | 'ACCOUNTANT' | 'WAREHOUSE')[]) => this.auth.hasAnyRole(roles);
    const out: Btn[] = [];
    if (['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(o.status) && can('ADMIN', 'MANAGER') && Number(o.receivedValue) === 0) out.push({ action: 'cancel', label: 'Cancel', primary: false });
    if (o.status === 'DRAFT' && can('ADMIN', 'MANAGER', 'WAREHOUSE')) out.push({ action: 'submit', label: 'Submit', primary: true });
    if (o.status === 'PENDING_APPROVAL' && can('ADMIN', 'MANAGER')) {
      out.push({ action: 'reject', label: 'Reject', primary: false });
      out.push({ action: 'approve', label: 'Approve', primary: true });
    }
    if (['APPROVED', 'PARTIALLY_RECEIVED'].includes(o.status) && can('ADMIN', 'MANAGER', 'WAREHOUSE')) out.push({ action: 'receive', label: 'Receive goods', primary: true });
    if (o.payable > 0 && can('ADMIN', 'MANAGER', 'ACCOUNTANT')) out.push({ action: 'pay', label: 'Pay supplier', primary: false });
    return out;
  });

  protected async run(action: Btn['action']): Promise<void> {
    if (action === 'pay') {
      this.paying.set(true);
      return;
    }
    if (action === 'receive') {
      this.receiveQty.set(this.data.value()!.lines.map((l) => l.quantity - l.receivedQty));
      this.receiving.set(true);
      return;
    }
    let reason: string | undefined;
    if (action === 'reject') {
      const answer = await this.confirm.ask({ title: 'Reject purchase order', message: 'The requester will be notified.', inputLabel: 'Reason', confirmLabel: 'Reject', danger: true });
      if (answer === null) return;
      reason = answer || undefined;
    }
    if (action === 'cancel' && (await this.confirm.ask({ title: 'Cancel purchase order', message: 'This cannot be undone.', confirmLabel: 'Cancel order', danger: true })) === null) return;
    this.busy.set(true);
    this.api.act(Number(this.id()), action, reason).subscribe({
      next: (po) => {
        this.busy.set(false);
        this.toast.success(`${po.order.number}: ${po.order.status.replace(/_/g, ' ').toLowerCase()}`);
        this.data.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  protected setQty(i: number, raw: string): void {
    this.receiveQty.update((q) => q.map((v, idx) => (idx === i ? Math.max(0, Number(raw) || 0) : v)));
  }

  protected receive(v: PurchaseOrderView): void {
    const lines = v.lines.map((l, i) => ({ lineId: l.id, quantity: this.receiveQty()[i] ?? 0 })).filter((l) => l.quantity > 0);
    if (!lines.length) {
      this.toast.error('Enter at least one quantity.');
      return;
    }
    this.api.receive(v.order.id, { lines }).subscribe(() => {
      this.toast.success('Goods received — stock and payables updated');
      this.receiving.set(false);
      this.data.reload();
    });
  }

  protected pay(req: PaymentRequest): void {
    this.api.pay(Number(this.id()), req).subscribe(() => {
      this.toast.success('Supplier payment recorded');
      this.paying.set(false);
      this.data.reload();
    });
  }
}
