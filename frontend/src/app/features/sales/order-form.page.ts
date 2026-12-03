import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InventoryApi } from '../../core/api/inventory.api';
import { SalesOrderRequest } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { SalesApi } from '../../core/api/sales.api';
import { ToastService } from '../../core/state/toast.service';
import { Icon } from '../../shared/ui/icon';
import { EditableLine, LineItems } from '../../shared/ui/line-items';
import { PageHeader } from '../../shared/ui/page-header';
import { MoneyPipe } from '../../shared/util/pipes';
import { today } from '../../shared/util/format';

@Component({
  selector: 'app-order-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, ReactiveFormsModule, LineItems, Icon, RouterLink, MoneyPipe],
  template: `
    <app-page-header eyebrow="Sales" [title]="id() ? 'Edit sales order' : 'New sales order'" subtitle="Save as draft, then confirm to reserve stock and run the credit check.">
      <a routerLink="/sales/orders" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Orders</a>
    </app-page-header>
    <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4" data-testid="order-form">
      <div class="card p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="lg:col-span-2">
          <label class="label" for="so-customer">Customer</label>
          <select id="so-customer" class="input" formControlName="customerId" data-testid="so-customer">
            <option [ngValue]="null" disabled>Select a customer…</option>
            @for (c of customers.value()?.content ?? []; track c.id) {
              <option [ngValue]="c.id">{{ c.name }} ({{ c.code }})</option>
            }
          </select>
          @if (selectedCustomer(); as c) {
            <p class="text-xs text-muted mt-1">Credit limit {{ c.creditLimit | money }} · outstanding {{ c.outstanding | money }} · {{ c.paymentTermsDays }}-day terms</p>
          }
        </div>
        <div>
          <label class="label" for="so-wh">Ship from</label>
          <select id="so-wh" class="input" formControlName="warehouseId" data-testid="so-warehouse">
            @for (w of warehouses.value(); track w.id) {
              <option [ngValue]="w.id">{{ w.code }} · {{ w.name }}</option>
            }
          </select>
        </div>
        <div><label class="label" for="so-date">Order date</label><input id="so-date" type="date" class="input" formControlName="orderDate" /></div>
        <div><label class="label" for="so-exp">Expected delivery</label><input id="so-exp" type="date" class="input" formControlName="expectedDate" /></div>
        <div class="sm:col-span-2 lg:col-span-3"><label class="label" for="so-notes">Notes</label><input id="so-notes" class="input" formControlName="notes" /></div>
      </div>
      <app-line-items mode="sale" [(lines)]="lines" />
      <div class="flex justify-end gap-2">
        <a routerLink="/sales/orders" class="btn btn-ghost">Cancel</a>
        <button type="submit" class="btn btn-primary" [disabled]="saving()" data-testid="save-order">{{ saving() ? 'Saving…' : 'Save draft' }}</button>
      </div>
    </form>
  `,
})
export default class OrderFormPage {
  readonly id = input<string>();
  private readonly api = inject(SalesApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly customers = inject(PartnersApi).customerOptions();
  protected readonly warehouses = inject(InventoryApi).warehouses();
  private readonly existing = this.api.order(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly lines = signal<EditableLine[]>([]);
  protected readonly saving = signal(false);

  protected readonly form = new FormGroup({
    customerId: new FormControl<number | null>(null, Validators.required),
    warehouseId: new FormControl<number | null>(null, Validators.required),
    orderDate: new FormControl(today(), { nonNullable: true }),
    expectedDate: new FormControl<string | null>(null),
    notes: new FormControl<string | null>(null),
  });
  private readonly customerId = signal<number | null>(null);
  protected readonly selectedCustomer = computed(() => this.customers.value()?.content.find((c) => c.id === this.customerId()) ?? null);

  constructor() {
    this.form.controls.customerId.valueChanges.subscribe((v) => this.customerId.set(v));
    effect(() => {
      const list = this.warehouses.value();
      if (list.length && this.form.controls.warehouseId.value === null) this.form.controls.warehouseId.setValue(list[0].id);
    });
    effect(() => {
      if (!this.existing.hasValue()) return;
      const o = this.existing.value();
      this.form.patchValue({ customerId: o.customerId, warehouseId: o.warehouseId, orderDate: o.orderDate, expectedDate: o.expectedDate ?? null, notes: o.notes ?? null });
      this.lines.set(
        o.lines.map((l) => ({ productId: l.productId, sku: l.sku, name: l.productName, unit: l.unit, quantity: l.quantity, price: Number(l.unitPrice), discountPct: Number(l.discountPct), taxRate: Number(l.taxRate), onHand: 0 })),
      );
    });
  }

  protected save(): void {
    if (this.form.invalid || this.lines().length === 0) {
      this.toast.error('Choose a customer and add at least one product.');
      return;
    }
    const v = this.form.getRawValue();
    const req: SalesOrderRequest = {
      customerId: v.customerId!,
      warehouseId: v.warehouseId!,
      orderDate: v.orderDate,
      expectedDate: v.expectedDate || null,
      notes: v.notes,
      lines: this.lines().map((l) => ({ productId: l.productId, quantity: l.quantity, unitPrice: l.price, discountPct: l.discountPct })),
    };
    this.saving.set(true);
    this.api.saveOrder(req, this.id() ? Number(this.id()) : undefined).subscribe({
      next: (o) => {
        this.toast.success(`Saved ${o.number}`);
        void this.router.navigate(['/sales/orders', o.id]);
      },
      error: () => this.saving.set(false),
    });
  }
}
