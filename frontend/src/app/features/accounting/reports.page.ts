import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AccountingApi } from '../../core/api/accounting.api';
import { DownloadService } from '../../core/api/download.service';
import { StatementLine } from '../../core/api/models';
import { ChartView } from '../../shared/ui/chart';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { daysAgo, today } from '../../shared/util/format';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

type Tab = 'pnl' | 'bs' | 'tb' | 'ledger';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pnl', label: 'Profit & loss' },
  { id: 'bs', label: 'Balance sheet' },
  { id: 'tb', label: 'Trial balance' },
  { id: 'ledger', label: 'Account ledger' },
];

@Component({
  selector: 'app-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, RouterLink, MoneyPipe, HumanizePipe, ChartView, NgTemplateOutlet],
  template: `
    <app-page-header eyebrow="Accounting" title="Financial reports" subtitle="Generated live from the double-entry journal.">
      @if (activeTab() === 'tb') {
        <button type="button" class="btn btn-ghost" (click)="download.save('/accounting/reports/trial-balance/export', 'trial-balance.csv', { asOf: asOf() })"><app-icon name="download" [size]="16" />CSV</button>
      }
    </app-page-header>

    <div class="flex flex-wrap items-center gap-2 mb-4">
      <div class="inline-flex rounded-xl border border-line bg-surface p-1" role="tablist">
        @for (t of tabs; track t.id) {
          <button type="button" role="tab" class="px-3 h-8 rounded-lg text-sm font-medium transition" [class]="activeTab() === t.id ? 'bg-ink text-bg' : 'text-muted hover:text-ink'" [attr.aria-selected]="activeTab() === t.id" (click)="setTab(t.id)">{{ t.label }}</button>
        }
      </div>
      <div class="flex items-center gap-2 ml-auto">
        @if (activeTab() === 'pnl' || activeTab() === 'ledger') {
          <label class="text-xs text-muted" for="r-from">From</label><input id="r-from" type="date" class="input !w-auto" [value]="from()" (change)="from.set($any($event.target).value)" />
          <label class="text-xs text-muted" for="r-to">To</label><input id="r-to" type="date" class="input !w-auto" [value]="to()" (change)="to.set($any($event.target).value)" />
        } @else {
          <label class="text-xs text-muted" for="r-asof">As of</label><input id="r-asof" type="date" class="input !w-auto" [value]="asOf()" (change)="asOf.set($any($event.target).value)" />
        }
      </div>
    </div>

    @switch (activeTab()) {
      @case ('pnl') {
        @if (pnl.hasValue()) {
          @let p = pnl.value();
          <div class="grid xl:grid-cols-3 gap-4">
            <div class="card p-6 xl:col-span-2" data-testid="pnl">
              <h2 class="font-display text-lg font-semibold mb-1">Profit & loss</h2>
              <p class="text-xs text-muted mb-4">{{ p.from }} → {{ p.to }}</p>
              <ng-container *ngTemplateOutlet="section; context: { title: 'Revenue', lines: p.revenue, total: p.totalRevenue }" />
              <ng-container *ngTemplateOutlet="section; context: { title: 'Cost of sales', lines: p.costOfSales, total: null }" />
              <div class="flex justify-between py-3 border-y border-line font-semibold"><span>Gross profit <span class="text-xs text-muted font-normal">({{ p.grossMarginPct }}% margin)</span></span><span>{{ p.grossProfit | money }}</span></div>
              <ng-container *ngTemplateOutlet="section; context: { title: 'Operating expenses', lines: p.operatingExpenses, total: p.totalOperatingExpenses }" />
              <div class="flex justify-between py-4 mt-2 border-t-2 border-ink font-display text-xl font-semibold"><span>Net profit</span><span [class]="p.netProfit >= 0 ? 'text-pos' : 'text-neg'">{{ p.netProfit | money }}</span></div>
            </div>
            <div class="card p-5">
              <h3 class="font-display font-semibold mb-4">Where the money went</h3>
              <app-chart kind="doughnut" [labels]="expenseLabels()" [series]="expenseSeries()" [height]="300" />
            </div>
          </div>
        }
      }
      @case ('bs') {
        @if (bs.hasValue()) {
          @let b = bs.value();
          <div class="grid lg:grid-cols-2 gap-4" data-testid="balance-sheet">
            <div class="card p-6">
              <h2 class="font-display text-lg font-semibold mb-4">Assets</h2>
              <ng-container *ngTemplateOutlet="section; context: { title: '', lines: b.assets, total: b.totalAssets }" />
            </div>
            <div class="card p-6">
              <h2 class="font-display text-lg font-semibold mb-4">Liabilities & equity</h2>
              <ng-container *ngTemplateOutlet="section; context: { title: 'Liabilities', lines: b.liabilities, total: b.totalLiabilities }" />
              <ng-container *ngTemplateOutlet="section; context: { title: 'Equity', lines: b.equity, total: null }" />
              <div class="flex justify-between py-2 text-sm"><span>Current period earnings</span><span>{{ b.currentEarnings | money }}</span></div>
              <div class="flex justify-between py-3 border-t-2 border-ink font-semibold"><span>Total liabilities & equity</span><span>{{ b.totalLiabilities + b.totalEquity | money }}</span></div>
            </div>
          </div>
          <p class="mt-4 text-sm flex items-center gap-2" [class]="b.balanced ? 'text-pos' : 'text-neg'"><app-icon [name]="b.balanced ? 'check' : 'alert'" [size]="16" />{{ b.balanced ? 'Assets = Liabilities + Equity' : 'Balance sheet does not balance' }}</p>
        }
      }
      @case ('tb') {
        @if (tb.hasValue()) {
          @let t = tb.value();
          <div class="card" data-testid="trial-balance">
            <table class="table">
              <thead><tr><th>Code</th><th>Account</th><th>Type</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead>
              <tbody>
                @for (r of t.rows; track r.code) {
                  <tr class="row-link" (click)="openLedger(r.code)"><td class="font-mono text-xs">{{ r.code }}</td><td>{{ r.name }}</td><td class="text-xs text-muted">{{ r.type | humanize }}</td><td class="num">{{ r.debit > 0 ? (r.debit | money) : '' }}</td><td class="num">{{ r.credit > 0 ? (r.credit | money) : '' }}</td></tr>
                }
              </tbody>
              <tfoot><tr class="font-semibold"><td colspan="3">Totals <span class="ml-2 text-xs" [class]="t.balanced ? 'text-pos' : 'text-neg'">{{ t.balanced ? '✓ balanced' : '✗ unbalanced' }}</span></td><td class="num">{{ t.totalDebit | money }}</td><td class="num">{{ t.totalCredit | money }}</td></tr></tfoot>
            </table>
          </div>
        }
      }
      @case ('ledger') {
        <div class="card">
          <div class="p-4 border-b border-line">
            <label class="sr-only" for="ledger-account">Account</label>
            <select id="ledger-account" class="input max-w-md" [value]="code() ?? ''" (change)="selectAccount($any($event.target).value)">
              <option value="">Choose an account…</option>
              @for (a of accounts.value(); track a.id) {
                <option [value]="a.code">{{ a.code }} · {{ a.name }}</option>
              }
            </select>
          </div>
          @if (ledger.hasValue()) {
            @let l = ledger.value();
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>Date</th><th>Entry</th><th>Memo</th><th class="num">Debit</th><th class="num">Credit</th><th class="num">Balance</th></tr></thead>
                <tbody>
                  <tr class="text-muted"><td colspan="5">Opening balance</td><td class="num">{{ l.openingBalance | money }}</td></tr>
                  @for (r of l.rows; track $index) {
                    <tr>
                      <td class="whitespace-nowrap">{{ r.date }}</td>
                      <td><a class="font-mono text-xs text-accent" [routerLink]="['/accounting/journal', r.entryId]">{{ r.entryNumber }}</a></td>
                      <td class="max-w-md truncate">{{ r.memo }}</td>
                      <td class="num">{{ r.debit > 0 ? (r.debit | money) : '' }}</td>
                      <td class="num">{{ r.credit > 0 ? (r.credit | money) : '' }}</td>
                      <td class="num font-medium">{{ r.runningBalance | money }}</td>
                    </tr>
                  }
                  <tr class="font-semibold"><td colspan="5">Closing balance</td><td class="num">{{ l.closingBalance | money }}</td></tr>
                </tbody>
              </table>
            </div>
          } @else {
            <p class="p-6 text-sm text-muted">Pick an account to see every posting with a running balance.</p>
          }
        </div>
      }
    }

    <ng-template #section let-title="title" let-lines="lines" let-total="total">
      @if (title) {
        <p class="text-xs uppercase tracking-wider text-muted font-semibold mt-4 mb-1">{{ title }}</p>
      }
      @for (l of asLines(lines); track l.code) {
        <div class="flex justify-between py-1.5 text-sm"><span><span class="font-mono text-xs text-muted mr-2">{{ l.code }}</span>{{ l.name }}</span><span class="tabular-nums">{{ l.amount | money }}</span></div>
      }
      @if (total !== null) {
        <div class="flex justify-between py-2 text-sm font-semibold border-t border-line"><span>Total {{ title.toLowerCase() }}</span><span>{{ total | money }}</span></div>
      }
    </ng-template>
  `,
})
export default class ReportsPage {
  readonly tab = input<Tab>();
  readonly code = input<string>();
  private readonly api = inject(AccountingApi);
  private readonly router = inject(Router);
  protected readonly download = inject(DownloadService);
  protected readonly tabs = TABS;
  protected readonly activeTab = computed<Tab>(() => this.tab() ?? 'pnl');
  protected readonly from = signal(`${new Date().getFullYear()}-01-01`);
  protected readonly to = signal(today());
  protected readonly asOf = signal(today());

