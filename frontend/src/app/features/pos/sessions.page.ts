import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PosApi } from '../../core/api/pos.api';
import { PosSessionStatus } from '../../core/api/models';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { TakaPipe } from '../../shared/util/pipes';

/** Shift history with the cash reconciliation of every till. */
@Component({
  selector: 'app-pos-sessions-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Pager, EmptyState, Badge, TakaPipe, DatePipe],
  template: `
    <app-page-header eyebrow="Point of sale" title="Register sessions" subtitle="Each shift opens with a float and closes with a counted drawer. Over / short posts to the ledger automatically." />
    <div class="card">
      <div class="p-4 border-b border-line flex flex-wrap gap-2">
        <select class="input w-44" [value]="registerId() ?? ''" (change)="registerId.set($any($event.target).value ? +$any($event.target).value : null); page.set(0)" aria-label="Register">
          <option value="">All registers</option>
          @for (r of registers(); track r.id) {
            <option [value]="r.id">{{ r.code }} · {{ r.outletName }}</option>
          }
        </select>
        <select class="input w-36" [value]="status() ?? ''" (change)="status.set($any($event.target).value || null); page.set(0)" aria-label="Status">
          <option value="">Any status</option>
          <option value="OPEN">Open</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table" data-testid="sessions-table">
            <thead><tr><th>Session</th><th>Till</th><th>Cashier</th><th>Opened</th><th>Closed</th><th class="num">Sales</th><th class="num">Takings</th><th class="num">Expected cash</th><th class="num">Over / short</th><th>Status</th></tr></thead>
            <tbody>
              @for (s of rows(); track s.id) {
                <tr class="row-link" (click)="open(s.id)">
                  <td class="font-mono text-xs font-medium">{{ s.number }}</td>
                  <td class="font-mono text-xs">{{ s.registerCode }}</td>
                  <td>{{ s.cashierName }}</td>
                  <td class="whitespace-nowrap">{{ s.openedAt | date: 'dd MMM HH:mm' }}</td>
                  <td class="whitespace-nowrap">{{ s.closedAt ? (s.closedAt | date: 'dd MMM HH:mm') : '—' }}</td>
                  <td class="num">{{ s.salesCount }}</td>
                  <td class="num">{{ s.salesTotal | taka }}</td>
                  <td class="num">{{ s.expectedCash | taka }}</td>
                  <td class="num" [class.text-neg]="(s.overShort ?? 0) < 0" [class.text-pos]="(s.overShort ?? 0) > 0">{{ s.overShort === null || s.overShort === undefined ? '—' : (s.overShort | taka) }}</td>
                  <td><app-badge [value]="s.status" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (sessions.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="wallet" title="No sessions yet" />
      }
    </div>
  `,
})
export default class PosSessionsPage {
  private readonly api = inject(PosApi);
  private readonly router = inject(Router);
  protected readonly registerId = signal<number | null>(null);
  protected readonly status = signal<PosSessionStatus | null>(null);
  protected readonly page = signal(0);
  private readonly outlets = this.api.outlets();
  protected readonly registers = computed(() => this.outlets.value().flatMap((o) => o.registers));
  protected readonly sessions = this.api.sessions(() => ({ registerId: this.registerId(), status: this.status(), page: this.page(), size: 20 }));
  protected readonly rows = computed(() => (this.sessions.hasValue() ? this.sessions.value().content : []));
  protected readonly total = computed(() => (this.sessions.hasValue() ? this.sessions.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.sessions.hasValue() ? this.sessions.value().totalPages : 0));

  protected open(id: number): void {
    void this.router.navigate(['/pos/sessions', id]);
  }
}
