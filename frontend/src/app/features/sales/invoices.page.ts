import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DownloadService } from '../../core/api/download.service';
import { InvoiceStatus } from '../../core/api/models';
import { SalesApi } from '../../core/api/sales.api';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

const STATUSES: InvoiceStatus[] = ['ISSUED', 'PARTIALLY_PAID', 'PAID', 'CREDITED'];

@Component({
  selector: 'app-invoices-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, MoneyPipe, HumanizePipe],
  template: `
    <app-page-header eyebrow="Sales · Receivables" title="Invoices" subtitle="Collect payments, issue credit notes and download PDFs. Overdue invoices raise notifications automatically.">
      <button type="button" class="btn btn-ghost" (click)="download.save('/invoices/export', 'invoices.csv')"><app-icon name="download" [size]="16" />CSV</button>
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search invoice no. or customer" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search invoices" />
        <button type="button" class="chip" [class.active]="!status() && !overdue()" (click)="filter('', false)">All</button>
        <button type="button" class="chip" [class.active]="overdue()" (click)="filter('', true)" data-testid="filter-overdue">Overdue</button>
        @for (s of statuses; track s) {
          <button type="button" class="chip" [class.active]="status() === s" (click)="filter(s, false)">{{ s | humanize }}</button>
        }
        @if (customerId()) {
          <span class="chip active">One customer</span>
        }
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Invoice</th><th>Customer</th><th>Issued</th><th>Due</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th></tr></thead>
            <tbody>
              @for (i of rows(); track i.id) {
                <tr class="row-link" (click)="open(i.id)">
                  <td class="font-mono text-xs font-medium">{{ i.number }}</td>
                  <td>{{ i.customerName }}</td>
                  <td class="whitespace-nowrap">{{ i.issueDate }}</td>
                  <td class="whitespace-nowrap" [class.text-neg]="i.overdue">{{ i.dueDate }}@if (i.overdue) {<span class="block text-xs">{{ i.daysOverdue }}d overdue</span>}</td>
                  <td><app-badge [value]="i.overdue ? 'OVERDUE' : i.status" /></td>
                  <td class="num">{{ i.total | money }}</td>
                  <td class="num font-medium">{{ i.balance | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (invoices.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3, 4]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="receipt" title="No invoices found" />
      }
    </div>
  `,
})
export default class InvoicesPage {
  readonly customerId = input<string>();
  private readonly api = inject(SalesApi);
  private readonly router = inject(Router);
  protected readonly download = inject(DownloadService);
  protected readonly statuses = STATUSES;
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly overdue = signal(false);
  protected readonly page = signal(0);
  private readonly search = debounced(this.q);

  protected readonly invoices = this.api.invoices(() => ({
    q: this.search(),
    status: this.status(),
    overdue: this.overdue() || null,
    customerId: this.customerId(),
    page: this.page(),
    size: 20,
  }));
  protected readonly rows = computed(() => (this.invoices.hasValue() ? this.invoices.value().content : []));
  protected readonly total = computed(() => (this.invoices.hasValue() ? this.invoices.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.invoices.hasValue() ? this.invoices.value().totalPages : 0));

  protected filter(status: string, overdue: boolean): void {
    this.status.set(status);
    this.overdue.set(overdue);
    this.page.set(0);
  }
  protected open(id: number): void {
    void this.router.navigate(['/sales/invoices', id]);
  }
}
