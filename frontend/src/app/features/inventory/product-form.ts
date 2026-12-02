import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryApi } from '../../core/api/inventory.api';
import { ProductRequest, ProductView } from '../../core/api/models';
import { PartnersApi } from '../../core/api/partners.api';
import { ToastService } from '../../core/state/toast.service';
import { Modal } from '../../shared/ui/modal';

@Component({
  selector: 'app-product-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Modal],
  template: `
    <app-modal [title]="product() ? 'Edit ' + product()!.name : 'New product'" width="sm:max-w-2xl" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()" class="grid sm:grid-cols-2 gap-4" data-testid="product-form">
        <div><label class="label" for="p-sku">SKU</label><input id="p-sku" class="input font-mono" formControlName="sku" /></div>
        <div><label class="label" for="p-barcode">Barcode</label><input id="p-barcode" class="input font-mono" formControlName="barcode" placeholder="EAN / UPC (optional)" /></div>
        <div class="sm:col-span-2"><label class="label" for="p-name">Name</label><input id="p-name" class="input" formControlName="name" /></div>
        <div>
          <label class="label" for="p-cat">Category</label>
          <select id="p-cat" class="input" formControlName="categoryId">
            <option [ngValue]="null">—</option>
            @for (c of categories.value(); track c.id) {
              <option [ngValue]="c.id">{{ c.name }}</option>
            }
          </select>
        </div>
        <div>
          <label class="label" for="p-sup">Preferred supplier</label>
          <select id="p-sup" class="input" formControlName="preferredSupplierId">
            <option [ngValue]="null">—</option>
            @for (s of suppliers.value()?.content ?? []; track s.id) {
              <option [ngValue]="s.id">{{ s.name }}</option>
            }
          </select>
        </div>
        <div><label class="label" for="p-cost">Cost price</label><input id="p-cost" type="number" step="0.01" class="input" formControlName="costPrice" /></div>
        <div><label class="label" for="p-price">Sale price</label><input id="p-price" type="number" step="0.01" class="input" formControlName="salePrice" /></div>
        <div><label class="label" for="p-tax">Tax rate %</label><input id="p-tax" type="number" step="0.01" class="input" formControlName="taxRate" /></div>
        <div><label class="label" for="p-unit">Unit</label><input id="p-unit" class="input" formControlName="unit" /></div>
        <div><label class="label" for="p-rl">Reorder level</label><input id="p-rl" type="number" class="input" formControlName="reorderLevel" /></div>
        <div><label class="label" for="p-rq">Reorder qty</label><input id="p-rq" type="number" class="input" formControlName="reorderQty" /></div>
        <div class="sm:col-span-2"><label class="label" for="p-desc">Description</label><textarea id="p-desc" rows="2" class="input" formControlName="description"></textarea></div>
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" formControlName="active" class="accent-[var(--accent)]" /> Active</label>
        <div class="sm:col-span-2 flex justify-end gap-2 pt-2">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save product' }}</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class ProductForm implements OnInit {
  readonly product = input<ProductView | null>(null);
  readonly closed = output<void>();
  readonly saved = output<ProductView>();

  private readonly api = inject(InventoryApi);
  private readonly toast = inject(ToastService);
  protected readonly categories = this.api.categories();
  protected readonly suppliers = inject(PartnersApi).supplierOptions();
  protected readonly saving = signal(false);

  protected readonly form = new FormGroup({
    sku: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(40)] }),
    barcode: new FormControl<string | null>(null),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl<string | null>(null),
    categoryId: new FormControl<number | null>(null),
    preferredSupplierId: new FormControl<number | null>(null),
    unit: new FormControl('pcs', { nonNullable: true, validators: [Validators.required] }),
    costPrice: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    salePrice: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    taxRate: new FormControl(5, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(100)] }),
    reorderLevel: new FormControl(10, { nonNullable: true }),
    reorderQty: new FormControl(20, { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  ngOnInit(): void {
    const p = this.product();
    if (p) {
      this.form.patchValue({ ...p, barcode: p.barcode ?? null, description: p.description ?? null, categoryId: p.categoryId ?? null, preferredSupplierId: p.preferredSupplierId ?? null });
    }
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Please complete the required fields.');
      return;
    }
    this.saving.set(true);
    const req: ProductRequest = this.form.getRawValue();
    this.api.saveProduct(req, this.product()?.id).subscribe({
      next: (p) => {
        this.toast.success(`Saved ${p.name}`);
        this.saved.emit(p);
      },
      error: () => this.saving.set(false),
    });
  }
}
