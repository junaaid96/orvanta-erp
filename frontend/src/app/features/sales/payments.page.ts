import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SalesApi } from '../../core/api/sales.api';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

@Component({
  selector: 'app-payments-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Pager, EmptyState, MoneyPipe, HumanizePipe, RouterLink],
  template: `
    <app-page-header eyebrow="Sales · Collections" title="Customer payments" subtitle="Every receipt posts Dr Cash/Bank, Cr Accounts Receivable." />
    <div class="card">
      <div class="p-4 border-b border-line">
        <input class="input" placeholder="Search payment, invoice or customer" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search payments" />
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Payment</th><th>Date</th><th>Customer</th><th>Invoice</th><th>Method</th><th>Reference</th><th class="num">Amount</th></tr></thead>
            <tbody>
              @for (p of rows(); track p.id) {
                <tr>
                  <td class="font-mono text-xs">{{ p.number }}</td>
                  <td class="whitespace-nowrap">{{ p.paymentDate }}</td>
                  <td>{{ p.customerName }}</td>
                  <td><a class="text-accent font-mono text-xs" [routerLink]="['/sales/invoices', p.invoiceId]">{{ p.invoiceNumber }}</a></td>
                  <td>{{ p.method | humanize }}</td>
                  <td class="text-muted text-xs">{{ p.reference ?? '—' }}</td>
                  <td class="num font-medium">{{ p.amount | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (payments.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="wallet" title="No payments found" />
      }
    </div>
  `,
})
export default class PaymentsPage {
  private readonly api = inject(SalesApi);
  protected readonly q = signal('');
  protected readonly page = signal(0);
  private readonly search = debounced(this.q);
  protected readonly payments = this.api.payments(() => ({ q: this.search(), page: this.page(), size: 20 }));
  protected readonly rows = computed(() => (this.payments.hasValue() ? this.payments.value().content : []));
  protected readonly total = computed(() => (this.payments.hasValue() ? this.payments.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.payments.hasValue() ? this.payments.value().totalPages : 0));
}
