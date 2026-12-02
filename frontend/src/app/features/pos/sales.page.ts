import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PosApi } from '../../core/api/pos.api';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, TakaPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';
import { normalizeScan } from './pos-math';

/** Every till receipt; scan or type a receipt number to jump straight to it for a reprint or return. */
@Component({
  selector: 'app-pos-sales-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Pager, EmptyState, Badge, TakaPipe, HumanizePipe, DatePipe],
  template: `
    <app-page-header eyebrow="Point of sale" title="Receipts & returns" subtitle="Reprint a receipt or refund items against it. Scan the receipt QR or barcode to open it." />
    <div class="card">
      <div class="p-4 border-b border-line flex flex-wrap gap-2">
        <input class="input flex-1 min-w-60" placeholder="Search receipt no. or customer — or scan a receipt" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" (keydown.enter)="jump($event)" data-testid="receipt-search" aria-label="Search receipts" />
        <select class="input w-40" [value]="days()" (change)="days.set(+$any($event.target).value); page.set(0)" aria-label="Period">
          <option value="1">Today</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="365">Last year</option>
        </select>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Receipt</th><th>Time</th><th>Till</th><th>Cashier</th><th>Customer</th><th class="num">Items</th><th>Paid by</th><th>Status</th><th class="num">Total</th></tr></thead>
            <tbody>
              @for (s of rows(); track s.id) {
                <tr class="row-link" (click)="open(s.id)">
                  <td class="font-mono text-xs font-medium">{{ s.number }}</td>
                  <td class="whitespace-nowrap">{{ s.soldAt | date: 'dd MMM, HH:mm' }}</td>
                  <td class="font-mono text-xs">{{ s.registerCode }}</td>
                  <td>{{ s.cashier }}</td>
                  <td>{{ s.customerName ?? 'Walk-in' }}</td>
                  <td class="num">{{ s.items }}</td>
                  <td class="text-xs">{{ s.methods | humanize }}</td>
                  <td><app-badge [value]="s.status" /></td>
                  <td class="num font-medium">{{ s.total | taka }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (sales.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="receipt" title="No receipts found" />
      }
    </div>
  `,
})
export default class PosSalesPage {
  private readonly api = inject(PosApi);
  private readonly router = inject(Router);
  protected readonly q = signal('');
  protected readonly days = signal(30);
  protected readonly page = signal(0);
  private readonly search = debounced(this.q);
  protected readonly sales = this.api.sales(() => ({ q: normalizeReceipt(this.search()), days: this.days(), page: this.page(), size: 20 }));
  protected readonly rows = computed(() => (this.sales.hasValue() ? this.sales.value().content : []));
  protected readonly total = computed(() => (this.sales.hasValue() ? this.sales.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.sales.hasValue() ? this.sales.value().totalPages : 0));

  protected open(id: number): void {
    void this.router.navigate(['/pos/sales', id]);
  }

  /** A scanned / typed full receipt number opens the receipt directly. */
  protected jump(event: Event): void {
    const value = normalizeReceipt((event.target as HTMLInputElement).value);
    if (!/^POS-\d{4}-\d+$/i.test(value)) return;
    this.api.lookupReceipt(value).subscribe((r) => this.open(r.id));
  }
}

function normalizeReceipt(raw: string): string {
  const v = normalizeScan(raw);
  return v.startsWith('orvanta:receipt:') ? v.slice('orvanta:receipt:'.length) : v;
}
