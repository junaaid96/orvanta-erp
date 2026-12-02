import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InsightsApi } from '../../core/api/insights.api';
import { AuthService } from '../../core/auth/auth.service';
import { ChartSeries, ChartView } from '../../shared/ui/chart';
import { Icon } from '../../shared/ui/icon';
import { KpiCard } from '../../shared/ui/kpi-card';
import { PageHeader } from '../../shared/ui/page-header';
import { AgoPipe, HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { CurrencyStore } from '../../core/state/currency.store';

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, KpiCard, ChartView, Icon, RouterLink, AgoPipe, HumanizePipe, MoneyPipe],
  template: `
    <app-page-header [eyebrow]="greeting()" title="Business pulse" subtitle="Live numbers straight from the ledger. Every figure is posted double-entry and audit-chained.">
      <a routerLink="/ai/reports" class="btn btn-ghost"><app-icon name="chart" [size]="16" />Ask for a report</a>
      <a routerLink="/sales/orders/new" class="btn btn-primary"><app-icon name="plus" [size]="16" />New sale</a>
    </app-page-header>

    @if (data.error()) {
      <div class="card p-6 text-neg">Could not load the dashboard.</div>
    } @else if (view(); as v) {
      <section class="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <app-kpi-card label="Revenue (MTD)" [value]="fmt(v.k.revenueMtd)" icon="trend" [delta]="v.revenueDelta" link="/accounting/reports" />
        <app-kpi-card label="Net profit (MTD)" [value]="fmt(v.k.netProfitMtd)" icon="coins" [hint]="'Gross margin ' + v.k.grossMarginPct + '%'" link="/accounting/reports" />
        <app-kpi-card label="Cash & bank" [value]="fmt(v.k.cashBalance)" icon="wallet" hint="See 8-week forecast" link="/insights/cash-flow" />
        <app-kpi-card label="Receivables" [value]="fmt(v.k.receivables)" icon="receipt" [hint]="fmt(v.k.overdueReceivables) + ' overdue'" link="/sales/invoices" />
        <app-kpi-card label="Inventory value" [value]="fmt(v.k.inventoryValue)" icon="box" [hint]="v.k.lowStockCount + ' SKUs low on stock'" link="/insights/reorder" />
        <app-kpi-card label="Payables" [value]="fmt(v.k.payables)" icon="truck" [hint]="v.k.openPurchaseOrders + ' open purchase orders'" link="/purchasing/orders" />
        <app-kpi-card label="Open sales orders" [value]="'' + v.k.openSalesOrders" icon="cart" hint="Confirmed, awaiting delivery" link="/sales/orders" />
        <app-kpi-card label="Pending approvals" [value]="'' + v.k.pendingApprovals" icon="shield" [hint]="v.k.overdueInvoices + ' invoices overdue'" link="/purchasing/orders" />
      </section>

      <section class="grid xl:grid-cols-3 gap-4 mt-4">
        <div class="card p-5 xl:col-span-2">
          <div class="flex items-center justify-between mb-4">
            <h2 class="font-display font-semibold">Revenue, expenses & profit</h2>
            <span class="text-xs text-muted">Last 12 months</span>
          </div>
          <app-chart kind="line" [labels]="v.months" [series]="v.monthlySeries" [height]="300" ariaLabel="Monthly revenue, expenses and profit" />
        </div>
        <div class="card p-5">
          <h2 class="font-display font-semibold mb-4">Sales by category</h2>
          <app-chart kind="doughnut" [labels]="v.catLabels" [series]="v.catSeries" [height]="300" ariaLabel="Sales by category" />
        </div>
      </section>

      <section class="grid lg:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
        <div class="card p-5">
          <h2 class="font-display font-semibold mb-4">Top products (90 days)</h2>
          <app-chart kind="hbar" [labels]="v.prodLabels" [series]="v.prodSeries" [height]="260" ariaLabel="Top products" />
        </div>
        <div class="card p-5">
          <h2 class="font-display font-semibold mb-3">Top customers</h2>
          @for (c of v.d.topCustomers; track c.name; let i = $index) {
            <div class="stat-row">
              <span class="flex items-center gap-3 min-w-0"><span class="size-6 rounded-lg bg-surface-2 grid place-items-center text-xs font-semibold">{{ i + 1 }}</span><span class="truncate">{{ c.name }}</span></span>
              <span class="tabular-nums font-medium">{{ c.value | money }}</span>
            </div>
          }
        </div>
        <div class="card p-5 lg:col-span-2 xl:col-span-1">
          <h2 class="font-display font-semibold mb-3 flex items-center justify-between">Recent activity <a routerLink="/admin/audit" class="text-xs text-accent font-medium">Audit trail →</a></h2>
          <ol class="space-y-3">
            @for (a of v.d.recentActivity; track a.id) {
              <li class="flex gap-3 text-sm">
                <span class="mt-1.5 size-2 rounded-full bg-accent shrink-0"></span>
                <span class="min-w-0">
                  <span class="block truncate">{{ a.summary }}</span>
                  <span class="text-xs text-muted">{{ a.actor }} · {{ a.action | humanize }} · {{ a.createdAt | ago }}</span>
                </span>
              </li>
            }
          </ol>
        </div>
      </section>
    } @else {
      <div class="grid grid-cols-2 xl:grid-cols-4 gap-4">
        @for (i of skeleton; track i) {
          <div class="skeleton h-28"></div>
        }
      </div>
      <div class="skeleton h-80 mt-4"></div>
    }
  `,
})
export default class DashboardPage {
  private readonly api = inject(InsightsApi);
  private readonly auth = inject(AuthService);
  private readonly currency = inject(CurrencyStore);
  protected readonly data = this.api.dashboard();
  protected readonly skeleton = [1, 2, 3, 4, 5, 6, 7, 8];

  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    return `${part}, ${this.auth.user()?.fullName?.split(' ')[0] ?? ''}`;
  });

  /** All chart/series shaping lives here so the template stays declarative. */
  protected readonly view = computed(() => {
    if (!this.data.hasValue()) return null;
    const d = this.data.value();
    const k = d.kpis;
    const prev = Number(k.revenuePrevMonth);
    const monthlySeries: ChartSeries[] = [
      { label: 'Revenue', data: d.monthly.map((m) => Number(m.revenue)), color: '#f59e0b', fill: true },
      { label: 'Expenses', data: d.monthly.map((m) => Number(m.expenses)), color: '#8b5cf6' },
      { label: 'Profit', data: d.monthly.map((m) => Number(m.profit)), color: '#14b8a6' },
    ];
    return {
      d,
      k,
      revenueDelta: prev > 0 ? ((Number(k.revenueMtd) - prev) / prev) * 100 : null,
      months: d.monthly.map((m) => m.month),
      monthlySeries,
      catLabels: d.salesByCategory.map((c) => c.name),
      catSeries: [{ label: 'Sales', data: d.salesByCategory.map((c) => Number(c.value)) }],
      prodLabels: d.topProducts.map((p) => (p.name.length > 22 ? p.name.slice(0, 21) + '…' : p.name)),
      prodSeries: [{ label: 'Revenue', data: d.topProducts.map((p) => Number(p.value)), color: '#14b8a6' }],
    };
  });

  protected fmt(v: number): string {
    return this.currency.compact(v);
  }
}
