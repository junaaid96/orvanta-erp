/**
 * Till maths, mirroring PosCalculator.java exactly (integer cents, half-up): line discount % → cart discount and loyalty
 * redemption spread pro-rata over line nets → tax per line on the final net. The server re-prices and is authoritative.
 */
export interface PriceLine {
  unitPrice: number;
  quantity: number;
  discountPct: number;
  taxRate: number;
}
export interface PricedLine {
  gross: number;
  lineDiscount: number;
  net: number;
  tax: number;
  total: number;
}
export interface CartTotals {
  lines: PricedLine[];
  gross: number;
  lineDiscount: number;
  cartDiscount: number;
  loyaltyDiscount: number;
  net: number;
  tax: number;
  total: number;
  /** Set when the discounts exceed the cart value; checkout is blocked. */
  error: string | null;
}

const cents = (v: number) => Math.round((Number(v) || 0) * 100);
const roundHalfUp = (v: number) => Math.sign(v) * Math.round(Math.abs(v) + 1e-9);

export function priceCart(lines: PriceLine[], cartDiscount: number, loyaltyDiscount: number): CartTotals {
  const gross = lines.map((l) => cents(l.unitPrice) * Math.max(0, Math.trunc(l.quantity)));
  const disc = lines.map((l, i) => roundHalfUp((gross[i] * Math.min(100, Math.max(0, l.discountPct || 0))) / 100));
  const after = gross.map((g, i) => g - disc[i]);
  const sumAfter = after.reduce((a, b) => a + b, 0);
  const cart = Math.max(0, cents(cartDiscount));
  const loyalty = Math.max(0, cents(loyaltyDiscount));
  const spread = cart + loyalty;
  const error = spread > sumAfter && lines.length ? 'Discounts cannot exceed the cart value' : null;
  const effectiveSpread = Math.min(spread, sumAfter);
  let allocated = 0;
  const priced: PricedLine[] = lines.map((l, i) => {
    const share =
      i === lines.length - 1 ? effectiveSpread - allocated : sumAfter === 0 ? 0 : roundHalfUp((effectiveSpread * after[i]) / sumAfter);
    allocated += share;
    const net = after[i] - share;
    const tax = roundHalfUp((net * (l.taxRate || 0)) / 100);
    return { gross: gross[i] / 100, lineDiscount: disc[i] / 100, net: net / 100, tax: tax / 100, total: (net + tax) / 100 };
  });
  const sum = (f: (p: PricedLine) => number) => Math.round(priced.reduce((a, p) => a + cents(f(p)), 0)) / 100;
  return {
    lines: priced,
    gross: sum((p) => p.gross),
    lineDiscount: sum((p) => p.lineDiscount),
    cartDiscount: cart / 100,
    loyaltyDiscount: loyalty / 100,
    net: sum((p) => p.net),
    tax: sum((p) => p.tax),
    total: sum((p) => p.total),
    error,
  };
}

/** Cash quick-tender suggestions: exact, then the next round notes. */
export function quickTenders(due: number): number[] {
  const out = new Set<number>([Math.round(due * 100) / 100]);
  for (const step of [100, 500, 1000]) {
    const v = Math.ceil(due / step) * step;
    if (v > due) out.add(v);
  }
  return [...out].slice(0, 4);
}

/** Loyalty: one point per full 100 paid (mirrors PosCalculator.pointsEarned). */
export function pointsFor(total: number): number {
  return total > 0 ? Math.floor(total / 100) : 0;
}

/** Scanner input: our own QR labels carry an "orvanta:product:" prefix; plain barcodes and SKUs pass through. */
export function normalizeScan(raw: string): string {
  const v = raw.trim();
  return v.startsWith('orvanta:product:') ? v.slice('orvanta:product:'.length) : v;
}
