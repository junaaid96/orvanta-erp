import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HrApi } from '../../core/api/hr.api';
import { LEAVE_TYPES, LeaveBalance, LeaveType, LeaveView } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { ROLES } from '../../core/layout/nav';
import { ConfirmService } from '../../core/state/confirm.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { today } from '../../shared/util/format';
import { HumanizePipe } from '../../shared/util/pipes';

type View = 'mine' | 'team';
const PAGE_SIZE = 15;

@Component({
  selector: 'app-leave-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, Modal, ReactiveFormsModule, HumanizePipe],
  template: `
    <app-page-header eyebrow="People" title="Leave" subtitle="Self-service time off with yearly entitlements, overlap checks and manager approval. Unpaid leave is deducted in payroll.">
      <button type="button" class="btn btn-primary" (click)="openForm()" data-testid="request-leave"><app-icon name="plus" [size]="16" />Request leave</button>
    </app-page-header>

    @if (me.value()?.employee; as emp) {
      <section class="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5" aria-label="My leave balances">
        @for (b of me.value()!.balances; track b.type) {
          <div class="card p-4">
            <div class="flex items-center justify-between"><p class="text-xs uppercase tracking-wider text-muted">{{ b.type | humanize }}</p><app-badge [value]="b.type" [label]="b.entitlement < 0 ? 'Unlimited' : b.entitlement + ' days'" /></div>
            <p class="mt-2 font-display text-2xl font-semibold tabular-nums" [attr.data-testid]="'balance-' + b.type">{{ b.remaining ?? '∞' }} <span class="text-sm font-normal text-muted">left</span></p>
            @if (b.entitlement > 0) {
              <div class="mt-3 h-1.5 rounded-full bg-surface-2 overflow-hidden flex">
                <span class="bg-accent" [style.width.%]="pct(b.used, b)"></span>
                <span class="bg-accent/40" [style.width.%]="pct(b.pending, b)"></span>
              </div>
            }
            <p class="mt-2 text-xs text-muted">{{ b.used }} used · {{ b.pending }} pending</p>
          </div>
        }
      </section>
    } @else if (!me.isLoading()) {
      <div class="card p-4 mb-5 text-sm text-muted flex items-center gap-2"><app-icon name="info" [size]="16" />Your login is not linked to an employee record, so personal balances aren't shown.</div>
    }

    <div class="card">
      <div class="flex flex-wrap items-center gap-2 p-4 border-b border-line">
        <div class="inline-flex rounded-xl bg-surface-2 p-1" role="tablist">
          <button type="button" role="tab" class="px-3 py-1.5 rounded-lg text-sm" [class.bg-surface]="view() === 'mine'" [class.shadow-sm]="view() === 'mine'" [attr.aria-selected]="view() === 'mine'" (click)="setView('mine')">My requests</button>
          @if (isManager()) {
            <button type="button" role="tab" class="px-3 py-1.5 rounded-lg text-sm" [class.bg-surface]="view() === 'team'" [class.shadow-sm]="view() === 'team'" [attr.aria-selected]="view() === 'team'" (click)="setView('team')" data-testid="team-tab">
              Team @if (pendingCount()) {<span class="ml-1 chip">{{ pendingCount() }} pending</span>}
            </button>
          }
        </div>
        <select class="input !w-auto ml-auto" [value]="status()" (change)="status.set($any($event.target).value); page.set(0)" aria-label="Status filter">
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table" data-testid="leave-table">
            <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th class="num">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
            <tbody>
              @for (l of rows(); track l.id) {
                <tr>
                  <td><p class="font-medium">{{ l.employeeName }}</p><p class="text-xs text-muted">{{ l.departmentName }}</p></td>
                  <td><app-badge [value]="l.leaveType" /></td>
                  <td class="whitespace-nowrap">{{ l.startDate }} → {{ l.endDate }}</td>
                  <td class="num">{{ l.days }}</td>
                  <td class="max-w-xs truncate text-muted">{{ l.reason }}</td>
                  <td><app-badge [value]="l.status" />@if (l.decidedBy) {<span class="block text-xs text-muted mt-0.5">by {{ l.decidedBy }}</span>}</td>
                  <td class="text-right whitespace-nowrap">
                    @if (canDecide(l)) {
                      <button type="button" class="btn btn-sm btn-primary" (click)="decide(l, 'approve')" [attr.data-testid]="'approve-' + l.id"><app-icon name="check" [size]="14" />Approve</button>
                      <button type="button" class="btn btn-sm btn-ghost ml-1" (click)="decide(l, 'reject')"><app-icon name="x" [size]="14" />Reject</button>
                    } @else if (canCancel(l)) {
                      <button type="button" class="btn btn-sm btn-ghost" (click)="decide(l, 'cancel')">Cancel</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="pageSize" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (leave.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="clock" title="No leave requests" hint="Requests you make will appear here." />
      }
    </div>

    @if (open()) {
      <app-modal title="Request leave" (closed)="open.set(false)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid grid-cols-2 gap-4" data-testid="leave-form">
          @if (isManager()) {
            <div class="col-span-2">
              <label class="label" for="l-emp">Employee</label>
              <select id="l-emp" class="input" formControlName="employeeId">
                <option [ngValue]="null">Myself</option>
                @for (e of employees.value(); track e.id) {
                  <option [ngValue]="e.id">{{ e.name }} ({{ e.code }})</option>
                }
              </select>
            </div>
          }
          <div class="col-span-2">
            <label class="label" for="l-type">Type</label>
            <select id="l-type" class="input" formControlName="leaveType" data-testid="leave-type">
              @for (t of types; track t) {
                <option [value]="t">{{ t | humanize }}</option>
              }
            </select>
          </div>
          <div><label class="label" for="l-from">From</label><input id="l-from" type="date" class="input" formControlName="startDate" data-testid="leave-from" /></div>
          <div><label class="label" for="l-to">To</label><input id="l-to" type="date" class="input" formControlName="endDate" data-testid="leave-to" /></div>
          <p class="col-span-2 text-sm text-muted" data-testid="leave-days">{{ requestedDays() }} calendar day(s)</p>
          <div class="col-span-2"><label class="label" for="l-reason">Reason</label><input id="l-reason" class="input" formControlName="reason" /></div>
          <div class="col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="open.set(false)">Cancel</button><button class="btn btn-primary" type="submit" data-testid="submit-leave">Submit request</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class LeavePage {
  private readonly api = inject(HrApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly types = LEAVE_TYPES;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly todayIso = today();
  protected readonly isManager = computed(() => this.auth.hasAnyRole(ROLES.ADMINS));
  protected readonly view = signal<View>(this.auth.hasAnyRole(ROLES.ADMINS) ? 'team' : 'mine');
  protected readonly status = signal(this.auth.hasAnyRole(ROLES.ADMINS) ? 'PENDING' : '');
  protected readonly page = signal(0);
  protected readonly open = signal(false);

  protected readonly me = this.api.me();
  protected readonly employees = this.api.employeeOptions();
  protected readonly leave = this.api.leave(() => ({ mine: this.view() === 'mine', status: this.status(), page: this.page(), size: PAGE_SIZE }));
  private readonly pending = this.api.leave(() => ({ mine: false, status: 'PENDING', size: 1 }));
  protected readonly pendingCount = computed(() => (this.isManager() && this.pending.hasValue() ? this.pending.value().totalElements : 0));
  protected readonly rows = computed(() => (this.leave.hasValue() ? this.leave.value().content : []));
  protected readonly total = computed(() => (this.leave.hasValue() ? this.leave.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.leave.hasValue() ? this.leave.value().totalPages : 0));

  protected readonly form = new FormGroup({
    employeeId: new FormControl<number | null>(null),
    leaveType: new FormControl<LeaveType>('ANNUAL', { nonNullable: true }),
    startDate: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    endDate: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl<string | null>(null),
  });
  private readonly range = signal({ start: today(), end: today() });
  protected readonly requestedDays = computed(() => {
    const { start, end } = this.range();
    const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
    return Number.isFinite(days) && days > 0 ? days : 0;
  });

  constructor() {
    this.form.valueChanges.subscribe((v) => this.range.set({ start: v.startDate ?? '', end: v.endDate ?? '' }));
  }

  protected pct(days: number, b: LeaveBalance): number {
    return b.entitlement > 0 ? Math.min(100, (days / b.entitlement) * 100) : 0;
  }

  protected canDecide(l: LeaveView): boolean {
    return l.status === 'PENDING' && this.isManager() && this.view() === 'team';
  }

  protected canCancel(l: LeaveView): boolean {
    return l.status === 'PENDING' || (l.status === 'APPROVED' && l.startDate > this.todayIso);
  }

  protected setView(v: View): void {
    this.view.set(v);
    this.status.set(v === 'team' ? 'PENDING' : '');
    this.page.set(0);
  }

  protected openForm(): void {
    this.form.reset({ employeeId: null, leaveType: 'ANNUAL', startDate: today(), endDate: today(), reason: null });
    this.open.set(true);
  }

  protected save(): void {
    if (this.requestedDays() < 1) {
      this.toast.error('The end date must be on or after the start date.');
      return;
    }
    this.api.requestLeave(this.form.getRawValue()).subscribe((l) => {
      this.toast.success(`Requested ${l.days} day(s) of ${l.leaveType.toLowerCase()} leave`);
      this.open.set(false);
      this.refresh();
    });
  }

  protected async decide(l: LeaveView, action: 'approve' | 'reject' | 'cancel'): Promise<void> {
    if (action !== 'approve') {
      const ok = await this.confirm.ask({
        title: action === 'reject' ? 'Reject leave?' : 'Cancel leave?',
        message: `${l.employeeName}: ${l.days} day(s) from ${l.startDate}.`,
        confirmLabel: action === 'reject' ? 'Reject' : 'Cancel request',
        danger: true,
      });
      if (ok === null) return;
    }
    this.api.decideLeave(l.id, action).subscribe((r) => {
      this.toast.success(`Leave ${r.status.toLowerCase()}`);
      this.refresh();
    });
  }

  private refresh(): void {
    this.leave.reload();
    this.pending.reload();
    this.me.reload();
  }
}
