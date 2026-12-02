import { ChangeDetectionStrategy, Component, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HrApi } from '../../core/api/hr.api';
import { TASK_PRIORITIES, TASK_STATUSES, TaskPriority, TaskStatus, TaskView, TimesheetView } from '../../core/api/models';
import { ProjectsApi } from '../../core/api/projects.api';
import { AuthService } from '../../core/auth/auth.service';
import { ROLES } from '../../core/layout/nav';
import { ConfirmService } from '../../core/state/confirm.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { ChartView } from '../../shared/ui/chart';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { Timeline } from '../../shared/ui/timeline';
import { today } from '../../shared/util/format';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { KanbanBoard, TaskMove } from './kanban-board';
import { ProjectForm } from './project-form';

type Tab = 'board' | 'time' | 'costs' | 'activity';
const TABS: { id: Tab; label: string }[] = [
  { id: 'board', label: 'Board' },
  { id: 'time', label: 'Timesheets' },
  { id: 'costs', label: 'Costs' },
  { id: 'activity', label: 'Activity' },
];

@Component({
  selector: 'app-project-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Modal, Pager, EmptyState, RouterLink, ReactiveFormsModule, MoneyPipe, HumanizePipe, ChartView, Timeline, KanbanBoard, ProjectForm],
  template: `
    @if (detail.value(); as d) {
      <app-page-header [eyebrow]="'Project · ' + d.summary.code" [title]="d.summary.name" [subtitle]="d.description ?? ''">
        <a routerLink="/projects" class="btn btn-ghost">Back</a>
        @if (!closed()) {
          <button type="button" class="btn btn-ghost" (click)="openTime()" data-testid="log-time"><app-icon name="clock" [size]="16" />Log time</button>
        }
        @if (canEdit()) {
          <button type="button" class="btn btn-primary" (click)="editOpen.set(true)" data-testid="edit-project"><app-icon name="edit" [size]="16" />Edit</button>
        }
      </app-page-header>

      <div class="grid gap-3 grid-cols-2 lg:grid-cols-6 mb-5">
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Status</p><p class="mt-2 flex flex-wrap gap-1"><app-badge [value]="d.summary.status" /><app-badge [value]="d.summary.health" /></p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Budget</p><p class="mt-1 font-display text-xl font-semibold tabular-nums">{{ d.summary.budget | money }}</p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Actual cost</p><p class="mt-1 font-display text-xl font-semibold tabular-nums" [class.text-neg]="d.summary.budgetUsedPct > 100" data-testid="actual-cost">{{ d.summary.actualCost | money }}</p><p class="text-xs text-muted">{{ d.summary.budgetUsedPct }}% of budget</p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Remaining</p><p class="mt-1 font-display text-xl font-semibold tabular-nums" [class.text-neg]="remaining() < 0">{{ remaining() | money }}</p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Hours</p><p class="mt-1 font-display text-xl font-semibold tabular-nums" data-testid="hours">{{ d.summary.hours }}</p></div>
        <div class="card p-4"><p class="text-xs uppercase tracking-wider text-muted">Progress</p><p class="mt-1 font-display text-xl font-semibold tabular-nums">{{ d.summary.progressPct }}%</p><p class="text-xs text-muted">{{ d.summary.tasksDone }}/{{ d.summary.tasksTotal }} tasks</p></div>
      </div>

      <div class="inline-flex rounded-xl bg-surface-2 p-1 mb-4" role="tablist">
        @for (t of tabs; track t.id) {
          <button type="button" role="tab" class="px-3 py-1.5 rounded-lg text-sm" [class.bg-surface]="tab() === t.id" [class.shadow-sm]="tab() === t.id" [attr.aria-selected]="tab() === t.id" (click)="tab.set(t.id)" [attr.data-testid]="'tab-' + t.id">{{ t.label }}</button>
        }
      </div>

      @switch (tab()) {
        @case ('board') {
          <app-kanban-board [tasks]="d.tasks" [editable]="canEdit()" (move)="move($event)" (add)="openTask(null, $event)" (open)="openTask($event, $event.status)" />
        }
        @case ('time') {
          <div class="card">
            @if (timeRows().length) {
              <div class="table-wrap">
                <table class="table" data-testid="timesheets-table">
                  <thead><tr><th>Date</th><th>Employee</th><th>Task</th><th>Note</th><th class="num">Hours</th><th></th></tr></thead>
                  <tbody>
                    @for (t of timeRows(); track t.id) {
                      <tr>
                        <td class="whitespace-nowrap">{{ t.workDate }}</td>
                        <td class="font-medium">{{ t.employeeName }}</td>
                        <td class="text-muted">{{ t.taskTitle ?? '—' }}</td>
                        <td class="text-muted max-w-xs truncate">{{ t.note }}</td>
                        <td class="num font-medium">{{ t.hours }}</td>
                        <td class="text-right">
                          @if (canDeleteTime(t)) {
                            <button type="button" class="btn-icon" (click)="deleteTime(t)" aria-label="Delete entry"><app-icon name="x" [size]="14" /></button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <app-pager [page]="timePage()" [size]="15" [total]="timeTotal()" [totalPages]="timePages()" (pageChange)="timePage.set($event)" />
            } @else {
              <app-empty-state icon="clock" title="No time logged yet" />
            }
          </div>
        }
        @case ('costs') {
          <div class="grid gap-5 lg:grid-cols-[22rem_1fr]">
            <div class="card p-4">
              <h2 class="font-display font-semibold mb-3">Cost breakdown</h2>
              <app-chart kind="doughnut" [labels]="costChart().labels" [series]="costChart().series" [height]="240" ariaLabel="Project cost breakdown" />
              <dl class="mt-4 space-y-1 text-sm">
                <div class="flex justify-between"><dt class="text-muted">Labour</dt><dd class="num">{{ d.summary.labourCost | money }}</dd></div>
                <div class="flex justify-between"><dt class="text-muted">Expenses</dt><dd class="num">{{ d.summary.expenseCost | money }}</dd></div>
              </dl>
            </div>
            <div class="card">
              <div class="p-4 border-b border-line flex items-center justify-between"><h2 class="font-display font-semibold">Tagged expenses</h2><a routerLink="/accounting/expenses" class="text-sm text-accent hover:underline">Record an expense</a></div>
              @if (d.expenses.length) {
                <div class="table-wrap">
                  <table class="table">
                    <thead><tr><th>Expense</th><th>Date</th><th>Description</th><th class="num">Amount</th></tr></thead>
                    <tbody>
                      @for (x of d.expenses; track x.id) {
                        <tr><td class="font-mono text-xs">{{ x.number }}</td><td>{{ x.date }}</td><td>{{ x.description }}</td><td class="num font-medium">{{ x.amount | money }}</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <app-empty-state icon="coins" title="No expenses tagged to this project" />
              }
            </div>
          </div>
        }
        @case ('activity') {
          <div class="card p-4"><app-timeline entityType="Project" [entityId]="d.summary.id" [version]="version()" /></div>
        }
      }

      @if (editOpen()) {
        <app-project-form [project]="d.summary" [description]="d.description" (saved)="editOpen.set(false); refresh()" (closed)="editOpen.set(false)" />
      }

      @if (taskOpen()) {
        <app-modal [title]="editingTask() ? 'Task' : 'New task'" (closed)="taskOpen.set(false)">
          <form [formGroup]="taskForm" (ngSubmit)="saveTask()" class="grid grid-cols-2 gap-4" data-testid="task-form">
            <div class="col-span-2"><label class="label" for="t-title">Title</label><input id="t-title" class="input" formControlName="title" data-testid="task-title" /></div>
            <div class="col-span-2"><label class="label" for="t-desc">Description</label><textarea id="t-desc" rows="2" class="input" formControlName="description"></textarea></div>
            <div>
              <label class="label" for="t-assignee">Assignee</label>
              <select id="t-assignee" class="input" formControlName="assigneeId">
                <option [ngValue]="null">Unassigned</option>
                @for (e of employees.value(); track e.id) {
                  <option [ngValue]="e.id">{{ e.name }}</option>
                }
              </select>
            </div>
            <div>
              <label class="label" for="t-status">Status</label>
              <select id="t-status" class="input" formControlName="status">
                @for (s of taskStatuses; track s) {
                  <option [value]="s">{{ s | humanize }}</option>
                }
              </select>
            </div>
            <div>
              <label class="label" for="t-prio">Priority</label>
              <select id="t-prio" class="input" formControlName="priority">
                @for (p of priorities; track p) {
                  <option [value]="p">{{ p | humanize }}</option>
                }
              </select>
            </div>
            <div><label class="label" for="t-due">Due date</label><input id="t-due" type="date" class="input" formControlName="dueDate" /></div>
            <div><label class="label" for="t-est">Estimate (h)</label><input id="t-est" type="number" step="0.5" class="input" formControlName="estimateHours" /></div>
            <div class="col-span-2 flex justify-between gap-2">
              @if (editingTask() && canEdit()) {
                <button type="button" class="btn btn-danger" (click)="deleteTask()">Delete</button>
              } @else {
                <span></span>
              }
              <div class="flex gap-2">
                <button type="button" class="btn btn-ghost" (click)="taskOpen.set(false)">Cancel</button>
                @if (canEdit()) {
                  <button type="submit" class="btn btn-primary" data-testid="save-task">Save task</button>
                }
              </div>
            </div>
          </form>
        </app-modal>
      }

      @if (timeOpen()) {
        <app-modal title="Log time" (closed)="timeOpen.set(false)">
          <form [formGroup]="timeForm" (ngSubmit)="saveTime()" class="grid grid-cols-2 gap-4" data-testid="time-form">
            @if (canEdit()) {
              <div class="col-span-2">
                <label class="label" for="ts-emp">Employee</label>
                <select id="ts-emp" class="input" formControlName="employeeId">
                  <option [ngValue]="null">Myself</option>
                  @for (e of employees.value(); track e.id) {
                    <option [ngValue]="e.id">{{ e.name }}</option>
                  }
                </select>
              </div>
            }
            <div class="col-span-2">
              <label class="label" for="ts-task">Task</label>
              <select id="ts-task" class="input" formControlName="taskId">
                <option [ngValue]="null">General</option>
                @for (t of d.tasks; track t.id) {
                  <option [ngValue]="t.id">{{ t.title }}</option>
                }
              </select>
            </div>
            <div><label class="label" for="ts-date">Date</label><input id="ts-date" type="date" class="input" [max]="todayIso" formControlName="workDate" /></div>
            <div><label class="label" for="ts-hours">Hours</label><input id="ts-hours" type="number" step="0.25" min="0.25" max="24" class="input" formControlName="hours" data-testid="time-hours" /></div>
            <div class="col-span-2"><label class="label" for="ts-note">Note</label><input id="ts-note" class="input" formControlName="note" /></div>
            <div class="col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="timeOpen.set(false)">Cancel</button><button class="btn btn-primary" type="submit" data-testid="save-time">Log time</button></div>
          </form>
        </app-modal>
      }
    } @else if (detail.isLoading()) {
      <div class="space-y-3"><div class="skeleton h-24"></div><div class="skeleton h-80"></div></div>
    }
  `,
})
export default class ProjectDetailPage {
  readonly id = input.required({ transform: numberAttribute });
  private readonly api = inject(ProjectsApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly employees = inject(HrApi).employeeOptions();
  protected readonly tabs = TABS;
  protected readonly taskStatuses = TASK_STATUSES;
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly todayIso = today();
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(ROLES.ADMINS));
  protected readonly tab = signal<Tab>('board');
  protected readonly editOpen = signal(false);
  protected readonly taskOpen = signal(false);
  protected readonly timeOpen = signal(false);
  protected readonly editingTask = signal<TaskView | null>(null);
  protected readonly timePage = signal(0);
  protected readonly version = signal(0);

