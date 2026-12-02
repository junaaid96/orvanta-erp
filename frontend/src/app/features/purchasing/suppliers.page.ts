import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DownloadService } from '../../core/api/download.service';
import { SupplierView } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

@Component({
  selector: 'app-suppliers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, Modal, ReactiveFormsModule, MoneyPipe],
  template: `
    <app-page-header eyebrow="Purchasing" title="Suppliers" subtitle="Lead times feed the smart reorder engine; payables are live from the ledger.">
      <button type="button" class="btn btn-ghost" (click)="download.save('/suppliers/export', 'suppliers.csv')"><app-icon name="download" [size]="16" />CSV</button>
      @if (canEdit()) {
        <button type="button" class="btn btn-primary" (click)="edit(null)"><app-icon name="plus" [size]="16" />New supplier</button>
      }
    </app-page-header>
    <div class="card">
      <div class="p-4 border-b border-line">
        <input class="input" placeholder="Search suppliers" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search suppliers" />
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Supplier</th><th>Contact</th><th>City</th><th class="num">Lead time</th><th class="num">Terms</th><th class="num">Payable</th><th>Status</th><th></th></tr></thead>
            <tbody>
              @for (s of rows(); track s.id) {
                <tr>
                  <td><p class="font-medium">{{ s.name }}</p><p class="text-xs text-muted font-mono">{{ s.code }}</p></td>
                  <td>{{ s.contactPerson }}<span class="block text-xs text-muted">{{ s.email }}</span></td>
                  <td>{{ s.city }}</td>
                  <td class="num">{{ s.leadTimeDays }}d</td>
                  <td class="num">{{ s.paymentTermsDays }}d</td>
                  <td class="num font-medium">{{ s.payable | money }}</td>
                  <td><app-badge [value]="s.active ? 'ACTIVE' : 'INACTIVE'" /></td>
                  <td class="text-right">
                    @if (canEdit()) {
                      <button type="button" class="btn-icon" (click)="edit(s)" aria-label="Edit supplier"><app-icon name="edit" [size]="15" /></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="15" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (suppliers.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="truck" title="No suppliers found" />
      }
    </div>
    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit supplier' : 'New supplier'" width="sm:max-w-2xl" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid sm:grid-cols-2 gap-4">
          <div><label class="label" for="s-code">Code</label><input id="s-code" class="input font-mono" formControlName="code" /></div>
          <div><label class="label" for="s-name">Name</label><input id="s-name" class="input" formControlName="name" /></div>
          <div><label class="label" for="s-contact">Contact person</label><input id="s-contact" class="input" formControlName="contactPerson" /></div>
          <div><label class="label" for="s-email">Email</label><input id="s-email" class="input" formControlName="email" /></div>
          <div><label class="label" for="s-phone">Phone</label><input id="s-phone" class="input" formControlName="phone" /></div>
          <div><label class="label" for="s-city">City</label><input id="s-city" class="input" formControlName="city" /></div>
          <div class="sm:col-span-2"><label class="label" for="s-addr">Address</label><input id="s-addr" class="input" formControlName="address" /></div>
          <div><label class="label" for="s-lead">Lead time (days)</label><input id="s-lead" type="number" class="input" formControlName="leadTimeDays" /></div>
          <div><label class="label" for="s-terms">Payment terms (days)</label><input id="s-terms" type="number" class="input" formControlName="paymentTermsDays" /></div>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" formControlName="active" /> Active</label>
          <div class="sm:col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="editing.set(undefined)">Cancel</button><button class="btn btn-primary" type="submit">Save supplier</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class SuppliersPage {
  private readonly api = inject(PartnersApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly download = inject(DownloadService);
  protected readonly q = signal('');
  protected readonly page = signal(0);
  protected readonly editing = signal<SupplierView | null | undefined>(undefined);
  private readonly search = debounced(this.q);
  protected readonly suppliers = this.api.suppliers(() => ({ q: this.search(), page: this.page(), size: 15 }));
  protected readonly rows = computed(() => (this.suppliers.hasValue() ? this.suppliers.value().content : []));
  protected readonly total = computed(() => (this.suppliers.hasValue() ? this.suppliers.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.suppliers.hasValue() ? this.suppliers.value().totalPages : 0));
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE', 'ACCOUNTANT']));

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    contactPerson: new FormControl<string | null>(null),
    email: new FormControl<string | null>(null, Validators.email),
    phone: new FormControl<string | null>(null),
    address: new FormControl<string | null>(null),
    city: new FormControl<string | null>(null),
    paymentTermsDays: new FormControl(30, { nonNullable: true }),
    leadTimeDays: new FormControl(7, { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  protected edit(s: SupplierView | null): void {
    this.form.reset(
      s
        ? { ...s, contactPerson: s.contactPerson ?? null, email: s.email ?? null, phone: s.phone ?? null, address: s.address ?? null, city: s.city ?? null }
        : { code: '', name: '', paymentTermsDays: 30, leadTimeDays: 7, active: true },
    );
    this.editing.set(s);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.toast.error('Code, name and a valid email are required.');
      return;
    }
    this.api.saveSupplier(this.form.getRawValue(), this.editing()?.id).subscribe(() => {
      this.toast.success('Supplier saved');
      this.editing.set(undefined);
      this.suppliers.reload();
    });
  }
}
