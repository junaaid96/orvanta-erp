import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AccountingApi } from '../../core/api/accounting.api';
import { AuthService } from '../../core/auth/auth.service';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';
import { ManualEntryForm } from './manual-entry-form';

const SOURCES = ['SALES_DELIVERY', 'INVOICE', 'CUSTOMER_PAYMENT', 'SALES_RETURN', 'GOODS_RECEIPT', 'SUPPLIER_PAYMENT', 'EXPENSE', 'ADJUSTMENT', 'PAYROLL', 'MANUAL', 'OPENING', 'CAPITAL'];

@Component({
  selector: 'app-journal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Pager, EmptyState, MoneyPipe, HumanizePipe, ManualEntryForm],
  template: `
    <app-page-header eyebrow="Accounting" title="General journal" subtitle="Append-only and hash-chained: entries can't be edited or deleted — corrections are new entries.">
      @if (canPost()) {
        <button type="button" class="btn btn-primary" (click)="open.set(true)" data-testid="new-journal"><app-icon name="plus" [size]="16" />Manual entry</button>
      }
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search number, memo or reference" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search journal" />
        <select class="input !w-auto" [value]="source()" (change)="source.set($any($event.target).value); page.set(0)" aria-label="Source">
          <option value="">All sources</option>
          @for (s of sources; track s) {
            <option [value]="s">{{ s | humanize }}</option>
          }
        </select>
        <input type="date" class="input !w-auto" [value]="from()" (change)="from.set($any($event.target).value); page.set(0)" aria-label="From date" />
        <input type="date" class="input !w-auto" [value]="to()" (change)="to.set($any($event.target).value); page.set(0)" aria-label="To date" />
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Entry</th><th>Date</th><th>Memo</th><th>Source</th><th>By</th><th class="num">Amount</th></tr></thead>
            <tbody>
              @for (e of rows(); track e.id) {
                <tr class="row-link" (click)="go(e.id)">
                  <td class="font-mono text-xs font-medium">{{ e.number }}</td>
                  <td class="whitespace-nowrap">{{ e.entryDate }}</td>
                  <td class="max-w-md truncate">{{ e.memo }}</td>
                  <td class="text-xs">{{ e.sourceType | humanize }} <span class="font-mono text-muted">{{ e.sourceRef }}</span></td>
                  <td class="text-xs text-muted">{{ e.createdBy }}</td>
                  <td class="num font-medium">{{ e.total | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="25" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (journal.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="list" title="No journal entries match" />
      }
    </div>
    @if (open()) {
      <app-manual-entry-form (closed)="open.set(false)" (posted)="open.set(false); journal.reload()" />
    }
  `,
})
export default class JournalPage {
  private readonly api = inject(AccountingApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly sources = SOURCES;
  protected readonly q = signal('');
  protected readonly source = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly page = signal(0);
  protected readonly open = signal(false);
  private readonly search = debounced(this.q);
  protected readonly journal = this.api.journal(() => ({ q: this.search(), source: this.source(), from: this.from(), to: this.to(), page: this.page(), size: 25 }));
  protected readonly rows = computed(() => (this.journal.hasValue() ? this.journal.value().content : []));
  protected readonly total = computed(() => (this.journal.hasValue() ? this.journal.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.journal.hasValue() ? this.journal.value().totalPages : 0));
  protected readonly canPost = computed(() => this.auth.hasAnyRole(['ADMIN', 'ACCOUNTANT']));

  protected go(id: number): void {
    void this.router.navigate(['/accounting/journal', id]);
  }
}
