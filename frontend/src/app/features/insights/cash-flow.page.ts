import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { InsightsApi } from '../../core/api/insights.api';
import { ChartView } from '../../shared/ui/chart';
import { Icon } from '../../shared/ui/icon';
import { KpiCard } from '../../shared/ui/kpi-card';
import { PageHeader } from '../../shared/ui/page-header';
import { MoneyPipe } from '../../shared/util/pipes';
import { CurrencyStore } from '../../core/state/currency.store';

@Component({
  selector: 'app-cash-flow-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, ChartView, Icon, KpiCard, MoneyPipe],
  template: `
    <app-page-header eyebrow="Insights" title="Cash-flow forecast" subtitle="Projects cash week by week from open receivables (weighted by your actual collection rate), supplier bills due and average operating spend.">
      <div class="inline-flex rounded-xl border border-line bg-surface p-1">
        @for (w of horizons; track w) {
          <button type="button" class="px-3 h-8 rounded-lg text-sm font-medium" [class]="weeks() === w ? 'bg-ink text-bg' : 'text-muted'" (click)="weeks.set(w)">{{ w }} wks</button>
        }
      </div>
    </app-page-header>
    @if (forecast.hasValue()) {
      @let f = forecast.value();
      @if (f.shortfallRisk) {
        <div class="card p-4 mb-4 flex items-center gap-3 border-neg/40 bg-neg/5"><app-icon name="alert" class="text-neg" /><p class="text-sm">Cash is projected to dip to <span class="font-semibold">{{ f.lowestBalance | money }}</span> in the week of {{ f.lowestWeek }}. Consider chasing overdue invoices or deferring purchases.</p></div>
      }
      <div class="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        <app-kpi-card label="Cash today" [value]="currency.compact(f.startingCash)" icon="wallet" link="/accounting/reports" />
        <app-kpi-card label="Lowest projected" [value]="currency.compact(f.lowestBalance)" icon="trend" [hint]="'Week of ' + f.lowestWeek" link="/insights/cash-flow" />
        <app-kpi-card label="Collection rate" [value]="(f.collectionRate * 100).toFixed(0) + '%'" icon="receipt" hint="Of AR collected within terms" link="/sales/invoices" />
        <app-kpi-card label="Avg weekly spend" [value]="currency.compact(f.avgWeeklyExpenses)" icon="coins" link="/accounting/expenses" />
      </div>
      <div class="card p-5 mb-4">
        <app-chart kind="bar" [labels]="labels()" [series]="series()" [height]="320" ariaLabel="Weekly cash flow forecast" />
      </div>
      <div class="grid xl:grid-cols-[1fr_360px] gap-4">
        <div class="card table-wrap">
          <table class="table">
            <thead><tr><th>Week</th><th class="num">Opening</th><th class="num">Inflows</th><th class="num">Supplier payments</th><th class="num">Operating</th><th class="num">Closing</th></tr></thead>
            <tbody>
              @for (w of f.weeks; track w.week) {
                <tr>
                  <td class="whitespace-nowrap">W{{ w.week }} · {{ w.weekStart }}</td>
                  <td class="num">{{ w.opening | money }}</td>
                  <td class="num text-pos">+{{ w.expectedInflows | money }}</td>
                  <td class="num text-neg">-{{ w.supplierPayments | money }}</td>
                  <td class="num text-neg">-{{ w.operatingExpenses | money }}</td>
                  <td class="num font-semibold">{{ w.closing | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="card p-5">
          <h3 class="font-display font-semibold mb-2">Assumptions</h3>
          <ul class="text-sm text-muted space-y-2 list-disc pl-4">
            @for (a of f.assumptions; track a) {
              <li>{{ a }}</li>
            }
          </ul>
        </div>
      </div>
    } @else {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class CashFlowPage {
  private readonly api = inject(InsightsApi);
  protected readonly currency = inject(CurrencyStore);
  protected readonly horizons = [4, 8, 13];
  protected readonly weeks = signal(8);
  protected readonly forecast = this.api.cashFlow(() => this.weeks());
  protected readonly labels = computed(() => (this.forecast.hasValue() ? this.forecast.value().weeks.map((w) => `W${w.week}`) : []));
  protected readonly series = computed(() => {
    if (!this.forecast.hasValue()) return [];
    const w = this.forecast.value().weeks;
    return [
      { label: 'Inflows', data: w.map((x) => Number(x.expectedInflows)), color: '#14b8a6' },
      { label: 'Outflows', data: w.map((x) => -(Number(x.supplierPayments) + Number(x.operatingExpenses))), color: '#ef4444' },
      { label: 'Closing cash', data: w.map((x) => Number(x.closing)), color: '#f59e0b' },
    ];
  });
}
