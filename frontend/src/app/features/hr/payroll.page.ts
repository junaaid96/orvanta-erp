import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HrApi } from '../../core/api/hr.api';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { ChartSeries, ChartView } from '../../shared/ui/chart';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { MoneyPipe } from '../../shared/util/pipes';

function currentPeriod(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

@Component({
  selector: 'app-payroll-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, EmptyState, RouterLink, MoneyPipe, ChartView],
  template: `
    <app-page-header eyebrow="People" title="Payroll" subtitle="Generate a monthly run, review payslips (unpaid leave, tax and provident fund are computed), then post it to the ledger in one balanced journal.">
      <div class="flex items-end gap-2">
        <div>
          <label class="label" for="p-period">Period</label>
          <input id="p-period" type="month" class="input" [value]="period()" (input)="period.set($any($event.target).value)" data-testid="payroll-period" />
        </div>
        <button type="button" class="btn btn-primary" (click)="generate()" [disabled]="busy()" data-testid="generate-payroll"><app-icon name="plus" [size]="16" />Generate run</button>
      </div>
    </app-page-header>

    @if (chart().labels.length > 1) {
      <div class="card p-4 mb-5">
        <h2 class="font-display font-semibold mb-3">Payroll cost by month</h2>
        <app-chart kind="bar" [labels]="chart().labels" [series]="chart().series" [height]="220" />
      </div>
    }

    <div class="card">
      @if (runs.value().length) {
        <div class="table-wrap">
          <table class="table" data-testid="payroll-table">
            <thead><tr><th>Run</th><th>Period</th><th class="num">Employees</th><th class="num">Gross</th><th class="num">Deductions</th><th class="num">Net pay</th><th>Status</th><th>Paid</th></tr></thead>
            <tbody>
              @for (r of runs.value(); track r.id) {
                <tr class="row-link" [routerLink]="['/hr/payroll', r.id]">
                  <td class="font-mono text-xs"><a [routerLink]="['/hr/payroll', r.id]" class="hover:text-accent">{{ r.number }}</a></td>
                  <td class="font-medium">{{ r.period }}</td>
                  <td class="num">{{ r.employees }}</td>
                  <td class="num">{{ r.gross | money }}</td>
                  <td class="num text-neg">{{ r.deductions | money }}</td>
                  <td class="num font-semibold">{{ r.net | money }}</td>
                  <td><app-badge [value]="r.status" /></td>
                  <td class="whitespace-nowrap text-xs text-muted">{{ r.payDate ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (runs.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="wallet" title="No payroll runs yet" hint="Pick a period and generate your first run." />
      }
    </div>
  `,
})
export default class PayrollPage {
  private readonly api = inject(HrApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly runs = this.api.payrollRuns();
  protected readonly period = signal(currentPeriod());
  protected readonly busy = signal(false);

  protected readonly chart = computed(() => {
    const rows = [...this.runs.value()].reverse();
    const series: ChartSeries[] = [
      { label: 'Net pay', data: rows.map((r) => Number(r.net)) },
      { label: 'Deductions & withholdings', data: rows.map((r) => Number(r.deductions)), color: '#14b8a6' },
    ];
    return { labels: rows.map((r) => r.period), series };
  });

  protected generate(): void {
    if (!/^\d{4}-\d{2}$/.test(this.period())) {
      this.toast.error('Choose a period (month).');
      return;
    }
    this.busy.set(true);
    this.api.generatePayroll(this.period()).subscribe({
      next: (v) => {
        this.busy.set(false);
        this.toast.success(`Draft payroll ${v.run.period} created for ${v.run.employees} employees`);
        void this.router.navigate(['/hr/payroll', v.run.id]);
      },
      error: () => this.busy.set(false),
    });
  }
}
