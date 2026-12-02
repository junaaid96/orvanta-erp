import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryApi } from '../../core/api/inventory.api';
import { WarehouseView } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { ChartView } from '../../shared/ui/chart';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { MoneyPipe } from '../../shared/util/pipes';

@Component({
  selector: 'app-warehouses-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Badge, Modal, ReactiveFormsModule, MoneyPipe, ChartView],
  template: `
    <app-page-header eyebrow="Inventory" title="Warehouses" subtitle="Where your stock lives and what it's worth.">
      @if (canEdit()) {
        <button type="button" class="btn btn-primary" (click)="edit(null)"><app-icon name="plus" [size]="16" />New warehouse</button>
      }
    </app-page-header>
    <div class="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
      @for (w of warehouses.value(); track w.id) {
        <div class="card p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-mono text-xs text-accent font-semibold">{{ w.code }}</p>
              <p class="font-display text-lg font-semibold">{{ w.name }}</p>
              <p class="text-sm text-muted">{{ w.location }}</p>
            </div>
            <app-badge [value]="w.active ? 'ACTIVE' : 'INACTIVE'" />
          </div>
          <div class="grid grid-cols-3 gap-3 mt-5">
            <div><p class="label">SKUs</p><p class="font-semibold">{{ w.skuCount }}</p></div>
            <div><p class="label">Units</p><p class="font-semibold">{{ w.units }}</p></div>
            <div><p class="label">Value</p><p class="font-semibold">{{ w.stockValue | money }}</p></div>
          </div>
          @if (canEdit()) {
            <button type="button" class="btn btn-ghost btn-sm mt-4" (click)="edit(w)"><app-icon name="edit" [size]="14" />Edit</button>
          }
        </div>
      }
    </div>
    @if (warehouses.value().length) {
      <div class="card p-5 mt-4">
        <h2 class="font-display font-semibold mb-4">Stock value by warehouse</h2>
        <app-chart kind="bar" [labels]="chartLabels()" [series]="chartSeries()" [height]="240" />
      </div>
    }
    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit warehouse' : 'New warehouse'" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4">
          <div class="grid grid-cols-3 gap-3">
            <div><label class="label" for="w-code">Code</label><input id="w-code" class="input font-mono" formControlName="code" /></div>
            <div class="col-span-2"><label class="label" for="w-name">Name</label><input id="w-name" class="input" formControlName="name" /></div>
          </div>
          <div><label class="label" for="w-loc">Location</label><input id="w-loc" class="input" formControlName="location" /></div>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" formControlName="active" /> Active</label>
          <div class="flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="editing.set(undefined)">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class WarehousesPage {
  private readonly api = inject(InventoryApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly warehouses = this.api.warehouses();
  protected readonly editing = signal<WarehouseView | null | undefined>(undefined);
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER']));
  protected readonly chartLabels = computed(() => this.warehouses.value().map((w) => w.code));
  protected readonly chartSeries = computed(() => [{ label: 'Stock value', data: this.warehouses.value().map((w) => Number(w.stockValue)) }]);

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    location: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  protected edit(w: WarehouseView | null): void {
    this.form.reset({ code: w?.code ?? '', name: w?.name ?? '', location: w?.location ?? '', active: w?.active ?? true });
    this.editing.set(w);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.toast.error('Code and name are required.');
      return;
    }
    this.api.saveWarehouse(this.form.getRawValue(), this.editing()?.id).subscribe(() => {
      this.toast.success('Warehouse saved');
      this.editing.set(undefined);
      this.warehouses.reload();
    });
  }
}
