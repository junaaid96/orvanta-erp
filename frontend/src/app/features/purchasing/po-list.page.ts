import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DownloadService } from '../../core/api/download.service';
import { PurchaseOrderStatus } from '../../core/api/models';
import { PurchasingApi } from '../../core/api/purchasing.api';
import { AuthService } from '../../core/auth/auth.service';
import { CurrencyStore } from '../../core/state/currency.store';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

const STATUSES: PurchaseOrderStatus[] = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'REJECTED', 'CANCELLED'];

@Component({
  selector: 'app-po-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, MoneyPipe, HumanizePipe, RouterLink],
  template: `
    <app-page-header eyebrow="Purchasing" title="Purchase orders" [subtitle]="subtitle()">
      <button type="button" class="btn btn-ghost" (click)="download.save('/purchase-orders/export', 'purchase-orders.csv')"><app-icon name="download" [size]="16" />CSV</button>
      @if (canCreate()) {
        <a routerLink="/purchasing/orders/new" class="btn btn-primary" data-testid="new-po"><app-icon name="plus" [size]="16" />New PO</a>
      }
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search PO no. or supplier" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search purchase orders" />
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
            <thead><tr><th>PO</th><th>Supplier</th><th>Date</th><th>Status</th><th class="num">Total</th><th class="num">Received</th><th class="num">Payable</th></tr></thead>
            <tbody>
              @for (o of rows(); track o.id) {
                <tr class="row-link" (click)="open(o.id)">
                  <td class="font-mono text-xs font-medium">{{ o.number }}@if (o.requiresApproval) {<span class="block text-[10px] text-accent font-sans">approval required</span>}</td>
                  <td>{{ o.supplierName }}</td>
                  <td class="whitespace-nowrap">{{ o.orderDate }}</td>
                  <td><app-badge [value]="o.status" /></td>
                  <td class="num font-medium">{{ o.total | money }}</td>
                  <td class="num">{{ o.receivedValue | money }}</td>
                  <td class="num">{{ o.payable | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (orders.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="clipboard" title="No purchase orders found" />
      }
    </div>
  `,
})
export default class PoListPage {
  private readonly api = inject(PurchasingApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly currency = inject(CurrencyStore);
  protected readonly download = inject(DownloadService);
  protected readonly statuses = STATUSES;
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly page = signal(0);
  private readonly search = debounced(this.q);
  private readonly settings = this.api.settings();
  protected readonly orders = this.api.orders(() => ({ q: this.search(), status: this.status(), page: this.page(), size: 20 }));
  protected readonly rows = computed(() => (this.orders.hasValue() ? this.orders.value().content : []));
  protected readonly total = computed(() => (this.orders.hasValue() ? this.orders.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.orders.hasValue() ? this.orders.value().totalPages : 0));
  protected readonly canCreate = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE']));
  protected readonly subtitle = computed(() => {
    const t = this.settings.hasValue() ? this.currency.format(this.settings.value().approvalThreshold) : '…';
    return `Orders above ${t} need a manager's approval (and you can't approve your own). Receive partially; pay up to what was received.`;
  });

  protected setStatus(s: string): void {
    this.status.set(s);
    this.page.set(0);
  }
  protected open(id: number): void {
    void this.router.navigate(['/purchasing/orders', id]);
  }
}
