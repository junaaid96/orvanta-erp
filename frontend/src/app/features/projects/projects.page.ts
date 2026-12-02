import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PROJECT_STATUSES, ProjectSummary } from '../../core/api/models';
import { ProjectsApi } from '../../core/api/projects.api';
import { AuthService } from '../../core/auth/auth.service';
import { ROLES } from '../../core/layout/nav';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { CompactPipe, HumanizePipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';
import { ProjectForm } from './project-form';

@Component({
  selector: 'app-projects-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, EmptyState, RouterLink, CompactPipe, HumanizePipe, ProjectForm],
  template: `
    <app-page-header eyebrow="Projects" title="Projects" subtitle="Kanban boards, timesheets and live budget-vs-actual: tagged expenses plus labour (hours × salary ÷ 176).">
      @if (canEdit()) {
        <button type="button" class="btn btn-primary" (click)="open.set(true)" data-testid="new-project"><app-icon name="plus" [size]="16" />New project</button>
      }
    </app-page-header>

    <div class="flex flex-wrap gap-2 mb-4">
      <input class="input flex-1 min-w-56" placeholder="Search projects" [value]="q()" (input)="q.set($any($event.target).value)" aria-label="Search projects" />
      <select class="input !w-auto" [value]="status()" (change)="status.set($any($event.target).value)" aria-label="Status">
        <option value="">All statuses</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ s | humanize }}</option>
        }
      </select>
    </div>

    @if (rows().length) {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="project-cards">
        @for (p of rows(); track p.id) {
          <a [routerLink]="['/projects', p.id]" class="card card-hover p-5 flex flex-col gap-4 animate-rise" [attr.data-testid]="'project-' + p.code">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-xs font-mono text-muted">{{ p.code }}</p>
                <h2 class="font-display text-lg font-semibold leading-tight truncate">{{ p.name }}</h2>
                <p class="text-xs text-muted mt-0.5 truncate">{{ p.customerName ?? 'Internal' }} · {{ p.managerName ?? 'No manager' }}</p>
              </div>
              <app-badge [value]="p.health" />
            </div>
            <div>
              <div class="flex justify-between text-xs mb-1"><span class="text-muted">Budget used</span><span class="tabular-nums font-medium" [class.text-neg]="p.budgetUsedPct > 100">{{ p.actualCost | compact }} / {{ p.budget | compact }} · {{ p.budgetUsedPct }}%</span></div>
              <div class="h-2 rounded-full bg-surface-2 overflow-hidden"><div class="h-full rounded-full" [class]="barClass(p)" [style.width.%]="clamp(p.budgetUsedPct)"></div></div>
            </div>
            <div>
              <div class="flex justify-between text-xs mb-1"><span class="text-muted">Progress</span><span class="tabular-nums font-medium">{{ p.tasksDone }}/{{ p.tasksTotal }} tasks · {{ p.progressPct }}%</span></div>
              <div class="h-2 rounded-full bg-surface-2 overflow-hidden"><div class="h-full rounded-full bg-teal" [style.width.%]="p.progressPct"></div></div>
            </div>
            <div class="flex items-center justify-between text-xs text-muted mt-auto pt-2 border-t border-line">
              <app-badge [value]="p.status" />
              <span class="tabular-nums">{{ p.hours }} h logged</span>
              <span>{{ p.endDate ? 'Due ' + p.endDate : 'No end date' }}</span>
            </div>
          </a>
        }
      </div>
    } @else if (projects.isLoading()) {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-56"></div>}</div>
    } @else {
      <app-empty-state icon="kanban" title="No projects found" />
    }

    @if (open()) {
      <app-project-form [suggestedCode]="nextCode()" (saved)="created($event)" (closed)="open.set(false)" />
    }
  `,
})
export default class ProjectsPage {
  private readonly api = inject(ProjectsApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(ROLES.ADMINS));
  protected readonly statuses = PROJECT_STATUSES;
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly open = signal(false);
  private readonly search = debounced(this.q);
  protected readonly projects = this.api.projects(() => ({ q: this.search(), status: this.status(), size: 60 }));
  protected readonly rows = computed(() => (this.projects.hasValue() ? this.projects.value().content : []));
  protected readonly nextCode = computed(() => {
    const nums = this.rows().map((p) => Number(p.code.replace(/\D/g, '')) || 0);
    return `PRJ-${(nums.length ? Math.max(...nums) : 99) + 1}`;
  });

  protected clamp(pct: number): number {
    return Math.min(100, Math.max(0, pct));
  }

  protected barClass(p: ProjectSummary): string {
    if (p.budgetUsedPct > 100) return 'bg-neg';
    if (p.health === 'AT_RISK') return 'bg-amber-500';
    return 'bg-accent';
  }

  protected created(p: ProjectSummary): void {
    this.open.set(false);
    void this.router.navigate(['/projects', p.id]);
  }
}
