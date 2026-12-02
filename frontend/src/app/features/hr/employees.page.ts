import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HrApi } from '../../core/api/hr.api';
import { EMPLOYEE_STATUSES, EmployeeStatus, EmployeeView } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { ROLES } from '../../core/layout/nav';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { today } from '../../shared/util/format';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

const PAGE_SIZE = 15;

@Component({
  selector: 'app-employees-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, Modal, ReactiveFormsModule, MoneyPipe, HumanizePipe],
  template: `
    <app-page-header eyebrow="People" title="Employees" subtitle="Your team directory. Salaries feed payroll and the project labour cost (salary ÷ 176 h).">
      @if (canEdit()) {
        <button type="button" class="btn btn-ghost" (click)="deptOpen.set(true)" data-testid="new-department"><app-icon name="plus" [size]="16" />Department</button>
        <button type="button" class="btn btn-primary" (click)="edit(null)" data-testid="new-employee"><app-icon name="plus" [size]="16" />New employee</button>
      }
    </app-page-header>

    <div class="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-5">
      <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Headcount</p><p class="mt-1 font-display text-2xl font-semibold" data-testid="headcount">{{ headcount() }}</p></div>
      <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Monthly payroll</p><p class="mt-1 font-display text-2xl font-semibold tabular-nums">{{ monthlyCost() | money }}</p></div>
      <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">On leave today</p><p class="mt-1 font-display text-2xl font-semibold">{{ onLeave() }}</p></div>
      <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Departments</p><p class="mt-1 font-display text-2xl font-semibold">{{ departments.value().length }}</p></div>
    </div>

    <div class="grid gap-5 lg:grid-cols-[16rem_1fr]">
      <aside class="card p-2 h-fit" aria-label="Departments">
        <button type="button" class="w-full flex justify-between items-center px-3 py-2 rounded-xl text-sm hover:bg-surface-2" [class.bg-surface-2]="!departmentId()" (click)="setDept(null)">
          <span class="font-medium">All departments</span><span class="text-muted tabular-nums">{{ headcount() }}</span>
        </button>
        @for (d of departments.value(); track d.id) {
          <button type="button" class="w-full flex justify-between items-center px-3 py-2 rounded-xl text-sm hover:bg-surface-2" [class.bg-surface-2]="departmentId() === d.id" (click)="setDept(d.id)">
            <span>{{ d.name }}</span><span class="text-muted tabular-nums">{{ d.headcount }}</span>
          </button>
        }
      </aside>
      <div class="card min-w-0">
        <div class="flex flex-wrap gap-2 p-4 border-b border-line">
          <input class="input flex-1 min-w-56" placeholder="Search name, code, title or email" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search employees" />
          <select class="input !w-auto" [value]="status()" (change)="status.set($any($event.target).value); page.set(0)" aria-label="Status">
            <option value="">Any status</option>
            @for (s of statuses; track s) {
              <option [value]="s">{{ s | humanize }}</option>
            }
          </select>
        </div>
        @if (rows().length) {
          <div class="table-wrap">
            <table class="table" data-testid="employees-table">
              <thead><tr><th>Employee</th><th>Department</th><th>Hired</th><th class="num">Monthly salary</th><th>Status</th><th>Login</th><th></th></tr></thead>
              <tbody>
                @for (e of rows(); track e.id) {
                  <tr>
                    <td>
                      <div class="flex items-center gap-3">
                        <span class="size-9 rounded-full grid place-items-center bg-accent/15 text-accent text-xs font-semibold shrink-0">{{ initials(e.fullName) }}</span>
                        <div><p class="font-medium">{{ e.fullName }}</p><p class="text-xs text-muted">{{ e.jobTitle }} · <span class="font-mono">{{ e.code }}</span></p></div>
                      </div>
                    </td>
                    <td>{{ e.departmentName ?? '—' }}</td>
                    <td class="whitespace-nowrap">{{ e.hireDate }}</td>
                    <td class="num font-medium">{{ e.baseSalary | money }}</td>
                    <td>
                      <app-badge [value]="e.status" />
                      @if (e.onLeaveToday) {
                        <span class="ml-1 chip">On leave</span>
                      }
                    </td>
                    <td class="text-xs font-mono">{{ e.username ?? '' }}</td>
                    <td class="text-right">
                      @if (canEdit()) {
                        <button type="button" class="btn-icon" (click)="edit(e)" [attr.aria-label]="'Edit ' + e.fullName"><app-icon name="edit" [size]="15" /></button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-pager [page]="page()" [size]="pageSize" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
        } @else if (employees.isLoading()) {
          <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
        } @else {
          <app-empty-state icon="users" title="No employees found" />
        }
      </div>
    </div>

    @if (open()) {
      <app-modal [title]="editing() ? 'Edit ' + editing()!.fullName : 'New employee'" width="sm:max-w-2xl" (closed)="open.set(false)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid sm:grid-cols-2 gap-4" data-testid="employee-form">
          <div><label class="label" for="e-code">Code</label><input id="e-code" class="input font-mono" formControlName="code" /></div>
          <div><label class="label" for="e-name">Full name</label><input id="e-name" class="input" formControlName="fullName" data-testid="employee-name" /></div>
          <div><label class="label" for="e-title">Job title</label><input id="e-title" class="input" formControlName="jobTitle" /></div>
          <div>
            <label class="label" for="e-dept">Department</label>
            <select id="e-dept" class="input" formControlName="departmentId">
              <option [ngValue]="null">—</option>
              @for (d of departments.value(); track d.id) {
                <option [ngValue]="d.id">{{ d.name }}</option>
              }
            </select>
          </div>
          <div><label class="label" for="e-email">Email</label><input id="e-email" type="email" class="input" formControlName="email" /></div>
          <div><label class="label" for="e-phone">Phone</label><input id="e-phone" class="input" formControlName="phone" /></div>
          <div><label class="label" for="e-hire">Hire date</label><input id="e-hire" type="date" class="input" formControlName="hireDate" /></div>
          <div><label class="label" for="e-sal">Monthly gross salary</label><input id="e-sal" type="number" step="100" class="input" formControlName="baseSalary" data-testid="employee-salary" /></div>
          <div>
            <label class="label" for="e-status">Status</label>
            <select id="e-status" class="input" formControlName="status">
              @for (s of statuses; track s) {
                <option [value]="s">{{ s | humanize }}</option>
              }
            </select>
          </div>
          <div><label class="label" for="e-bank">Bank account</label><input id="e-bank" class="input font-mono" formControlName="bankAccount" /></div>
          <div class="sm:col-span-2 flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="open.set(false)">Cancel</button>
            <button type="submit" class="btn btn-primary" [disabled]="saving()" data-testid="save-employee">Save</button>
          </div>
        </form>
      </app-modal>
    }
    @if (deptOpen()) {
      <app-modal title="New department" (closed)="deptOpen.set(false)">
        <form [formGroup]="deptForm" (ngSubmit)="saveDept()" class="grid gap-4">
          <div><label class="label" for="d-code">Code</label><input id="d-code" class="input font-mono" formControlName="code" /></div>
          <div><label class="label" for="d-name">Name</label><input id="d-name" class="input" formControlName="name" /></div>
          <div class="flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="deptOpen.set(false)">Cancel</button><button type="submit" class="btn btn-primary">Create</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class EmployeesPage {
  private readonly api = inject(HrApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(ROLES.ADMINS));
  protected readonly statuses = EMPLOYEE_STATUSES;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly departmentId = signal<number | null>(null);
  protected readonly page = signal(0);
  protected readonly open = signal(false);
  protected readonly deptOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly editing = signal<EmployeeView | null>(null);
  private readonly search = debounced(this.q);

  protected readonly departments = this.api.departments();
  protected readonly employees = this.api.employees(() => ({
    q: this.search(),
    status: this.status(),
    departmentId: this.departmentId(),
    page: this.page(),
    size: PAGE_SIZE,
  }));
  /** Unfiltered list for the header stats (headcount is small, one request). */
  private readonly everyone = this.api.employees(() => ({ size: 200 }));

  protected readonly rows = computed(() => (this.employees.hasValue() ? this.employees.value().content : []));
  protected readonly total = computed(() => (this.employees.hasValue() ? this.employees.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.employees.hasValue() ? this.employees.value().totalPages : 0));
  private readonly active = computed(() => (this.everyone.hasValue() ? this.everyone.value().content.filter((e) => e.status !== 'TERMINATED') : []));
  protected readonly headcount = computed(() => this.active().length);
  protected readonly monthlyCost = computed(() => this.active().reduce((sum, e) => sum + Number(e.baseSalary), 0));
  protected readonly onLeave = computed(() => this.active().filter((e) => e.onLeaveToday).length);

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20)] }),
    fullName: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    email: new FormControl<string | null>(null, [Validators.email]),
    phone: new FormControl<string | null>(null),
    departmentId: new FormControl<number | null>(null),
    jobTitle: new FormControl<string | null>(null),
    hireDate: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    baseSalary: new FormControl(30000, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    status: new FormControl<EmployeeStatus>('ACTIVE', { nonNullable: true }),
    bankAccount: new FormControl<string | null>(null),
  });
  protected readonly deptForm = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected initials(name: string): string {
    return name
      .split(' ')
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();
  }

  protected setDept(id: number | null): void {
    this.departmentId.set(id);
    this.page.set(0);
  }

  protected edit(e: EmployeeView | null): void {
    this.editing.set(e);
    const next = `EMP-${String((this.everyone.hasValue() ? this.everyone.value().totalElements : 0) + 1).padStart(3, '0')}`;
    this.form.reset(
      e
        ? {
            code: e.code,
            fullName: e.fullName,
            email: e.email,
            phone: e.phone,
            departmentId: e.departmentId,
            jobTitle: e.jobTitle,
            hireDate: e.hireDate,
            baseSalary: Number(e.baseSalary),
            status: e.status,
            bankAccount: e.bankAccount,
          }
        : { code: next, fullName: '', email: null, phone: null, departmentId: this.departmentId(), jobTitle: null, hireDate: today(), baseSalary: 30000, status: 'PROBATION', bankAccount: null },
    );
    this.open.set(true);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Code, name, hire date and a valid salary are required.');
      return;
    }
    this.saving.set(true);
    this.api.saveEmployee(this.form.getRawValue(), this.editing()?.id).subscribe({
      next: (e) => {
        this.toast.success(`${e.fullName} saved`);
        this.open.set(false);
        this.saving.set(false);
        this.employees.reload();
        this.everyone.reload();
        this.departments.reload();
      },
      error: () => this.saving.set(false),
    });
  }

  protected saveDept(): void {
    if (this.deptForm.invalid) {
      this.toast.error('Code and name are required.');
      return;
    }
    this.api.createDepartment(this.deptForm.getRawValue()).subscribe((d) => {
      this.toast.success(`Department ${d.name} created`);
      this.deptForm.reset();
      this.deptOpen.set(false);
      this.departments.reload();
    });
  }
}
