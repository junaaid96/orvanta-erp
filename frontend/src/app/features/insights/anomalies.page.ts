import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiApi } from '../../core/api/ai.api';
import { InsightsApi } from '../../core/api/insights.api';
import { AiInsight } from '../../shared/ui/ai-insight';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-anomalies-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, EmptyState, MoneyPipe, HumanizePipe, AiInsight, RouterLink],
  template: `
    <app-page-header eyebrow="Insights" title="Anomaly radar" subtitle="Statistical checks over expenses and manual journal entries: z-score outliers, likely duplicates, weekend postings and suspicious round amounts.">
      <div class="inline-flex rounded-xl border border-line bg-surface p-1">
        @for (d of windows; track d) {
          <button type="button" class="px-3 h-8 rounded-lg text-sm font-medium" [class]="days() === d ? 'bg-ink text-bg' : 'text-muted'" (click)="days.set(d)">{{ d }}d</button>
        }
      </div>
    </app-page-header>
    <div class="grid xl:grid-cols-[1fr_380px] gap-4">
      <div class="space-y-3">
        @if (report.hasValue()) {
          <p class="text-sm text-muted">Scanned {{ report.value().expensesScanned }} expenses and {{ report.value().journalEntriesScanned }} manual entries.</p>
          @for (a of report.value().anomalies; track a.reference + a.kind) {
            <div class="card p-4 flex gap-4 items-start">
              <div class="size-10 rounded-xl grid place-items-center shrink-0" [class]="a.severity === 'HIGH' ? 'bg-neg/10 text-neg' : a.severity === 'MEDIUM' ? 'bg-amber-500/10 text-amber-600' : 'bg-surface-2 text-muted'">
                <app-icon name="radar" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-medium">{{ a.title }}</p>
                  <app-badge [value]="a.severity" />
                  <span class="text-xs text-muted">{{ a.kind | humanize }}</span>
                </div>
                <p class="text-sm text-muted mt-1">{{ a.reason }}</p>
                <p class="text-xs mt-2"><span class="font-mono">{{ a.reference }}</span> · {{ a.date }} · <span class="font-semibold">{{ a.amount | money }}</span> · score {{ a.score.toFixed(1) }}</p>
              </div>
              @if (a.link) {
                <a class="btn btn-ghost btn-sm" [routerLink]="a.link">Review</a>
              }
            </div>
          } @empty {
            <div class="card"><app-empty-state icon="check" title="No anomalies detected" hint="Your books look clean for this window." /></div>
          }
        } @else {
          @for (i of [1, 2, 3]; track i) {<div class="skeleton h-24"></div>}
        }
      </div>
      <app-ai-insight title="AI auditor's note" hint="Plain-language explanation of what was found and what to check first." [source]="explain" />
    </div>
  `,
})
export default class AnomaliesPage {
  private readonly api = inject(InsightsApi);
  private readonly ai = inject(AiApi);
  protected readonly windows = [30, 90, 180];
  protected readonly days = signal(90);
  protected readonly report = this.api.anomalies(() => this.days());
  protected readonly explain = () => this.ai.explainAnomalies();
}
