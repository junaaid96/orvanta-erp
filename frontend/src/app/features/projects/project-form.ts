import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HrApi } from '../../core/api/hr.api';
import { PROJECT_STATUSES, ProjectStatus, ProjectSummary } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { ProjectsApi } from '../../core/api/projects.api';
import { ToastService } from '../../core/state/toast.service';
import { Modal } from '../../shared/ui/modal';
import { today } from '../../shared/util/format';
import { HumanizePipe } from '../../shared/util/pipes';

/** Create / edit project dialog (shared by the list and the detail page). */
@Component({
  selector: 'app-project-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, ReactiveFormsModule, HumanizePipe],
  template: `
    <app-modal [title]="project() ? 'Edit ' + project()!.name : 'New project'" width="sm:max-w-2xl" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()" class="grid sm:grid-cols-2 gap-4" data-testid="project-form">
        <div><label class="label" for="pf-code">Code</label><input id="pf-code" class="input font-mono" formControlName="code" data-testid="project-code" /></div>
        <div><label class="label" for="pf-name">Name</label><input id="pf-name" class="input" formControlName="name" data-testid="project-name" /></div>
        <div class="sm:col-span-2"><label class="label" for="pf-desc">Description</label><textarea id="pf-desc" rows="2" class="input" formControlName="description"></textarea></div>
        <div>
          <label class="label" for="pf-cust">Customer (optional)</label>
          <select id="pf-cust" class="input" formControlName="customerId">
            <option [ngValue]="null">Internal project</option>
            @for (c of customers.value()?.content ?? []; track c.id) {
              <option [ngValue]="c.id">{{ c.name }}</option>
            }
          </select>
        </div>
        <div>
          <label class="label" for="pf-mgr">Project manager</label>
          <select id="pf-mgr" class="input" formControlName="managerId">
            <option [ngValue]="null">—</option>
            @for (e of employees.value(); track e.id) {
              <option [ngValue]="e.id">{{ e.name }}</option>
            }
          </select>
        </div>
        <div><label class="label" for="pf-start">Start</label><input id="pf-start" type="date" class="input" formControlName="startDate" /></div>
        <div><label class="label" for="pf-end">End</label><input id="pf-end" type="date" class="input" formControlName="endDate" /></div>
        <div><label class="label" for="pf-budget">Budget</label><input id="pf-budget" type="number" step="1000" class="input" formControlName="budget" data-testid="project-budget" /></div>
        <div>
          <label class="label" for="pf-status">Status</label>
          <select id="pf-status" class="input" formControlName="status">
            @for (s of statuses; track s) {
              <option [value]="s">{{ s | humanize }}</option>
            }
          </select>
        </div>
        <div class="sm:col-span-2 flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()" data-testid="save-project">Save project</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class ProjectForm {
  readonly project = input<ProjectSummary | null>(null);
  readonly description = input<string | null>(null);
  readonly suggestedCode = input('PRJ-');
  readonly saved = output<ProjectSummary>();
  readonly closed = output<void>();

  private readonly api = inject(ProjectsApi);
  private readonly toast = inject(ToastService);
  protected readonly customers = inject(PartnersApi).customerOptions();
  protected readonly employees = inject(HrApi).employeeOptions();
  protected readonly statuses = PROJECT_STATUSES;
  protected readonly saving = signal(false);

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl<string | null>(null),
    customerId: new FormControl<number | null>(null),
    managerId: new FormControl<number | null>(null),
    status: new FormControl<ProjectStatus>('PLANNED', { nonNullable: true }),
    startDate: new FormControl<string | null>(today()),
    endDate: new FormControl<string | null>(null),
    budget: new FormControl(100000, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
  });

  constructor() {
    effect(() => {
      const p = this.project();
      this.form.reset(
        p
          ? {
              code: p.code,
              name: p.name,
              description: this.description(),
              customerId: p.customerId,
              managerId: p.managerId,
              status: p.status,
              startDate: p.startDate,
              endDate: p.endDate,
              budget: Number(p.budget),
            }
          : { code: this.suggestedCode(), name: '', description: null, customerId: null, managerId: null, status: 'PLANNED', startDate: today(), endDate: null, budget: 100000 },
      );
    });
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Code, name and a budget are required.');
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api.save({ ...v, startDate: v.startDate || null, endDate: v.endDate || null }, this.project()?.id).subscribe({
      next: (p) => {
        this.saving.set(false);
        this.toast.success(`Project ${p.code} saved`);
        this.saved.emit(p);
      },
      error: () => this.saving.set(false),
    });
  }
}
