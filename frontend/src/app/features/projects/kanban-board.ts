import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TASK_STATUSES, TaskStatus, TaskView } from '../../core/api/models';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { HumanizePipe } from '../../shared/util/pipes';

export interface TaskMove {
  task: TaskView;
  status: TaskStatus;
}

const COLUMN_TONE: Record<TaskStatus, string> = {
  TODO: 'bg-slate-400',
  IN_PROGRESS: 'bg-sky-500',
  REVIEW: 'bg-violet-500',
  DONE: 'bg-emerald-500',
};

/** Presentational kanban board: native drag & drop plus keyboard-friendly move buttons. */
@Component({
  selector: 'app-kanban-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Icon, HumanizePipe],
  template: `
    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4" data-testid="kanban">
      @for (col of columns(); track col.status) {
        <section
          class="rounded-2xl bg-surface-2/60 border border-line p-3 min-h-48 transition"
          [class.ring-2]="dragOver() === col.status"
          [class.ring-accent]="dragOver() === col.status"
          (dragover)="onDragOver($event, col.status)"
          (dragleave)="dragOver.set(null)"
          (drop)="onDrop($event, col.status)"
          [attr.aria-label]="(col.status | humanize) + ' column'"
          [attr.data-testid]="'column-' + col.status"
        >
          <header class="flex items-center justify-between mb-3 px-1">
            <h3 class="flex items-center gap-2 text-sm font-semibold"><span class="size-2 rounded-full" [class]="tone(col.status)"></span>{{ col.status | humanize }}<span class="text-muted font-normal tabular-nums">{{ col.tasks.length }}</span></h3>
            @if (editable()) {
              <button type="button" class="btn-icon !size-7" (click)="add.emit(col.status)" [attr.aria-label]="'Add task to ' + (col.status | humanize)" [attr.data-testid]="'add-task-' + col.status"><app-icon name="plus" [size]="14" /></button>
            }
          </header>
          <ul class="space-y-2">
            @for (t of col.tasks; track t.id) {
              <li
                class="card p-3 cursor-grab active:cursor-grabbing animate-fade"
                draggable="true"
                (dragstart)="onDragStart($event, t)"
                (dragend)="dragging.set(null)"
                [class.opacity-50]="dragging()?.id === t.id"
                [attr.data-testid]="'task-' + t.id"
              >
                <div class="flex items-start justify-between gap-2">
                  <button type="button" class="text-left text-sm font-medium leading-snug hover:text-accent" (click)="open.emit(t)">{{ t.title }}</button>
                  <app-badge [value]="'PRIORITY_' + t.priority" [label]="t.priority | humanize" />
                </div>
                <div class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
                  <span class="truncate">{{ t.assigneeName ?? 'Unassigned' }}</span>
                  @if (t.dueDate) {
                    <span class="tabular-nums whitespace-nowrap" [class.text-neg]="t.overdue">{{ t.overdue ? 'Overdue ' : 'Due ' }}{{ t.dueDate }}</span>
                  }
                </div>
                <div class="mt-2 flex justify-end gap-1">
                  @if (prev(t.status); as p) {
                    <button type="button" class="btn-icon !size-6" (click)="move.emit({ task: t, status: p })" [attr.aria-label]="'Move to ' + (p | humanize)"><app-icon name="undo" [size]="12" /></button>
                  }
                  @if (next(t.status); as n) {
                    <button type="button" class="btn-icon !size-6" (click)="move.emit({ task: t, status: n })" [attr.aria-label]="'Move to ' + (n | humanize)" [attr.data-testid]="'advance-' + t.id"><app-icon name="arrows" [size]="12" /></button>
                  }
                </div>
              </li>
            } @empty {
              <li class="text-xs text-muted text-center py-6 border border-dashed border-line rounded-xl">Drop tasks here</li>
            }
          </ul>
        </section>
      }
    </div>
  `,
})
export class KanbanBoard {
  readonly tasks = input.required<TaskView[]>();
  readonly editable = input(false);
  readonly move = output<TaskMove>();
  readonly add = output<TaskStatus>();
  readonly open = output<TaskView>();

  protected readonly dragging = signal<TaskView | null>(null);
  protected readonly dragOver = signal<TaskStatus | null>(null);
  protected readonly columns = computed(() => TASK_STATUSES.map((status) => ({ status, tasks: this.tasks().filter((t) => t.status === status) })));

  protected tone(status: TaskStatus): string {
    return COLUMN_TONE[status];
  }

  protected next(status: TaskStatus): TaskStatus | null {
    return TASK_STATUSES[TASK_STATUSES.indexOf(status) + 1] ?? null;
  }

  protected prev(status: TaskStatus): TaskStatus | null {
    const i = TASK_STATUSES.indexOf(status);
    return i > 0 ? TASK_STATUSES[i - 1] : null;
  }

  protected onDragStart(event: DragEvent, task: TaskView): void {
    this.dragging.set(task);
    event.dataTransfer?.setData('text/plain', String(task.id));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected onDragOver(event: DragEvent, status: TaskStatus): void {
    event.preventDefault();
    this.dragOver.set(status);
  }

  protected onDrop(event: DragEvent, status: TaskStatus): void {
    event.preventDefault();
    this.dragOver.set(null);
    const task = this.dragging();
    this.dragging.set(null);
    if (task && task.status !== status) this.move.emit({ task, status });
  }
}
