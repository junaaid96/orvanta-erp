import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryApi } from '../../core/api/inventory.api';
import { ProductView } from '../../core/api/models';
import { ToastService } from '../../core/state/toast.service';
import { Modal } from '../../shared/ui/modal';
import { ProductPicker } from '../../shared/ui/product-picker';

export type StockActionKind = 'adjust' | 'transfer';

/** Cycle-count adjustment or inter-warehouse transfer. */
@Component({
  selector: 'app-stock-action',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Modal, ProductPicker],
  template: `
    <app-modal [title]="kind() === 'adjust' ? 'Stock count adjustment' : 'Transfer between warehouses'" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4" data-testid="stock-action-form">
        @if (chosen(); as p) {
          <div class="card px-3 py-2 flex items-center justify-between">
            <span class="text-sm"><span class="font-medium">{{ p.name }}</span> <span class="font-mono text-xs text-muted">{{ p.sku }}</span></span>
            @if (!product()) {
              <button type="button" class="text-xs text-accent" (click)="chosen.set(null)">Change</button>
            }
          </div>
        } @else {
          <app-product-picker (picked)="chosen.set($event)" />
        }
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="label" for="sa-wh">{{ kind() === 'adjust' ? 'Warehouse' : 'From' }}</label>
            <select id="sa-wh" class="input" formControlName="warehouseId">
              @for (w of warehouses.value(); track w.id) {
                <option [ngValue]="w.id">{{ w.code }} · {{ w.name }}</option>
              }
            </select>
          </div>
          @if (kind() === 'transfer') {
            <div>
              <label class="label" for="sa-to">To</label>
              <select id="sa-to" class="input" formControlName="toWarehouseId">
                @for (w of warehouses.value(); track w.id) {
                  <option [ngValue]="w.id">{{ w.code }} · {{ w.name }}</option>
                }
              </select>
            </div>
          }
          <div>
            <label class="label" for="sa-qty">{{ qtyLabel() }}</label>
            <input id="sa-qty" type="number" min="0" class="input" formControlName="quantity" />
          </div>
        </div>
        <div>
          <label class="label" for="sa-note">{{ kind() === 'adjust' ? 'Reason' : 'Note' }}</label>
          <input id="sa-note" class="input" formControlName="note" [placeholder]="kind() === 'adjust' ? 'e.g. Cycle count, damaged goods' : 'optional'" />
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving() || !chosen()">Post</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class StockAction implements OnInit {
  readonly kind = input<StockActionKind>('adjust');
  readonly product = input<ProductView | null>(null);
  readonly closed = output<void>();
  readonly done = output<void>();

  private readonly api = inject(InventoryApi);
  private readonly toast = inject(ToastService);
  protected readonly warehouses = this.api.warehouses();
  protected readonly chosen = signal<ProductView | null>(null);
  protected readonly saving = signal(false);
  protected readonly qtyLabel = computed(() => (this.kind() === 'adjust' ? 'Counted quantity' : 'Quantity'));

  protected readonly form = new FormGroup({
    warehouseId: new FormControl<number | null>(null, Validators.required),
    toWarehouseId: new FormControl<number | null>(null),
    quantity: new FormControl(0, { nonNullable: true, validators: [Validators.min(0)] }),
    note: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    this.chosen.set(this.product());
  }

  constructor() {
    // Default the warehouse selects once the list arrives.
    effect(() => {
      const list = this.warehouses.value();
      if (list.length && this.form.controls.warehouseId.value === null) {
        this.form.patchValue({ warehouseId: list[0].id, toWarehouseId: list[1]?.id ?? list[0].id });
      }
    });
  }

  protected save(): void {
    const p = this.chosen();
    const v = this.form.getRawValue();
    if (!p || !v.warehouseId) return;
    if (this.kind() === 'adjust' && !v.note.trim()) {
      this.toast.error('A reason is required for adjustments.');
      return;
    }
    this.saving.set(true);
    const call =
      this.kind() === 'adjust'
        ? this.api.adjust({ productId: p.id, warehouseId: v.warehouseId, countedQuantity: v.quantity, reason: v.note })
        : this.api.transfer({ productId: p.id, fromWarehouseId: v.warehouseId, toWarehouseId: v.toWarehouseId ?? v.warehouseId, quantity: v.quantity, note: v.note });
    call.subscribe({
      next: () => {
        this.toast.success(this.kind() === 'adjust' ? 'Adjustment posted' : 'Transfer completed');
        this.done.emit();
      },
      error: () => this.saving.set(false),
    });
  }
}
