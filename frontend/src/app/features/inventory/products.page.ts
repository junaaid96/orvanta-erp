import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DownloadService } from '../../core/api/download.service';
import { InventoryApi } from '../../core/api/inventory.api';
import { ProductView } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { Badge } from '../../shared/ui/badge';
import { EmptyState } from '../../shared/ui/empty-state';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { Pager } from '../../shared/ui/pager';
import { MoneyPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';
import { ProductForm } from './product-form';

@Component({
  selector: 'app-products-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Pager, EmptyState, MoneyPipe, ProductForm],
  template: `
    <app-page-header eyebrow="Inventory" title="Products" subtitle="Weighted-average costing, live on-hand across every warehouse.">
      <button type="button" class="btn btn-ghost" (click)="export()"><app-icon name="download" [size]="16" />CSV</button>
      @if (canEdit()) {
        <button type="button" class="btn btn-primary" (click)="openForm(null)" data-testid="new-product"><app-icon name="plus" [size]="16" />New product</button>
      }
    </app-page-header>

    <div class="card">
      <div class="flex flex-wrap items-center gap-2 p-4 border-b border-line">
        <div class="relative flex-1 min-w-56">
          <app-icon name="search" [size]="16" class="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input class="input pl-9" placeholder="Search name, SKU or barcode" [value]="q()" (input)="setQ($any($event.target).value)" aria-label="Search products" />
        </div>
        <select class="input !w-auto" [value]="categoryId()" (change)="setCategory($any($event.target).value)" aria-label="Category">
          <option value="">All categories</option>
          @for (c of categories.value(); track c.id) {
            <option [value]="c.id">{{ c.name }}</option>
          }
        </select>
        <button type="button" class="chip" [class.active]="lowStock()" (click)="toggleLow()">Low stock only</button>
      </div>

      @if (rows().length) {
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>Product</th><th>Category</th><th class="num">On hand</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Margin</th><th class="num">Value</th><th>Status</th></tr>
            </thead>
            <tbody>
              @for (p of rows(); track p.id) {
                <tr class="row-link" (click)="open(p)">
                  <td>
                    <p class="font-medium">{{ p.name }}</p>
                    <p class="text-xs text-muted font-mono">{{ p.sku }}</p>
                  </td>
                  <td class="text-muted">{{ p.categoryName ?? '—' }}</td>
                  <td class="num">{{ p.onHand }} <span class="text-muted text-xs">{{ p.unit }}</span></td>
                  <td class="num">{{ p.costPrice | money }}</td>
                  <td class="num">{{ p.salePrice | money }}</td>
                  <td class="num">{{ p.marginPct }}%</td>
                  <td class="num font-medium">{{ p.stockValue | money }}</td>
                  <td><app-badge [value]="p.active ? p.stockStatus : 'INACTIVE'" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="page()" [size]="size" [total]="total()" [totalPages]="totalPages()" (pageChange)="page.set($event)" />
      } @else if (products.isLoading()) {
        <div class="p-4 space-y-2">@for (i of [1, 2, 3, 4, 5]; track i) {<div class="skeleton h-12"></div>}</div>
      } @else {
        <app-empty-state title="No products match" hint="Try a different search or clear the filters." />
      }
    </div>

    @if (editing() !== undefined) {
      <app-product-form [product]="editing() ?? null" (closed)="editing.set(undefined)" (saved)="onSaved($event)" />
    }
  `,
})
export default class ProductsPage {
  private readonly api = inject(InventoryApi);
  private readonly router = inject(Router);
  private readonly download = inject(DownloadService);
  private readonly auth = inject(AuthService);

  protected readonly size = 15;
  protected readonly q = signal('');
  protected readonly categoryId = signal('');
  protected readonly lowStock = signal(false);
  protected readonly page = signal(0);
  /** undefined = closed, null = new, product = edit */
  protected readonly editing = signal<ProductView | null | undefined>(undefined);
  private readonly search = debounced(this.q);

  protected readonly categories = this.api.categories();
  protected readonly products = this.api.products(() => ({
    q: this.search(),
    categoryId: this.categoryId(),
    lowStock: this.lowStock() || null,
    page: this.page(),
    size: this.size,
  }));
  protected readonly rows = computed(() => (this.products.hasValue() ? this.products.value().content : []));
  protected readonly total = computed(() => (this.products.hasValue() ? this.products.value().totalElements : 0));
  protected readonly totalPages = computed(() => (this.products.hasValue() ? this.products.value().totalPages : 0));
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'MANAGER', 'WAREHOUSE']));

  protected setQ(v: string): void {
    this.q.set(v);
    this.page.set(0);
  }
  protected setCategory(v: string): void {
    this.categoryId.set(v);
    this.page.set(0);
  }
  protected toggleLow(): void {
    this.lowStock.update((v) => !v);
    this.page.set(0);
  }
  protected openForm(p: ProductView | null): void {
    this.editing.set(p);
  }
  protected open(p: ProductView): void {
    void this.router.navigate(['/inventory/products', p.id]);
  }
  protected onSaved(p: ProductView): void {
    this.editing.set(undefined);
    this.products.reload();
    void this.router.navigate(['/inventory/products', p.id]);
  }
  protected export(): void {
    this.download.save('/products/export', 'products.csv');
  }
}