  protected readonly accounts = this.api.accounts();
  protected readonly pnl = this.api.profitAndLoss(() => ({ from: this.from(), to: this.to() }));
  protected readonly bs = this.api.balanceSheet(() => ({ asOf: this.asOf() }));
  protected readonly tb = this.api.trialBalance(() => ({ asOf: this.asOf() }));
  protected readonly ledger = this.api.ledger(
    () => this.code() || undefined,
    () => ({ from: this.activeTab() === 'ledger' ? this.from() : daysAgo(365), to: this.to() }),
  );
  protected readonly expenseLabels = computed(() => (this.pnl.hasValue() ? this.pnl.value().operatingExpenses.map((l) => l.name) : []));
  protected readonly expenseSeries = computed(() => [{ label: 'Expenses', data: this.pnl.hasValue() ? this.pnl.value().operatingExpenses.map((l) => Number(l.amount)) : [] }]);

  protected asLines(v: unknown): StatementLine[] {
    return v as StatementLine[];
  }

  protected setTab(tab: Tab): void {
    void this.router.navigate([], { queryParams: { tab }, queryParamsHandling: 'merge' });
  }
  protected selectAccount(code: string): void {
    void this.router.navigate([], { queryParams: { tab: 'ledger', code: code || null }, queryParamsHandling: 'merge' });
  }
  protected openLedger(code: string): void {
    this.selectAccount(code);
  }
}
