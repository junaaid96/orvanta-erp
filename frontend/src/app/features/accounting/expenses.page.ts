import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccountingApi } from '../../core/api/accounting.api';
import { EXPENSE_CATEGORIES, ExpenseCategory, PAYMENT_METHODS, PaymentMethod } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { ProjectsApi } from '../../core/api/projects.api';
import { ToastService } from '../../core/state/toast.service';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { today } from '../../shared/util/format';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

@Component({
  selector: 'app-expenses-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Pager, EmptyState, Modal, ReactiveFormsModule, MoneyPipe, HumanizePipe],
  template: `
    <app-page-header eyebrow="Accounting" title="Expenses" subtitle="Each expense posts to its GL account and can be charged to a project. Outliers and duplicates surface in the Anomaly Radar.">
      <button type="button" class="btn btn-primary" (click)="openForm()" data-testid="new-expense"><app-icon name="plus" [size]="16" />Record expense</button>
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search description or number" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search expenses" />
        <select class="input !w-auto" [value]="category()" (change)="category.set($any($event.target).value); page.set(0)" aria-label="Category">
          <option value="">All categories</option>
          @for (c of categories; track c) {
            <option [value]="c">{{ c | humanize }}</option>
          }
        </select>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Expense</th><th>Date</th><th>Category</th><th>Description</th><th>Supplier / project</th><th>Paid via</th><th class="num">Amount</th></tr></thead>
            <tbody>
              @for (e of rows(); track e.id) {
                <tr>
                  <td class="font-mono text-xs">{{ e.number }}</td>
                  <td class="whitespace-nowrap">{{ e.expenseDate }}</td>
                  <td>{{ e.categoryLabel }}</td>
                  <td class="max-w-sm truncate">{{ e.description }}</td>
                  <td class="text-xs">{{ e.supplierName ?? '' }}@if (e.projectName) {<span class="block text-accent">{{ e.projectName }}</span>}</td>
                  <td class="text-xs">{{ e.paymentMethod | humanize }}</td>
                  <td class="num font-medium">{{ e.amount | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="20" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (expenses.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="coins" title="No expenses found" />
      }
    </div>
    @if (open()) {
      <app-modal title="Record expense" (closed)="open.set(false)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid grid-cols-2 gap-4" data-testid="expense-form">
          <div>
            <label class="label" for="x-cat">Category</label>
            <select id="x-cat" class="input" formControlName="category">
              @for (c of categories; track c) {
                <option [value]="c">{{ c | humanize }}</option>
              }
            </select>
          </div>
          <div><label class="label" for="x-amt">Amount</label><input id="x-amt" type="number" step="0.01" class="input" formControlName="amount" data-testid="expense-amount" /></div>
          <div class="col-span-2"><label class="label" for="x-desc">Description</label><input id="x-desc" class="input" formControlName="description" data-testid="expense-description" /></div>
          <div><label class="label" for="x-date">Date</label><input id="x-date" type="date" class="input" formControlName="expenseDate" /></div>
          <div>
            <label class="label" for="x-pm">Paid via</label>
            <select id="x-pm" class="input" formControlName="paymentMethod">
              @for (m of methods; track m) {
                <option [value]="m">{{ m | humanize }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="x-sup">Supplier (optional)</label>
            <select id="x-sup" class="input" formControlName="supplierId">
              <option [ngValue]="null">—</option>
              @for (s of suppliers.value()?.content ?? []; track s.id) {
                <option [ngValue]="s.id">{{ s.name }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="x-proj">Project (optional)</label>
            <select id="x-proj" class="input" formControlName="projectId">
              <option [ngValue]="null">—</option>
              @for (p of projects.value(); track p.id) {
                <option [ngValue]="p.id">{{ p.code }} · {{ p.name }}</option>
              }
            </select>
          </div>
          <div class="col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="open.set(false)">Cancel</button><button class="btn btn-primary" type="submit" data-testid="save-expense">Post expense</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class ExpensesPage {
  private readonly api = inject(AccountingApi);
  private readonly toast = inject(ToastService);
  protected readonly suppliers = inject(PartnersApi).supplierOptions();
  protected readonly projects = inject(ProjectsApi).projectOptions();
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly methods = PAYMENT_METHODS;
  protected readonly q = signal('');
  protected readonly category = signal('');
  protected readonly page = signal(0);
  protected readonly open = signal(false);
  private readonly search = debounced(this.q);
  protected readonly expenses = this.api.expenses(() => ({ q: this.search(), category: this.category(), page: this.page(), size: 20 }));
  protected readonly rows = computed(() => (this.expenses.hasValue() ? this.expenses.value().content : []));
  protected readonly total = computed(() => (this.expenses.hasValue() ? this.expenses.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.expenses.hasValue() ? this.expenses.value().totalPages : 0));

  protected readonly form = new FormGroup({
    category: new FormControl<ExpenseCategory>('OFFICE_SUPPLIES', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    amount: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0.01)] }),
    expenseDate: new FormControl(today(), { nonNullable: true }),
    paymentMethod: new FormControl<PaymentMethod>('BANK_TRANSFER', { nonNullable: true }),
    supplierId: new FormControl<number | null>(null),
    projectId: new FormControl<number | null>(null),
  });

  protected openForm(): void {
    this.form.reset({ category: 'OFFICE_SUPPLIES', description: '', amount: 0, expenseDate: today(), paymentMethod: 'BANK_TRANSFER', supplierId: null, projectId: null });
    this.open.set(true);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.toast.error('Description and a positive amount are required.');
      return;
    }
    this.api.createExpense(this.form.getRawValue()).subscribe((e) => {
      this.toast.success(`Posted ${e.number}`);
      this.open.set(false);
      this.expenses.reload();
    });
  }
}
