import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { ProductView } from '../../core/api/models';
import { MoneyPipe } from '../util/pipes';
import { Icon } from './icon';
import { ProductPicker } from './product-picker';

export interface EditableLine {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  /** unit price for sales, unit cost for purchases */
  price: number;
  discountPct: number;
  taxRate: number;
  onHand: number;
}

export function lineNet(l: EditableLine): number {
  return l.quantity * l.price * (1 - (l.discountPct || 0) / 100);
}

export function lineTotals(lines: EditableLine[], withTax: boolean) {
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.price, 0);
  const net = lines.reduce((s, l) => s + lineNet(l), 0);
  const tax = withTax ? lines.reduce((s, l) => s + (lineNet(l) * l.taxRate) / 100, 0) : 0;
  return { subtotal, discount: subtotal - net, tax, total: net + tax };
}

/** Editable document lines shared by sales and purchase order forms (DRY). */
@Component({
  selector: 'app-line-items',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductPicker, Icon, MoneyPipe],
  template: `
    <div class="card">
      <div class="p-4 border-b border-line"><app-product-picker (picked)="add($event)" /></div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Product</th><th class="num w-28">Qty</th><th class="num w-36">{{ mode() === 'sale' ? 'Unit price' : 'Unit cost' }}</th>
              @if (mode() === 'sale') {
                <th class="num w-24">Disc %</th><th class="num">Tax</th>
              }
              <th class="num">Line total</th><th class="w-10"></th>
            </tr>
          </thead>
          <tbody>
            @for (l of lines(); track l.productId; let i = $index) {
              <tr>
                <td>
                  <p class="font-medium">{{ l.name }}</p>
                  <p class="text-xs text-muted"><span class="font-mono">{{ l.sku }}</span> · {{ l.onHand }} {{ l.unit }} on hand</p>
                </td>
                <td class="num"><input type="number" min="1" class="input !h-9 text-right" [value]="l.quantity" (input)="patch(i, 'quantity', $any($event.target).value)" [attr.aria-label]="'Quantity for ' + l.name" /></td>
                <td class="num"><input type="number" min="0" step="0.01" class="input !h-9 text-right" [value]="l.price" (input)="patch(i, 'price', $any($event.target).value)" [attr.aria-label]="'Price for ' + l.name" /></td>
                @if (mode() === 'sale') {
                  <td class="num"><input type="number" min="0" max="100" class="input !h-9 text-right" [value]="l.discountPct" (input)="patch(i, 'discountPct', $any($event.target).value)" [attr.aria-label]="'Discount for ' + l.name" /></td>
                  <td class="num text-muted text-xs">{{ l.taxRate }}%</td>
                }
                <td class="num font-medium">{{ net(l) | money }}</td>
                <td><button type="button" class="btn-icon" (click)="remove(i)" [attr.aria-label]="'Remove ' + l.name"><app-icon name="x" [size]="15" /></button></td>
              </tr>
            } @empty {
              <tr><td [attr.colspan]="mode() === 'sale' ? 7 : 5" class="text-center text-muted py-10">Search above to add products.</td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="flex justify-end p-4 border-t border-line">
        <dl class="w-72 text-sm space-y-1">
          <div class="flex justify-between"><dt class="text-muted">Subtotal</dt><dd class="tabular-nums">{{ totals().subtotal | money }}</dd></div>
          @if (mode() === 'sale') {
            <div class="flex justify-between"><dt class="text-muted">Discount</dt><dd class="tabular-nums">-{{ totals().discount | money }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">Tax</dt><dd class="tabular-nums">{{ totals().tax | money }}</dd></div>
          }
          <div class="flex justify-between font-display text-lg font-semibold pt-2 border-t border-line"><dt>Total</dt><dd class="tabular-nums" data-testid="doc-total">{{ totals().total | money }}</dd></div>
        </dl>
      </div>
    </div>
  `,
})
export class LineItems {
  readonly mode = input<'sale' | 'purchase'>('sale');
  readonly lines = model<EditableLine[]>([]);
  protected readonly totals = computed(() => lineTotals(this.lines(), this.mode() === 'sale'));

  protected net(l: EditableLine): number {
    return lineNet(l);
  }

  protected add(p: ProductView): void {
    const existing = this.lines().findIndex((l) => l.productId === p.id);
    if (existing >= 0) {
      this.patch(existing, 'quantity', String(this.lines()[existing].quantity + 1));
      return;
    }
    this.lines.update((ls) => [
      ...ls,
      {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        quantity: 1,
        price: Number(this.mode() === 'sale' ? p.salePrice : p.costPrice),
        discountPct: 0,
        taxRate: Number(p.taxRate),
        onHand: p.onHand,
      },
    ]);
  }

  protected patch(index: number, field: 'quantity' | 'price' | 'discountPct', raw: string): void {
    const value = Math.max(0, Number(raw) || 0);
    this.lines.update((ls) => ls.map((l, i) => (i === index ? { ...l, [field]: value } : l)));
  }

  protected remove(index: number): void {
    this.lines.update((ls) => ls.filter((_, i) => i !== index));
  }
}
