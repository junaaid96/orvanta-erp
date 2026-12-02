import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { API } from '../api/http-utils';
import { CurrencyView } from '../api/models';
import { formatCompactIn, formatMoneyIn } from '../../shared/util/format';

const KEY = 'orvanta.currency';
const BASE: CurrencyView = { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', rateToBase: 1, base: true, active: true, updatedAt: '' };

/**
 * Multi-currency display. The ledger is kept in the base currency; this store converts amounts for display
 * using the FX table maintained in Settings, so every screen, chart and report can be read in USD, EUR, etc.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyStore {
  private readonly http = inject(HttpClient);
  readonly currencies = signal<CurrencyView[]>([BASE]);
  readonly code = signal<string>(localStorage.getItem(KEY) ?? 'BDT');
  readonly current = computed(() => this.currencies().find((c) => c.code === this.code()) ?? this.base());
  readonly base = computed(() => this.currencies().find((c) => c.base) ?? BASE);

  load(): void {
    this.http.get<CurrencyView[]>(`${API}/settings/currencies`).subscribe((list) => {
      const active = list.filter((c) => c.active);
      this.currencies.set(active.length ? active : [BASE]);
      if (!active.some((c) => c.code === this.code())) this.code.set(this.base().code);
    });
  }

  select(code: string): void {
    this.code.set(code);
    localStorage.setItem(KEY, code);
  }

  convert(value: number | null | undefined): number {
    const rate = Number(this.current().rateToBase) || 1;
    return Number(value ?? 0) / rate;
  }

  format(value: number | null | undefined, symbol = true): string {
    return formatMoneyIn(this.convert(value), symbol ? this.current().symbol : '');
  }

  compact(value: number | null | undefined): string {
    return formatCompactIn(this.convert(value), this.current().symbol);
  }
}
