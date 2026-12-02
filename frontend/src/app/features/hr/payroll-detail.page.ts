import { ChangeDetectionStrategy, Component, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DownloadService } from '../../core/api/download.service';
import { HrApi } from '../../core/api/hr.api';
import { PayslipView } from '../../core/api/models';
import { ConfirmService } from '../../core/state/confirm.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';
import { today } from '../../shared/util/format';
import { MoneyPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-payroll-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Modal, RouterLink, MoneyPipe, Timeline],
  template: `
    @if (detail.value(); as v) {
      <app-page-header eyebrow="Payroll" [title]="'Payroll ' + v.run.period" [subtitle]="v.run.number + ' · ' + v.run.employees + ' employees · created by ' + v.run.createdBy">
        <a routerLink="/hr/payroll" class="btn btn-ghost">Back</a>
        <button type="button" class="btn btn-ghost" (click)="download.save('/hr/payroll/' + v.run.id + '/export', 'payroll-' + v.run.period + '.csv')"><app-icon name="download" [size]="16" />CSV</button>
        @if (isDraft()) {
          <button type="button" class="btn btn-ghost" (click)="recalculate()" [disabled]="busy()"><app-icon name="refresh" [size]="16" />Recalculate</button>
          <button type="button" class="btn btn-danger" (click)="discard()" [disabled]="busy()">Discard</button>
          <button type="button" class="btn btn-primary" (click)="postOpen.set(true)" [disabled]="busy()" data-testid="post-payroll"><app-icon name="check" [size]="16" />Post to ledger</button>
        }
      </app-page-header>

      <div class="grid gap-3 grid-cols-2 lg:grid-cols-5 mb-5">
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Status</p><p class="mt-2"><app-badge [value]="v.run.status" /></p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Gross</p><p class="mt-1 font-display text-xl font-semibold tabular-nums">{{ v.run.gross | money }}</p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Withholdings</p><p class="mt-1 font-display text-xl font-semibold tabular-nums">{{ totals().withholdings | money }}</p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Unpaid leave</p><p class="mt-1 font-display text-xl font-semibold tabular-nums">{{ totals().unpaid | money }}</p></div>
        <div class="card p-4 ai-glow"><p class="text-xs uppercase tracking-wider text-muted">Net pay</p><p class="mt-1 font-display text-xl font-semibold tabular-nums" data-testid="payroll-net">{{ v.run.net | money }}</p></div>
      </div>
      @if (v.run.journalEntryId) {
        <div class="card p-4 mb-5 flex flex-wrap items-center gap-3 text-sm">
          <app-icon name="book" [size]="16" class="text-accent" />
          <span>Posted on {{ v.run.payDate }} by {{ v.run.postedBy }}: Dr Salaries expense, Cr Withholdings payable, Cr Bank.</span>
          <a class="btn btn-sm btn-ghost ml-auto" [routerLink]="['/accounting/journal', v.run.journalEntryId]" data-testid="payroll-journal">View journal entry</a>
        </div>
      }

      <div class="grid gap-5 xl:grid-cols-[1fr_20rem]">
        <div class="card min-w-0">
          <div class="table-wrap">
            <table class="table" data-testid="payslips-table">
              <thead><tr><th>Employee</th><th class="num">Basic</th><th class="num">Housing</th><th class="num">Other</th><th class="num">Gross</th><th class="num">Unpaid</th><th class="num">Tax</th><th class="num">PF</th><th class="num">Net</th></tr></thead>
              <tbody>
                @for (p of v.payslips; track p.id) {
                  <tr class="row-link" (click)="slip.set(p)">
                    <td><p class="font-medium">{{ p.employeeName }}</p><p class="text-xs text-muted">{{ p.departmentName }} · <span class="font-mono">{{ p.employeeCode }}</span></p></td>
                    <td class="num">{{ p.basic | money: false }}</td>
                    <td class="num">{{ p.housing | money: false }}</td>
                    <td class="num">{{ p.otherAllowances | money: false }}</td>
                    <td class="num font-medium">{{ p.gross | money: false }}</td>
                    <td class="num" [class.text-neg]="p.unpaidLeaveDays > 0">@if (p.unpaidLeaveDays) {−{{ p.unpaidDeduction | money: false }} <span class="text-xs">({{ p.unpaidLeaveDays }}d)</span>} @else {—}</td>
                    <td class="num">{{ p.incomeTax | money: false }}</td>
                    <td class="num">{{ p.providentFund | money: false }}</td>
                    <td class="num font-semibold">{{ p.net | money }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
        <aside class="card p-4 h-fit">
          <h2 class="font-display font-semibold mb-3">Timeline</h2>
          <app-timeline entityType="PayrollRun" [entityId]="v.run.id" [version]="v.run.status" />
        </aside>
      </div>

      @if (postOpen()) {
        <app-modal title="Post payroll" (closed)="postOpen.set(false)">
          <p class="text-sm text-muted mb-4">This posts one balanced journal entry and locks the run. Net pay of <strong class="text-ink">{{ v.run.net | money }}</strong> is paid from the bank account.</p>
          <label class="label" for="pay-date">Pay date</label>
          <input id="pay-date" type="date" class="input" [max]="todayIso" [value]="payDate()" (input)="payDate.set($any($event.target).value)" />
          <div class="flex justify-end gap-2 mt-5"><button type="button" class="btn btn-ghost" (click)="postOpen.set(false)">Cancel</button><button type="button" class="btn btn-primary" (click)="post()" data-testid="confirm-post-payroll">Post</button></div>
        </app-modal>
      }
      @if (slip(); as p) {
        <app-modal [title]="'Payslip · ' + p.employeeName" (closed)="slip.set(null)">
          <dl class="stat-row-list text-sm space-y-2" data-testid="payslip">
            <div class="flex justify-between"><dt class="text-muted">Period</dt><dd>{{ v.run.period }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Basic (60%)</dt><dd class="num">{{ p.basic | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Housing (30%)</dt><dd class="num">{{ p.housing | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Other allowances (10%)</dt><dd class="num">{{ p.otherAllowances | money }}</dd></div>
            <div class="flex justify-between font-medium border-t border-line pt-2"><dt>Gross</dt><dd class="num">{{ p.gross | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Unpaid leave ({{ p.unpaidLeaveDays }} d)</dt><dd class="num text-neg">−{{ p.unpaidDeduction | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Income tax</dt><dd class="num text-neg">−{{ p.incomeTax | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Provident fund (5% of basic)</dt><dd class="num text-neg">−{{ p.providentFund | money }}</dd></div>
            <div class="flex justify-between font-display text-lg font-semibold border-t border-line pt-2"><dt>Net pay</dt><dd class="num">{{ p.net | money }}</dd></div>
          </dl>
        </app-modal>
      }
    } @else if (detail.isLoading()) {
      <div class="space-y-3"><div class="skeleton h-24"></div><div class="skeleton h-64"></div></div>
    }
  `,
})
export default class PayrollDetailPage {
  readonly id = input.required({ transform: numberAttribute });
  private readonly api = inject(HrApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  protected readonly download = inject(DownloadService);
  protected readonly todayIso = today();
  protected readonly detail = this.api.payrollRun(() => this.id());
  protected readonly busy = signal(false);
  protected readonly postOpen = signal(false);
  protected readonly payDate = signal(today());
  protected readonly slip = signal<PayslipView | null>(null);
  protected readonly isDraft = computed(() => this.detail.value()?.run.status === 'DRAFT');
  protected readonly totals = computed(() => {
    const slips = this.detail.value()?.payslips ?? [];
    return {
      withholdings: slips.reduce((s, p) => s + Number(p.incomeTax) + Number(p.providentFund), 0),
      unpaid: slips.reduce((s, p) => s + Number(p.unpaidDeduction), 0),
    };
  });

  protected recalculate(): void {
    this.busy.set(true);
    this.api.recalculatePayroll(this.id()).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success('Payroll recalculated');
        this.detail.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  protected post(): void {
    this.busy.set(true);
    this.api.postPayroll(this.id(), this.payDate() || null).subscribe({
      next: (v) => {
        this.busy.set(false);
        this.postOpen.set(false);
        this.toast.success(`Payroll ${v.run.period} posted`);
        this.detail.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  protected async discard(): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Discard draft?', message: 'The draft run and its payslips will be deleted.', confirmLabel: 'Discard', danger: true });
    if (ok === null) return;
    this.api.deletePayroll(this.id()).subscribe(() => {
      this.toast.success('Draft discarded');
      void this.router.navigate(['/hr/payroll']);
    });
  }
}