  protected readonly detail = this.api.project(() => this.id());
  protected readonly timesheets = this.api.timesheets(
    () => this.id(),
    () => ({ page: this.timePage(), size: 15 }),
  );
  protected readonly timeRows = computed(() => (this.timesheets.hasValue() ? this.timesheets.value().content : []));
  protected readonly timeTotal = computed(() => (this.timesheets.hasValue() ? this.timesheets.value().totalElements : 0));
  protected readonly timePages = computed(() => (this.timesheets.hasValue() ? this.timesheets.value().totalPages : 0));
  protected readonly closed = computed(() => ['COMPLETED', 'CANCELLED'].includes(this.detail.value()?.summary.status ?? ''));
  protected readonly remaining = computed(() => {
    const s = this.detail.value()?.summary;
    return s ? Number(s.budget) - Number(s.actualCost) : 0;
  });
  protected readonly costChart = computed(() => {
    const s = this.detail.value()?.summary;
    const labour = Number(s?.labourCost ?? 0);
    const expenses = Number(s?.expenseCost ?? 0);
    const left = Math.max(0, this.remaining());
    return { labels: ['Labour', 'Expenses', 'Remaining'], series: [{ label: 'Cost', data: [labour, expenses, left] }] };
  });

  protected readonly taskForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    description: new FormControl<string | null>(null),
    assigneeId: new FormControl<number | null>(null),
    status: new FormControl<TaskStatus>('TODO', { nonNullable: true }),
    priority: new FormControl<TaskPriority>('MEDIUM', { nonNullable: true }),
    dueDate: new FormControl<string | null>(null),
    estimateHours: new FormControl<number | null>(null),
  });
  protected readonly timeForm = new FormGroup({
    employeeId: new FormControl<number | null>(null),
    taskId: new FormControl<number | null>(null),
    workDate: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    hours: new FormControl(2, { nonNullable: true, validators: [Validators.required, Validators.min(0.25), Validators.max(24)] }),
    note: new FormControl<string | null>(null),
  });

  protected refresh(): void {
    this.detail.reload();
    this.timesheets.reload();
    this.version.update((v) => v + 1);
  }

  protected canDeleteTime(t: TimesheetView): boolean {
    return this.canEdit() || t.createdBy === this.auth.user()?.username;
  }

  protected move({ task, status }: TaskMove): void {
    this.api.moveTask(task.id, status).subscribe(() => {
      this.toast.success(`"${task.title}" → ${status.replace('_', ' ').toLowerCase()}`);
      this.refresh();
    });
  }

  protected openTask(task: TaskView | null, status: TaskStatus): void {
    this.editingTask.set(task);
    this.taskForm.reset(
      task
        ? { title: task.title, description: task.description, assigneeId: task.assigneeId, status: task.status, priority: task.priority, dueDate: task.dueDate, estimateHours: task.estimateHours }
        : { title: '', description: null, assigneeId: null, status, priority: 'MEDIUM', dueDate: null, estimateHours: null },
    );
    this.taskOpen.set(true);
  }

  protected saveTask(): void {
    if (this.taskForm.invalid) {
      this.toast.error('A task title is required.');
      return;
    }
    const v = this.taskForm.getRawValue();
    const req = { ...v, dueDate: v.dueDate || null };
    const task = this.editingTask();
    const call = task ? this.api.updateTask(task.id, req) : this.api.addTask(this.id(), req);
    call.subscribe((t) => {
      this.toast.success(`Task "${t.title}" saved`);
      this.taskOpen.set(false);
      this.refresh();
    });
  }

  protected async deleteTask(): Promise<void> {
    const task = this.editingTask();
    if (!task) return;
    const ok = await this.confirm.ask({ title: 'Delete task?', message: `"${task.title}" will be removed.`, confirmLabel: 'Delete', danger: true });
    if (ok === null) return;
    this.api.deleteTask(task.id).subscribe(() => {
      this.toast.success('Task deleted');
      this.taskOpen.set(false);
      this.refresh();
    });
  }

  protected openTime(): void {
    this.timeForm.reset({ employeeId: null, taskId: null, workDate: today(), hours: 2, note: null });
    this.timeOpen.set(true);
  }

  protected saveTime(): void {
    if (this.timeForm.invalid) {
      this.toast.error('Enter between 0.25 and 24 hours.');
      return;
    }
    this.api.logTime(this.id(), this.timeForm.getRawValue()).subscribe((t) => {
      this.toast.success(`Logged ${t.hours} h for ${t.employeeName}`);
      this.timeOpen.set(false);
      this.refresh();
    });
  }

  protected async deleteTime(t: TimesheetView): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Delete time entry?', message: `${t.hours} h by ${t.employeeName} on ${t.workDate}.`, confirmLabel: 'Delete', danger: true });
    if (ok === null) return;
    this.api.deleteTimesheet(t.id).subscribe(() => {
      this.toast.success('Time entry deleted');
      this.refresh();
    });
  }
}
