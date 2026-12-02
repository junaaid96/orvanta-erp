const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const CURRENCY = 'BDT';

export function formatMoney(value: number | null | undefined, symbol = true): string {
  return formatMoneyIn(Number(value ?? 0), symbol ? '৳' : '');
}

export function formatMoneyIn(value: number, symbol: string): string {
  const v = Number(value ?? 0);
  const sign = v < 0 ? '-' : '';
  return `${sign}${symbol}${money.format(Math.abs(v))}`;
}

export function formatCompact(value: number | null | undefined): string {
  return formatCompactIn(Number(value ?? 0), '৳');
}

export function formatCompactIn(value: number, symbol: string): string {
  const v = Number(value ?? 0);
  return `${v < 0 ? '-' : ''}${symbol}${compact.format(Math.abs(v))}`;
}

/** "PARTIALLY_PAID" -> "Partially paid" */
export function humanize(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const s = value.replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function today(): string {
  return isoDate(new Date());
}

export function isoDate(d: Date): string {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function daysAgo(days: number): string {
  return isoDate(new Date(Date.now() - days * 86400000));
}

export function relativeTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}
