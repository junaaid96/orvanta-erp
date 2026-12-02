import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { Subject, debounceTime, distinctUntilChanged, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { InventoryApi } from '../../core/api/inventory.api';
import { ProductView } from '../../core/api/models';
import { MoneyPipe } from '../util/pipes';
import { Icon } from './icon';

/** Type-ahead product search used by order forms. Emits the chosen product. */
@Component({
  selector: 'app-product-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, MoneyPipe],
  host: { class: 'block relative' },
  template: `
    <label class="relative block">
      <span class="sr-only">Add product</span>
      <app-icon name="search" class="absolute left-3 top-1/2 -translate-y-1/2 text-muted" [size]="16" />
      <input
        class="input pl-9"
        placeholder="Search products by name, SKU or barcode to add a line…"
        [value]="query()"
        (input)="onInput($event)"
        (focus)="open.set(true)"
        (blur)="close()"
        data-testid="product-picker"
      />
    </label>
    @if (open() && results().length) {
      <ul class="absolute z-30 mt-1 w-full card shadow-xl max-h-72 overflow-auto py-1">
        @for (p of results(); track p.id) {
          <li>
            <button type="button" class="w-full text-left px-3 py-2 hover:bg-surface-2 flex items-center justify-between gap-3" (mousedown)="choose(p)">
              <span class="min-w-0">
                <span class="block truncate font-medium text-sm">{{ p.name }}</span>
                <span class="block text-xs text-muted font-mono">{{ p.sku }} · {{ p.onHand }} {{ p.unit }} on hand</span>
              </span>
              <span class="text-sm tabular-nums">{{ p.salePrice | money }}</span>
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class ProductPicker {
  readonly picked = output<ProductView>();
  private readonly api = inject(InventoryApi);
  private readonly terms = new Subject<string>();

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly results = signal<ProductView[]>([]);

  constructor() {
    this.terms
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((q) => this.api.searchProducts(q)),
        takeUntilDestroyed(),
      )
      .subscribe((page) => this.results.set(page.content));
    this.terms.next('');
  }

  protected onInput(event: Event): void {
    const q = (event.target as HTMLInputElement).value;
    this.query.set(q);
    this.open.set(true);
    this.terms.next(q);
  }

  protected choose(p: ProductView): void {
    this.picked.emit(p);
    this.query.set('');
    this.open.set(false);
    this.terms.next('');
  }

  protected close(): void {
    setTimeout(() => this.open.set(false), 120);
  }
}
