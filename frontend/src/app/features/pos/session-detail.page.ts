import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PosApi } from '../../core/api/pos.api';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';
import { PosSessionReportView } from './pos-session-report';

@Component({
  selector: 'app-pos-session-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, PosSessionReportView, Icon, RouterLink, Timeline],
  template: `
    @if (report.value(); as r) {
      <app-page-header eyebrow="Point of sale · Session" [title]="r.session.number + ' · ' + r.kind + ' report'" [subtitle]="r.session.outletName + ' · ' + r.session.registerCode + ' · ' + r.session.cashierName" />
      <div class="grid lg:grid-cols-[340px_1fr] gap-4 items-start">
        <div class="space-y-3">
          <app-pos-session-report [report]="r" />
          <div class="flex justify-center"><button type="button" class="btn btn-ghost" (click)="print()"><app-icon name="download" [size]="15" />Print</button></div>
        </div>
        <div class="space-y-4">
          <div class="card p-5">
            <p class="font-display text-lg font-semibold mb-3">Activity</p>
            <app-timeline entityType="PosSession" [entityId]="r.session.id" />
          </div>
          <a [routerLink]="['/pos/sales']" class="btn btn-ghost">Receipts →</a>
          <a routerLink="/pos/sessions" class="btn btn-ghost">← All sessions</a>
        </div>
      </div>
    } @else if (report.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class PosSessionDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(PosApi);
  protected readonly report = this.api.sessionReport(() => Number(this.id()));

  protected print(): void {
    window.print();
  }
}
