import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { InvoiceSummary, SalesOrderView } from '../../core/api/models';
import { SalesApi, SalesOrderAction } from '../../core/api/sales.api';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmService } from '../../core/state/confirm.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';
import { MoneyPipe } from '../../shared/util/pipes';

interface ActionButton {
  action: SalesOrderAction;
  label: string;
  primary: boolean;
}

const FLOW: Record<string, ActionButton[]> = {
  DRAFT: [
    { action: 'cancel', label: 'Cancel', primary: false },
    { action: 'confirm', label: 'Confirm order', primary: true },
  ],
  CONFIRMED: [
    { action: 'cancel', label: 'Cancel', primary: false },
    { action: 'deliver', label: 'Mark delivered', primary: true },
  ],
  DELIVERED: [{ action: 'invoice', label: 'Create invoice', primary: true }],
};

const STEPS = ['DRAFT', 'CONFIRMED', 'DELIVERED', 'INVOICED'];

@Component({
  selector: 'app-order-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, RouterLink, Timeline, MoneyPipe],
  template: `
    @if (order.hasValue()) {
      @let o = order.value();
      <app-page-header [eyebrow]="'Sales order · ' + o.customerName" [title]="o.number">
        <a routerLink="/sales/orders" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Orders</a>
        @if (o.status === 'DRAFT') {
          <a [routerLink]="['/sales/orders', o.id, 'edit']" class="btn btn-ghost"><app-icon name="edit" [size]="16" />Edit</a>
        }
        @for (b of actions(); track b.action) {
          <button type="button" [class]="b.primary ? 'btn btn-primary' : 'btn btn-ghost'" [disabled]="busy()" (click)="run(b.action)" [attr.data-testid]="'so-' + b.action">{{ b.label }}</button>
        }
        @if (o.invoiceId) {
          <a [routerLink]="['/sales/invoices', o.invoiceId]" class="btn btn-primary"><app-icon name="receipt" [size]="16" />{{ o.invoiceNumber }}</a>
        }
      </app-page-header>

      <ol class="card p-4 flex items-center gap-2 overflow-x-auto mb-4" aria-label="Order progress">
        @for (s of steps; track s; let i = $index) {
          <li class="flex items-center gap-2 shrink-0">
            <span class="size-7 rounded-full grid place-items-center text-xs font-semibold" [class]="stepClass(i)">{{ i + 1 }}</span>
            <span class="text-sm" [class.text-muted]="i > stepIndex()">{{ s.charAt(0) + s.slice(1).toLowerCase() }}</span>
            @if (i < steps.length - 1) {
              <span class="w-10 h-px bg-line mx-1"></span>
            }
          </li>
        }
        @if (o.status === 'CANCELLED') {
          <li class="ml-auto"><app-badge value="CANCELLED" /></li>
        }
      </ol>

      <div class="grid lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 card">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Disc</th><th class="num">Tax</th><th class="num">Total</th></tr></thead>
              <tbody>
                @for (l of o.lines; track l.id) {
                  <tr>
                    <td><p class="font-medium">{{ l.productName }}</p><p class="text-xs font-mono text-muted">{{ l.sku }}</p></td>
                    <td class="num">{{ l.quantity }} {{ l.unit }}</td>
                    <td class="num">{{ l.unitPrice | money }}</td>
                    <td class="num">{{ l.discountPct }}%</td>
                    <td class="num">{{ l.taxRate }}%</td>
                    <td class="num font-medium">{{ l.lineTotal | money }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <dl class="ml-auto w-72 p-5 text-sm space-y-1">
            <div class="flex justify-between"><dt class="text-muted">Subtotal</dt><dd>{{ o.subtotal | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Discount</dt><dd>-{{ o.discount | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Tax</dt><dd>{{ o.tax | money }}</dd></div>
            <div class="flex justify-between font-display text-lg font-semibold border-t border-line pt-2"><dt>Total</dt><dd>{{ o.total | money }}</dd></div>
          </dl>
        </div>
        <div class="space-y-4">
          <div class="card p-5">
            <div class="stat-row"><span class="text-muted">Status</span><app-badge [value]="o.status" /></div>
            <div class="stat-row"><span class="text-muted">Order date</span><span>{{ o.orderDate }}</span></div>
            <div class="stat-row"><span class="text-muted">Expected</span><span>{{ o.expectedDate ?? '—' }}</span></div>
            <div class="stat-row"><span class="text-muted">Warehouse</span><span class="font-mono text-xs">{{ o.warehouseCode }}</span></div>
            <div class="stat-row"><span class="text-muted">Created by</span><span>{{ o.createdBy }}</span></div>
            @if (o.notes) {
              <p class="text-sm text-muted mt-3">{{ o.notes }}</p>
            }
          </div>
          <app-timeline entityType="SalesOrder" [entityId]="o.id" [version]="o.status" />
        </div>
      </div>
    } @else if (order.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class OrderDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(SalesApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  protected readonly order = this.api.order(() => Number(this.id()));
  protected readonly busy = signal(false);
  protected readonly steps = STEPS;

  protected readonly stepIndex = computed(() => (this.order.hasValue() ? STEPS.indexOf(this.order.value().status) : -1));
  protected readonly actions = computed(() => {
    if (!this.order.hasValue()) return [];
    const role = this.auth.role();
    return (FLOW[this.order.value().status] ?? []).filter((b) =>
      b.action === 'deliver' ? role !== 'SALES' && role !== 'ACCOUNTANT' : b.action === 'invoice' ? role !== 'WAREHOUSE' : role !== 'WAREHOUSE' && role !== 'ACCOUNTANT',
    );
  });

  protected stepClass(i: number): string {
    const current = this.stepIndex();
    if (i < current || (i === current && i === STEPS.length - 1)) return 'bg-teal text-white';
    if (i === current) return 'bg-accent text-accent-ink';
    return 'bg-surface-2 text-muted';
  }

  protected async run(action: SalesOrderAction): Promise<void> {
    if (action === 'cancel' && (await this.confirm.ask({ title: 'Cancel sales order', message: 'Any reserved stock is released.', confirmLabel: 'Cancel order', danger: true })) === null) return;
    this.busy.set(true);
    this.api.act(Number(this.id()), action).subscribe({
      next: (res) => {
        this.busy.set(false);
        if (action === 'invoice') {
          const inv = res as InvoiceSummary;
          this.toast.success(`Invoice ${inv.number} created`);
          void this.router.navigate(['/sales/invoices', inv.id]);
        } else {
          this.toast.success(`Order ${(res as SalesOrderView).status.toLowerCase()}`);
          this.order.reload();
        }
      },
      error: () => this.busy.set(false),
    });
  }
}
