import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountingApi } from '../../core/api/accounting.api';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-journal-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, RouterLink, Timeline, MoneyPipe, HumanizePipe],
  template: `
    @if (data.hasValue()) {
      @let e = data.value().entry;
      <app-page-header [eyebrow]="'Journal entry · ' + (e.sourceType | humanize)" [title]="e.number" [subtitle]="e.memo">
        <a routerLink="/accounting/journal" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Journal</a>
      </app-page-header>
      <div class="grid lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 card">
          <table class="table">
            <thead><tr><th>Account</th><th>Description</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead>
            <tbody>
              @for (l of data.value().lines; track $index) {
                <tr>
                  <td><a class="text-accent" [routerLink]="['/accounting/reports']" [queryParams]="{ tab: 'ledger', code: l.accountCode }"><span class="font-mono text-xs mr-2">{{ l.accountCode }}</span>{{ l.accountName }}</a></td>
                  <td class="text-muted">{{ l.description }}</td>
                  <td class="num">{{ l.debit > 0 ? (l.debit | money) : '' }}</td>
                  <td class="num">{{ l.credit > 0 ? (l.credit | money) : '' }}</td>
                </tr>
              }
            </tbody>
            <tfoot><tr class="font-semibold"><td colspan="2">Total</td><td class="num">{{ totals().debit | money }}</td><td class="num">{{ totals().credit | money }}</td></tr></tfoot>
          </table>
        </div>
        <div class="space-y-4">
          <div class="card p-5">
            <div class="stat-row"><span class="text-muted">Date</span><span>{{ e.entryDate }}</span></div>
            <div class="stat-row"><span class="text-muted">Source</span><span>{{ e.sourceType | humanize }}</span></div>
            <div class="stat-row"><span class="text-muted">Reference</span><span class="font-mono text-xs">{{ e.sourceRef ?? '—' }}</span></div>
            <div class="stat-row"><span class="text-muted">Posted by</span><span>{{ e.createdBy }}</span></div>
            <p class="text-xs text-muted mt-3 flex items-center gap-1"><app-icon name="lock" [size]="13" />Immutable — protected by a database trigger.</p>
          </div>
          <app-timeline entityType="JournalEntry" [entityId]="e.id" />
        </div>
      </div>
    } @else if (data.isLoading()) {
      <div class="skeleton h-80"></div>
    }
  `,
})
export default class JournalDetailPage {
  readonly id = input.required<string>();
  protected readonly data = inject(AccountingApi).entry(() => Number(this.id()));
  protected readonly totals = computed(() => {
    const lines = this.data.hasValue() ? this.data.value().lines : [];
    return { debit: lines.reduce((s, l) => s + Number(l.debit), 0), credit: lines.reduce((s, l) => s + Number(l.credit), 0) };
  });
}
