import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DownloadService } from '../../core/api/download.service';
import { CustomerRequest, CustomerType, CustomerView } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';

const TYPES: CustomerType[] = ['RETAIL', 'WHOLESALE', 'DISTRIBUTOR', 'CORPORATE'];

@Component({
  selector: 'app-customers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, Modal, ReactiveFormsModule, MoneyPipe, HumanizePipe],
  template: `
    <app-page-header eyebrow="Sales · CRM" title="Customers" subtitle="Credit limits are enforced at order confirmation; outstanding balances are live.">
      <button type="button" class="btn btn-ghost" (click)="download.save('/customers/export', 'customers.csv')"><app-icon name="download" [size]="16" />CSV</button>
      @if (canEdit()) {
        <button type="button" class="btn btn-primary" (click)="edit(null)" data-testid="new-customer"><app-icon name="plus" [size]="16" />New customer</button>
      }
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search name, code, city, email" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search customers" />
        <select class="input !w-auto" [value]="type()" (change)="type.set($any($event.target).value); page.set(0)" aria-label="Type">
          <option value="">All types</option>
          @for (t of types; track t) {
            <option [value]="t">{{ t | humanize }}</option>
          }
        </select>
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Customer</th><th>Type</th><th>City</th><th>Sales rep</th><th class="num">Credit limit</th><th class="num">Outstanding</th><th class="num">Utilisation</th><th></th></tr></thead>
            <tbody>
              @for (c of rows(); track c.id) {
                <tr>
                  <td><p class="font-medium">{{ c.name }}</p><p class="text-xs text-muted"><span class="font-mono">{{ c.code }}</span> · {{ c.email }}</p></td>
                  <td><app-badge [value]="c.active ? 'ACTIVE' : 'INACTIVE'" [label]="c.type | humanize" /></td>
                  <td>{{ c.city }}<span class="text-muted text-xs block">{{ c.region }}</span></td>
                  <td class="text-muted">{{ c.salesRepName ?? '—' }}</td>
                  <td class="num">{{ c.creditLimit | money }}</td>
                  <td class="num font-medium">{{ c.outstanding | money }}</td>
                  <td class="num w-40">
                    <div class="h-1.5 rounded-full bg-surface-2 overflow-hidden"><div class="h-full rounded-full" [class]="utilClass(c)" [style.width.%]="util(c)"></div></div>
                    <span class="text-xs text-muted">{{ util(c) }}%</span>
                  </td>
                  <td class="text-right whitespace-nowrap">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="viewInvoices(c)">Invoices</button>
                    @if (canEdit()) {
                      <button type="button" class="btn-icon" (click)="edit(c)" aria-label="Edit customer"><app-icon name="edit" [size]="15" /></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="15" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (customers.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3, 4]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="users" title="No customers found" />
      }
    </div>

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit customer' : 'New customer'" width="sm:max-w-2xl" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid sm:grid-cols-2 gap-4" data-testid="customer-form">
          <div><label class="label" for="c-code">Code</label><input id="c-code" class="input font-mono" formControlName="code" /></div>
          <div>
            <label class="label" for="c-type">Type</label>
            <select id="c-type" class="input" formControlName="type">
              @for (t of types; track t) {
                <option [value]="t">{{ t | humanize }}</option>
              }
            </select>
          </div>
          <div class="sm:col-span-2"><label class="label" for="c-name">Name</label><input id="c-name" class="input" formControlName="name" /></div>
          <div><label class="label" for="c-contact">Contact person</label><input id="c-contact" class="input" formControlName="contactPerson" /></div>
          <div><label class="label" for="c-email">Email</label><input id="c-email" type="email" class="input" formControlName="email" /></div>
          <div><label class="label" for="c-phone">Phone</label><input id="c-phone" class="input" formControlName="phone" /></div>
          <div><label class="label" for="c-city">City</label><input id="c-city" class="input" formControlName="city" /></div>
          <div><label class="label" for="c-region">Region</label><input id="c-region" class="input" formControlName="region" /></div>
          <div><label class="label" for="c-addr">Address</label><input id="c-addr" class="input" formControlName="address" /></div>
          <div><label class="label" for="c-limit">Credit limit</label><input id="c-limit" type="number" class="input" formControlName="creditLimit" /></div>
          <div><label class="label" for="c-terms">Payment terms (days)</label><input id="c-terms" type="number" class="input" formControlName="paymentTermsDays" /></div>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" formControlName="active" /> Active</label>
          <div class="sm:col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="editing.set(undefined)">Cancel</button><button class="btn btn-primary" type="submit">Save customer</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class CustomersPage {
  private readonly api = inject(PartnersApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly download = inject(DownloadService);
  protected readonly types = TYPES;
  protected readonly q = signal('');
  protected readonly type = signal('');
  protected readonly page = signal(0);
  protected readonly editing = signal<CustomerView | null | undefined>(undefined);
  private readonly search = debounced(this.q);

  protected readonly customers = this.api.customers(() => ({ q: this.search(), type: this.type(), page: this.page(), size: 15 }));
  protected readonly rows = computed(() => (this.customers.hasValue() ? this.customers.value().content : []));
  protected readonly total = computed(() => (this.customers.hasValue() ? this.customers.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.customers.hasValue() ? this.customers.value().totalPages : 0));
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'SALES']));

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    type: new FormControl<CustomerType>('RETAIL', { nonNullable: true }),
    contactPerson: new FormControl<string | null>(null),
    email: new FormControl<string | null>(null, Validators.email),
    phone: new FormControl<string | null>(null),
    address: new FormControl<string | null>(null),
    city: new FormControl<string | null>(null),
    region: new FormControl<string | null>(null),
    creditLimit: new FormControl(100000, { nonNullable: true, validators: [Validators.min(0)] }),
    paymentTermsDays: new FormControl(30, { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  protected util(c: CustomerView): number {
    const limit = Number(c.creditLimit);
    return limit > 0 ? Math.min(100, Math.round((Number(c.outstanding) / limit) * 100)) : 0;
  }
  protected utilClass(c: CustomerView): string {
    const u = this.util(c);
    return u >= 90 ? 'bg-neg' : u >= 60 ? 'bg-amber-500' : 'bg-teal';
  }

  protected edit(c: CustomerView | null): void {
    this.form.reset(
      c
        ? { ...c, contactPerson: c.contactPerson ?? null, email: c.email ?? null, phone: c.phone ?? null, address: c.address ?? null, city: c.city ?? null, region: c.region ?? null }
        : { code: '', name: '', type: 'RETAIL', creditLimit: 100000, paymentTermsDays: 30, active: true },
    );
    this.editing.set(c);
  }

  protected viewInvoices(c: CustomerView): void {
    void this.router.navigate(['/sales/invoices'], { queryParams: { customerId: c.id } });
  }

  protected save(): void {
    if (this.form.invalid) {
      this.toast.error('Code, name and a valid email are required.');
      return;
    }
    const current = this.editing();
    const req: CustomerRequest = { ...this.form.getRawValue(), salesRepId: current?.salesRepId ?? null };
    this.api.saveCustomer(req, current?.id).subscribe(() => {
      this.toast.success('Customer saved');
      this.editing.set(undefined);
      this.customers.reload();
    });
  }
}
