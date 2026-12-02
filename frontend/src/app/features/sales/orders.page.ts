import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DownloadService } from '../../core/api/download.service';
import { SalesOrderStatus } from '../../core/api/models';
import { SalesApi } from '../../core/api/sales.api';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

const STATUSES: SalesOrderStatus[] = ['DRAFT', 'CONFIRMED', 'DELIVERED', 'INVOICED', 'CANCELLED'];

@Component({
  selector: 'app-orders-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, MoneyPipe, HumanizePipe, RouterLink],
  template: `
    <app-page-header eyebrow="Sales" title="Sales orders" subtitle="Draft → Confirmed (stock & credit checked) → Delivered (COGS posted) → Invoiced (AR posted).">
      <button type="button" class="btn btn-ghost" (click)="download.save('/sales-orders/export', 'sales-orders.csv', { status: status() })"><app-icon name="download" [size]="16" />CSV</button>
      <a routerLink="/sales/orders/new" class="btn btn-primary" data-testid="new-order"><app-icon name="plus" [size]="16" />New order</a>
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search order no. or customer" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search orders" />
        <div class="flex flex-wrap gap-1">
          <button type="button" class="chip" [class.active]="!status()" (click)="setStatus('')">All</button>
          @for (s of statuses; track s) {
            <button type="button" class="chip" [class.active]="status() === s" (click)="setStatus(s)">{{ s | humanize }}</button>
          }
        </div>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Warehouse</th><th>Status</th><th class="num">Total</th></tr></thead>
            <tbody>
              @for (o of rows(); track o.id) {
                <tr class="row-link" (click)="open(o.id)">
                  <td class="font-mono text-xs font-medium">{{ o.number }}</td>
                  <td>{{ o.customerName }}</td>
                  <td class="whitespace-nowrap">{{ o.orderDate }}</td>
                  <td class="font-mono text-xs">{{ o.warehouseCode }}</td>
                  <td><app-badge [value]="o.status" /></td>
                  <td class="num font-medium">{{ o.total | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (orders.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3, 4]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="cart" title="No orders found" />
      }
    </div>
  `,
})
export default class OrdersPage {
  private readonly api = inject(SalesApi);
  private readonly router = inject(Router);
  protected readonly download = inject(DownloadService);
  protected readonly statuses = STATUSES;
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly page = signal(0);
  private readonly search = debounced(this.q);

  protected readonly orders = this.api.orders(() => ({ q: this.search(), status: this.status(), page: this.page(), size: 20 }));
  protected readonly rows = computed(() => (this.orders.hasValue() ? this.orders.value().content : []));
  protected readonly total = computed(() => (this.orders.hasValue() ? this.orders.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.orders.hasValue() ? this.orders.value().totalPages : 0));

  protected setStatus(s: string): void {
    this.status.set(s);
    this.page.set(0);
  }
  protected open(id: number): void {
    void this.router.navigate(['/sales/orders', id]);
  }
}
