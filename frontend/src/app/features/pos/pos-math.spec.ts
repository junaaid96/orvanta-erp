import { describe, expect, it } from 'vitest';
import { pointsFor, priceCart, quickTenders } from './pos-math';

describe('priceCart (mirrors PosCalculator.java)', () => {
  it('applies line discount, then cart discount, then tax', () => {
    const t = priceCart([{ unitPrice: 100, quantity: 3, discountPct: 10, taxRate: 10 }], 20, 0);
    expect(t.gross).toBe(300);
    expect(t.lineDiscount).toBe(30);
    expect(t.net).toBe(250);
    expect(t.tax).toBe(25);
    expect(t.total).toBe(275);
    expect(t.error).toBeNull();
  });

  it('spreads the cart discount pro-rata and adds up to the cent', () => {
    const t = priceCart(
      [
        { unitPrice: 10, quantity: 1, discountPct: 0, taxRate: 0 },
        { unitPrice: 20, quantity: 1, discountPct: 0, taxRate: 15 },
        { unitPrice: 70, quantity: 1, discountPct: 0, taxRate: 5 },
      ],
      10,
      0.01,
    );
    expect(t.lines.map((l) => l.net)).toEqual([9, 18, 62.99]);
    expect(t.lines[1].tax).toBe(2.7);
    expect(t.net).toBe(89.99);
    expect(t.total).toBe(Math.round((t.net + t.tax) * 100) / 100);
  });

  it('flags discounts larger than the cart', () => {
    expect(priceCart([{ unitPrice: 10, quantity: 1, discountPct: 0, taxRate: 0 }], 11, 0).error).toContain('exceed');
  });
});

describe('tenders and points', () => {
  it('suggests exact and round notes', () => {
    expect(quickTenders(275)).toEqual([275, 300, 500, 1000]);
  });
  it('awards a point per 100', () => {
    expect(pointsFor(275)).toBe(2);
    expect(pointsFor(99.99)).toBe(0);
  });
});
