import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventoryApi } from '../../core/api/inventory.api';
import { AuthService } from '../../core/auth/auth.service';
import { Badge } from '../../shared/ui/badge';
import { BarcodeView, QrCodeView } from '../../shared/ui/codes';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';
import { MoneyPipe } from '../../shared/util/pipes';
import { ProductForm } from './product-form';
import { StockAction, StockActionKind } from './stock-action';

@Component({
  selector: 'app-product-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, RouterLink, QrCodeView, BarcodeView, Timeline, MoneyPipe, ProductForm, StockAction],
  template: `
    @if (detail.hasValue()) {
      @let p = detail.value().product;
      <app-page-header eyebrow="Product" [title]="p.name" [subtitle]="p.description ?? ''">
        <a routerLink="/inventory/products" class="btn btn-ghost"><app-icon name="chevronLeft" [size]="16" />Products</a>
        @if (canEdit()) {
          <button type="button" class="btn btn-ghost" (click)="action.set('transfer')">Transfer</button>
          <button type="button" class="btn btn-ghost" (click)="action.set('adjust')">Adjust</button>
          <button type="button" class="btn btn-primary" (click)="editing.set(true)"><app-icon name="edit" [size]="16" />Edit</button>
        }
      </app-page-header>

      <div class="grid lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 space-y-4">
          <div class="card p-5 grid sm:grid-cols-4 gap-4">
            <div><p class="label">On hand</p><p class="font-display text-2xl font-semibold">{{ p.onHand }} <span class="text-sm text-muted">{{ p.unit }}</span></p></div>
            <div><p class="label">Stock value</p><p class="font-display text-2xl font-semibold">{{ p.stockValue | money }}</p></div>
            <div><p class="label">Margin</p><p class="font-display text-2xl font-semibold">{{ p.marginPct }}%</p></div>
            <div><p class="label">Status</p><app-badge [value]="p.stockStatus" /></div>
          </div>
          <div class="card">
            <h2 class="font-display font-semibold px-5 pt-5 pb-3">Stock by warehouse</h2>
            <table class="table">
              <thead><tr><th>Warehouse</th><th class="num">Quantity</th></tr></thead>
              <tbody>
                @for (s of detail.value().stock; track s.warehouseId) {
                  <tr><td><span class="font-mono text-xs text-muted mr-2">{{ s.warehouseCode }}</span>{{ s.warehouseName }}</td><td class="num">{{ s.quantity }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <div class="card p-5 grid sm:grid-cols-2 gap-x-8">
            <div class="stat-row"><span class="text-muted">SKU</span><span class="font-mono">{{ p.sku }}</span></div>
            <div class="stat-row"><span class="text-muted">Category</span><span>{{ p.categoryName ?? '—' }}</span></div>
            <div class="stat-row"><span class="text-muted">Cost (weighted avg)</span><span>{{ p.costPrice | money }}</span></div>
            <div class="stat-row"><span class="text-muted">Sale price</span><span>{{ p.salePrice | money }}</span></div>
            <div class="stat-row"><span class="text-muted">Tax rate</span><span>{{ p.taxRate }}%</span></div>
            <div class="stat-row"><span class="text-muted">Preferred supplier</span><span>{{ p.preferredSupplierName ?? '—' }}</span></div>
            <div class="stat-row"><span class="text-muted">Reorder level / qty</span><span>{{ p.reorderLevel }} / {{ p.reorderQty }}</span></div>
            <div class="stat-row"><span class="text-muted">Active</span><span>{{ p.active ? 'Yes' : 'No' }}</span></div>
          </div>
          <a class="btn btn-ghost" [routerLink]="['/inventory/movements']" [queryParams]="{ productId: p.id }">View stock movements →</a>
        </div>
        <div class="space-y-4">
          <div class="card p-5 text-center">
            <h2 class="font-display font-semibold mb-3 text-left flex items-center gap-2"><app-icon name="qr" [size]="16" />Label</h2>
            <div class="flex flex-col items-center gap-3">
              <app-qr [value]="qrValue()" [size]="140" />
              <app-barcode [value]="p.barcode || p.sku" />
            </div>
            <button type="button" class="btn btn-ghost btn-sm mt-3" (click)="print()">Print label</button>
          </div>
          <app-timeline entityType="Product" [entityId]="p.id" [version]="detail.value()" />
        </div>
      </div>

      @if (editing()) {
        <app-product-form [product]="p" (closed)="editing.set(false)" (saved)="afterChange()" />
      }
      @if (action(); as kind) {
        <app-stock-action [kind]="kind" [product]="p" (closed)="action.set(null)" (done)="afterChange()" />
      }
    } @else if (detail.isLoading()) {
      <div class="skeleton h-96"></div>
    }
  `,
})
export default class ProductDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(InventoryApi);
  private readonly auth = inject(AuthService);
  protected readonly detail = this.api.product(() => Number(this.id()));
  protected readonly editing = signal(false);
  protected readonly action = signal<StockActionKind | null>(null);
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE']));
  protected readonly qrValue = computed(() => (this.detail.hasValue() ? `orvanta:product:${this.detail.value().product.sku}` : ''));

  protected afterChange(): void {
    this.editing.set(false);
    this.action.set(null);
    this.detail.reload();
  }

  protected print(): void {
    window.print();
  }
}
