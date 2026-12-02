import { describe, expect, it } from 'vitest';
import { EditableLine, lineTotals } from './line-items';

const line = (quantity: number, price: number, discountPct = 0, taxRate = 0): EditableLine => ({
  productId: 1,
  sku: 'X',
  name: 'X',
  unit: 'pcs',
  onHand: 0,
  quantity,
  price,
  discountPct,
  taxRate,
});

describe('lineTotals', () => {
  it('applies discount before tax, matching the backend', () => {
    const t = lineTotals([line(10, 100, 5, 10)], true);
    expect(t.subtotal).toBe(1000);
    expect(t.discount).toBeCloseTo(50);
    expect(t.tax).toBeCloseTo(95);
    expect(t.total).toBeCloseTo(1045);
  });

  it('ignores tax for purchase documents', () => {
    expect(lineTotals([line(2, 50, 0, 15)], false).total).toBe(100);
  });
});
