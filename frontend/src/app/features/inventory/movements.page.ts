import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DownloadService } from '../../core/api/download.service';
import { InventoryApi } from '../../core/api/inventory.api';
import { MovementType } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';
import { StockAction, StockActionKind } from './stock-action';

const TYPES: MovementType[] = ['RECEIPT', 'SHIPMENT', 'ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT', 'RETURN_IN', 'OPENING'];

@Component({
  selector: 'app-movements-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, MoneyPipe, StockAction],
  template: `
    <app-page-header eyebrow="Inventory" title="Stock movements" subtitle="Every unit in or out, with its cost and source document. Perpetual inventory, posted to the GL.">
      <button type="button" class="btn btn-ghost" (click)="export()"><app-icon name="download" [size]="16" />CSV</button>
      @if (canEdit()) {
        <button type="button" class="btn btn-ghost" (click)="action.set('transfer')" data-testid="open-transfer">Transfer</button>
        <button type="button" class="btn btn-primary" (click)="action.set('adjust')" data-testid="open-adjust"><app-icon name="plus" [size]="16" />Adjustment</button>
      }
    </app-page-header>
    <div class="card">
      <div class="flex flex-wrap items-center gap-2 p-4 border-b border-line">
        <input class="input flex-1 min-w-56" placeholder="Search product or reference" [value]="q()" (input)="q.set($any($event.target).value); page.set(0)" aria-label="Search movements" />
        <select class="input !w-auto" [value]="warehouseId()" (change)="warehouseId.set($any($event.target).value); page.set(0)" aria-label="Warehouse">
          <option value="">All warehouses</option>
          @for (w of warehouses.value(); track w.id) {
            <option [value]="w.id">{{ w.code }}</option>
          }
        </select>
        <select class="input !w-auto" [value]="type()" (change)="type.set($any($event.target).value); page.set(0)" aria-label="Movement type">
          <option value="">All types</option>
          @for (t of types; track t) {
            <option [value]="t">{{ t }}</option>
          }
        </select>
        @if (productId()) {
          <span class="chip active">Filtered to one product</span>
        }
      </div>
      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Date</th><th>Product</th><th>Warehouse</th><th>Type</th><th class="num">Qty</th><th class="num">Unit cost</th><th>Reference</th><th>By</th></tr></thead>
            <tbody>
              @for (m of rows(); track m.id) {
                <tr>
                  <td class="whitespace-nowrap">{{ m.movementDate }}</td>
                  <td><p class="font-medium">{{ m.productName }}</p><p class="text-xs text-muted font-mono">{{ m.sku }}</p></td>
                  <td class="font-mono text-xs">{{ m.warehouseCode }}</td>
                  <td><app-badge [value]="m.type" /></td>
                  <td class="num font-medium" [class.text-neg]="m.quantity < 0" [class.text-pos]="m.quantity > 0">{{ m.quantity > 0 ? '+' : '' }}{{ m.quantity }}</td>
                  <td class="num">{{ m.unitCost | money }}</td>
                  <td class="text-xs"><span class="font-mono">{{ m.referenceNo ?? '—' }}</span>@if (m.note) {<span class="block text-muted">{{ m.note }}</span>}</td>
                  <td class="text-muted text-xs">{{ m.createdBy }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="25" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (movements.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3, 4]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state icon="arrows" title="No movements found" />
      }
    </div>
    @if (action(); as kind) {
      <app-stock-action [kind]="kind" (closed)="action.set(null)" (done)="action.set(null); movements.reload()" />
    }
  `,
})
export default class MovementsPage {
  /** Optional ?productId= deep link from a product page. */
  readonly productId = input<string>();
  private readonly api = inject(InventoryApi);
  private readonly download = inject(DownloadService);
  private readonly auth = inject(AuthService);
  protected readonly types = TYPES;
  protected readonly q = signal('');
  protected readonly warehouseId = signal('');
  protected readonly type = signal('');
  protected readonly page = signal(0);
  protected readonly action = signal<StockActionKind | null>(null);
  private readonly search = debounced(this.q);

  protected readonly warehouses = this.api.warehouses();
  protected readonly movements = this.api.movements(() => ({
    q: this.search(),
    warehouseId: this.warehouseId(),
    type: this.type(),
    productId: this.productId(),
    page: this.page(),
    size: 25,
  }));
  protected readonly rows = computed(() => (this.movements.hasValue() ? this.movements.value().content : []));
  protected readonly total = computed(() => (this.movements.hasValue() ? this.movements.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.movements.hasValue() ? this.movements.value().totalPages : 0));
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE']));

  protected export(): void {
    this.download.save('/stock/movements/export', 'stock-movements.csv', { productId: this.productId() });
  }
}
