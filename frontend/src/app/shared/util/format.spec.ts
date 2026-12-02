import { describe, expect, it } from 'vitest';
import { formatMoney, humanize, isoDate } from './format';

describe('format helpers', () => {
  it('formats money with the taka sign and two decimals', () => {
    expect(formatMoney(1234.5)).toBe('৳1,234.50');
    expect(formatMoney(null)).toBe('৳0.00');
    expect(formatMoney(10, false)).toBe('10.00');
  });

  it('humanizes enum constants', () => {
    expect(humanize('PARTIALLY_PAID')).toBe('Partially paid');
    expect(humanize(undefined)).toBe('');
  });

  it('produces local ISO dates', () => {
    expect(isoDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
