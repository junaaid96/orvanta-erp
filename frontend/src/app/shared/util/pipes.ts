import { Pipe, PipeTransform, inject } from '@angular/core';
import { CurrencyStore } from '../../core/state/currency.store';
import { formatMoney, humanize, relativeTime } from './format';

/** Formats base-currency amounts in the user's selected display currency (impure: reacts to the switcher). */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly currency = inject(CurrencyStore);
  transform(value: number | null | undefined, symbol = true): string {
    return this.currency.format(value, symbol);
  }
}

/** Base-currency (taka) amounts, for till screens and printed receipts where the display-currency switch must not apply. */
@Pipe({ name: 'taka' })
export class TakaPipe implements PipeTransform {
  transform(value: number | null | undefined, symbol = true): string {
    return formatMoney(value, symbol);
  }
}

@Pipe({ name: 'compact', pure: false })
export class CompactPipe implements PipeTransform {
  private readonly currency = inject(CurrencyStore);
  transform(value: number | null | undefined): string {
    return this.currency.compact(value);
  }
}

@Pipe({ name: 'humanize' })
export class HumanizePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return humanize(value);
  }
}

@Pipe({ name: 'ago' })
export class AgoPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return value ? relativeTime(value) : '';
  }
}
