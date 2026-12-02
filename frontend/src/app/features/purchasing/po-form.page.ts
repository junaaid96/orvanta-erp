import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InventoryApi } from '../../core/api/inventory.api';
import { PurchaseOrderRequest } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { PurchasingApi } from '../../core/api/purchasing.api';
import { ToastService } from '../../core/state/toast.service';
import { Icon } from '../../shared/ui/icon';
import { EditableLine, LineItems } from '../../shared/ui/line-items';
import { PageHeader } from '../../shared/ui/page-header';
import { today } from '../../shared/util/format';

@Component({
  selector: 'app-po-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, ReactiveFormsModule, LineItems, Icon, RouterLink],
  template: `
    <app-page-header eyebrow="Purchasing" [title]="id() ? 'Edit purchase order' : 'New purchase order'" subtitle="Save as draft, then submit. Large orders route to a manager for approval.">
      <a routerLink="/purchasing/orders" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Purchase orders</a>
    </app-page-header>
    <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4" data-testid="po-form">
      <div class="card p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="lg:col-span-2">
          <label class="label" for="po-sup">Supplier</label>
          <select id="po-sup" class="input" formControlName="supplierId" data-testid="po-supplier">
            <option [ngValue]="null" disabled>Select a supplier…</option>
            @for (s of suppliers.value()?.content ?? []; track s.id) {
              <option [ngValue]="s.id">{{ s.name }} · {{ s.leadTimeDays }}d lead time</option>
            }
          </select>
        </div>
        <div>
          <label class="label" for="po-wh">Deliver to</label>
          <select id="po-wh" class="input" formControlName="warehouseId">
            @for (w of warehouses.value(); track w.id) {
              <option [ngValue]="w.id">{{ w.code }} · {{ w.name }}</option>
            }
          </select>
        </div>
        <div><label class="label" for="po-date">Order date</label><input id="po-date" type="date" class="input" formControlName="orderDate" /></div>
        <div><label class="label" for="po-exp">Expected</label><input id="po-exp" type="date" class="input" formControlName="expectedDate" /></div>
        <div class="sm:col-span-2 lg:col-span-3"><label class="label" for="po-notes">Notes</label><input id="po-notes" class="input" formControlName="notes" /></div>
      </div>
      <app-line-items mode="purchase" [(lines)]="lines" />
      <div class="flex justify-end gap-2">
        <a routerLink="/purchasing/orders" class="btn btn-ghost">Cancel</a>
        <button type="submit" class="btn btn-primary" [disabled]="saving()" data-testid="save-po">{{ saving() ? 'Saving…' : 'Save draft' }}</button>
      </div>
    </form>
  `,
})
export default class PoFormPage {
  readonly id = input<string>();
  private readonly api = inject(PurchasingApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly suppliers = inject(PartnersApi).supplierOptions();
  protected readonly warehouses = inject(InventoryApi).warehouses();
  private readonly existing = this.api.order(() => (this.id() ? Number(this.id()) : undefined));
  protected readonly lines = signal<EditableLine[]>([]);
  protected readonly saving = signal(false);

  protected readonly form = new FormGroup({
    supplierId: new FormControl<number | null>(null, Validators.required),
    warehouseId: new FormControl<number | null>(null, Validators.required),
    orderDate: new FormControl(today(), { nonNullable: true }),
    expectedDate: new FormControl<string | null>(null),
    notes: new FormControl<string | null>(null),
  });

  constructor() {
    effect(() => {
      const list = this.warehouses.value();
      if (list.length && this.form.controls.warehouseId.value === null) this.form.controls.warehouseId.setValue(list[0].id);
    });
    effect(() => {
      if (!this.existing.hasValue()) return;
      const v = this.existing.value();
      this.form.patchValue({ supplierId: v.order.supplierId, warehouseId: v.warehouseId, orderDate: v.order.orderDate, expectedDate: v.order.expectedDate ?? null, notes: v.notes ?? null });
      this.lines.set(v.lines.map((l) => ({ productId: l.productId, sku: l.sku, name: l.productName, unit: l.unit, quantity: l.quantity, price: Number(l.unitCost), discountPct: 0, taxRate: 0, onHand: 0 })));
    });
  }

  protected save(): void {
    if (this.form.invalid || this.lines().length === 0) {
      this.toast.error('Choose a supplier and add at least one product.');
      return;
    }
    const v = this.form.getRawValue();
    const req: PurchaseOrderRequest = {
      supplierId: v.supplierId!,
      warehouseId: v.warehouseId!,
      orderDate: v.orderDate,
      expectedDate: v.expectedDate || null,
      notes: v.notes,
      lines: this.lines().map((l) => ({ productId: l.productId, quantity: l.quantity, unitCost: l.price })),
    };
    this.saving.set(true);
    this.api.save(req, this.id() ? Number(this.id()) : undefined).subscribe({
      next: (po) => {
        this.toast.success(`Saved ${po.order.number}`);
        void this.router.navigate(['/purchasing/orders', po.order.id]);
      },
      error: () => this.saving.set(false),
    });
  }
}
