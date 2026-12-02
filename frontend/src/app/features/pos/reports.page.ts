import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PosApi } from '../../core/api/pos.api';
import { PosBucket } from '../../core/api/models';
import { ChartView } from '../../shared/ui/chart';
import { KpiCard } from '../../shared/ui/kpi-card';
import { PageHeader } from '../../shared/ui/page-header';
import { isoDate } from '../../shared/util/format';
import { CompactPipe, MoneyPipe } from '../../shared/util/pipes';

const series = (b: PosBucket[], label: string) => [{ label, data: b.map((x) => Number(x.amount)) }];

/** POS analytics by cashier, register, hour of day and tender. */
@Component({
  selector: 'app-pos-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, ChartView, KpiCard, MoneyPipe, CompactPipe],
  template: `
    <app-page-header eyebrow="Point of sale" title="POS reports" subtitle="Till takings by cashier, register, hour and payment method." />
    <div class="card p-4 flex flex-wrap items-end gap-3 mb-4">
      <div><label class="label" for="pr-from">From</label><input id="pr-from" type="date" class="input" [value]="from()" (change)="from.set($any($event.target).value)" data-testid="pos-report-from" /></div>
      <div><label class="label" for="pr-to">To</label><input id="pr-to" type="date" class="input" [value]="to()" (change)="to.set($any($event.target).value)" /></div>
      <div>
        <label class="label" for="pr-outlet">Outlet</label>
        <select id="pr-outlet" class="input" [value]="outletId() ?? ''" (change)="outletId.set($any($event.target).value ? +$any($event.target).value : null)">
          <option value="">All outlets</option>
          @for (o of outlets.value(); track o.id) {
            <option [value]="o.id">{{ o.name }}</option>
          }
        </select>
      </div>
      <div class="flex gap-1.5">
        @for (p of presets; track p.days) {
          <button type="button" class="chip" (click)="preset(p.days)">{{ p.label }}</button>
        }
      </div>
    </div>
    @if (report.value(); as r) {
      <div class="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-4" data-testid="pos-kpis">
        <app-kpi-card label="Takings" [value]="r.revenue | compact" icon="wallet" link="/pos/sales" [hint]="r.salesCount + ' receipts · ' + r.itemsSold + ' items'" />
        <app-kpi-card label="Average basket" [value]="r.averageBasket | money" icon="cart" link="/pos/sales" />
        <app-kpi-card label="Discounts given" [value]="r.discounts | compact" icon="coins" link="/pos/sales" />
        <app-kpi-card label="Refunds" [value]="r.refunds | compact" icon="undo" link="/pos/sales" />
      </div>
      <div class="grid lg:grid-cols-2 gap-4">
        <div class="card p-5"><p class="font-display font-semibold mb-3">Takings by day</p><app-chart kind="line" [labels]="labels(r.byDay)" [series]="day()" ariaLabel="POS takings by day" /></div>
        <div class="card p-5"><p class="font-display font-semibold mb-3">By hour of day</p><app-chart kind="bar" [labels]="labels(r.byHour)" [series]="hour()" ariaLabel="POS takings by hour" /></div>
        <div class="card p-5"><p class="font-display font-semibold mb-3">By payment method</p><app-chart kind="doughnut" [labels]="methodLabels()" [series]="method()" [height]="240" ariaLabel="POS takings by payment method" /></div>
        <div class="card p-5" data-testid="by-cashier">
          <p class="font-display font-semibold mb-3">By cashier & register</p>
          @for (b of r.byCashier; track b.key) {
            <div class="stat-row"><span>{{ b.label }} <span class="text-xs text-muted">· {{ b.count }} receipts</span></span><span class="font-medium">{{ b.amount | money }}</span></div>
          }
          <div class="my-2"></div>
          @for (b of r.byRegister; track b.key) {
            <div class="stat-row"><span class="font-mono text-xs">{{ b.key }}</span><span>{{ b.label }} <span class="text-xs text-muted">· {{ b.count }}</span></span><span class="font-medium">{{ b.amount | money }}</span></div>
          }
        </div>
        <div class="card p-5 lg:col-span-2">
          <p class="font-display font-semibold mb-3">Top products at the till</p>
          <app-chart kind="hbar" [labels]="labels(r.topProducts)" [series]="top()" [height]="260" ariaLabel="Top POS products" />
        </div>
      </div>
    } @else if (report.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class PosReportsPage {
  private readonly api = inject(PosApi);
  protected readonly outlets = this.api.outlets();
  protected readonly presets = [
    { label: 'Today', days: 0 },
    { label: '7 days', days: 6 },
    { label: '30 days', days: 29 },
  ];
  protected readonly from = signal(isoDate(new Date(Date.now() - 13 * 86_400_000)));
  protected readonly to = signal(isoDate(new Date()));
  protected readonly outletId = signal<number | null>(null);
  protected readonly report = this.api.report(() => ({ from: this.from(), to: this.to(), outletId: this.outletId() }));
  protected readonly day = computed(() => series(this.report.value()?.byDay ?? [], 'Takings'));
  protected readonly hour = computed(() => series(this.report.value()?.byHour ?? [], 'Takings'));
  protected readonly method = computed(() => series(this.report.value()?.byMethod ?? [], 'Amount'));
  protected readonly top = computed(() => series(this.report.value()?.topProducts ?? [], 'Revenue'));
  protected readonly methodLabels = computed(() => (this.report.value()?.byMethod ?? []).map((b) => b.label.replace('_', ' ')));

  protected labels(b: PosBucket[]): string[] {
    return b.map((x) => x.label);
  }

  protected preset(days: number): void {
    this.from.set(isoDate(new Date(Date.now() - days * 86_400_000)));
    this.to.set(isoDate(new Date()));
  }
}
