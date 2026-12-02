import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AiApi } from '../../core/api/ai.api';
import { ReportResult } from '../../core/api/models';
import { ChartKind, ChartView } from '../../shared/ui/chart';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

const EXAMPLES = [
  'Unpaid invoices over 30 days by customer',
  'Top 10 products by revenue last 90 days',
  'Monthly sales trend this year',
  'Expenses by category last 6 months',
  'Inventory value by warehouse',
  'Purchases by supplier last 180 days',
  'Receivables aging buckets',
  'Sales by region last quarter',
];

const CHART: Record<string, ChartKind | null> = { BAR: 'bar', PIE: 'doughnut', LINE: 'line', TABLE: null };

@Component({
  selector: 'app-report-builder-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, ChartView, MoneyPipe, HumanizePipe],
  template: `
    <app-page-header eyebrow="AI" title="Natural-language report builder" subtitle="Ask in plain English. The model only produces a structured spec — whitelisted, parameterised SQL runs on the server, so it can't touch data it shouldn't." />
    <form class="card p-2 flex gap-2 ai-glow" (submit)="run($event)">
      <label class="sr-only" for="nl-q">Question</label>
      <input id="nl-q" class="flex-1 h-12 px-4 bg-transparent outline-none text-base" placeholder="e.g. unpaid invoices over 30 days by customer" [value]="question()" (input)="question.set($any($event.target).value)" data-testid="nl-question" />
      <button type="submit" class="btn btn-primary h-12 px-6" [disabled]="loading()" data-testid="nl-run"><app-icon name="sparkles" [size]="16" />{{ loading() ? 'Building…' : 'Build report' }}</button>
    </form>
    <div class="flex flex-wrap gap-2 mt-3">
      @for (e of examples; track e) {
        <button type="button" class="chip" (click)="ask(e)">{{ e }}</button>
      }
    </div>

    @if (result(); as r) {
      <div class="mt-6 grid xl:grid-cols-[1fr_380px] gap-4 animate-rise" data-testid="nl-result">
        <div class="card p-5">
          <div class="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 class="font-display text-xl font-semibold">{{ r.title }}</h2>
              <p class="text-xs text-muted mt-1">{{ r.spec.dataset | humanize }} · grouped by {{ r.spec.groupBy }} · interpreted by {{ r.interpretedBy }}</p>
            </div>
            <div class="inline-flex rounded-xl border border-line p-1">
              @for (c of chartKinds; track c) {
                <button type="button" class="px-2.5 h-7 rounded-lg text-xs font-medium" [class]="chart() === c ? 'bg-ink text-bg' : 'text-muted'" (click)="chartOverride.set(c)">{{ c | humanize }}</button>
              }
            </div>
          </div>
          @if (kind(); as k) {
            <app-chart [kind]="k" [labels]="labels()" [series]="series()" [height]="340" [money]="isMoney()" />
          } @else {
            <p class="text-sm text-muted">Table view selected.</p>
          }
          @if (r.note) {
            <p class="text-xs text-muted mt-3">{{ r.note }}</p>
          }
        </div>
        <div class="card overflow-hidden">
          <table class="table">
            <thead><tr><th>{{ r.spec.groupBy | humanize }}</th><th class="num">{{ r.valueLabel }}</th><th class="num">#</th></tr></thead>
            <tbody>
              @for (row of r.rows; track row.label) {
                <tr><td>{{ row.label }}</td><td class="num">{{ isMoney() ? (row.value | money) : row.value }}</td><td class="num text-muted">{{ row.count ?? '' }}</td></tr>
              }
            </tbody>
            <tfoot><tr class="font-semibold"><td>Total</td><td class="num">{{ isMoney() ? (r.total | money) : r.total }}</td><td></td></tr></tfoot>
          </table>
        </div>
      </div>
    }
  `,
})
export default class ReportBuilderPage {
  private readonly api = inject(AiApi);
  protected readonly examples = EXAMPLES;
  protected readonly chartKinds = ['BAR', 'PIE', 'LINE', 'TABLE'];
  protected readonly question = signal('');
  protected readonly loading = signal(false);
  protected readonly result = signal<ReportResult | null>(null);
  protected readonly chartOverride = signal<string | null>(null);

  protected readonly chart = computed(() => this.chartOverride() ?? this.result()?.spec.chart ?? 'BAR');
  protected readonly kind = computed(() => CHART[this.chart()] ?? null);
  protected readonly labels = computed(() => this.result()?.rows.map((r) => r.label) ?? []);
  protected readonly series = computed(() => [{ label: this.result()?.valueLabel ?? '', data: this.result()?.rows.map((r) => Number(r.value)) ?? [], fill: true }]);
  protected readonly isMoney = computed(() => !/qty|quantity|units|count/i.test(this.result()?.valueLabel ?? ''));

  protected ask(q: string): void {
    this.question.set(q);
    this.execute();
  }

  protected run(e: Event): void {
    e.preventDefault();
    this.execute();
  }

  private execute(): void {
    const q = this.question().trim();
    if (!q) return;
    this.loading.set(true);
    this.chartOverride.set(null);
    this.api.report(q).subscribe({
      next: (r) => {
        this.result.set(r);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
