import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { humanize } from '../util/format';

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'slate' | 'violet';

/** Maps every status/enum the backend emits to a colour tone, in one place. */
const TONES: Record<string, Tone> = {
  // generic
  ACTIVE: 'green',
  INACTIVE: 'slate',
  // stock
  IN_STOCK: 'green',
  LOW: 'amber',
  OUT: 'red',
  // sales orders
  DRAFT: 'slate',
  CONFIRMED: 'blue',
  DELIVERED: 'violet',
  INVOICED: 'green',
  CANCELLED: 'red',
  // invoices
  ISSUED: 'blue',
  PARTIALLY_PAID: 'amber',
  PAID: 'green',
  CREDITED: 'slate',
  OVERDUE: 'red',
  // purchase orders
  PENDING_APPROVAL: 'amber',
  APPROVED: 'blue',
  PARTIALLY_RECEIVED: 'violet',
  RECEIVED: 'green',
  REJECTED: 'red',
  // urgency / severity
  CRITICAL: 'red',
  HIGH: 'red',
  MEDIUM: 'amber',
  OK: 'green',
  WARNING: 'amber',
  INFO: 'blue',
  // movements
  RECEIPT: 'green',
  SHIPMENT: 'blue',
  ADJUSTMENT: 'amber',
  TRANSFER_IN: 'violet',
  TRANSFER_OUT: 'violet',
  RETURN_IN: 'amber',
  OPENING: 'slate',
  // hr & payroll
  PROBATION: 'amber',
  TERMINATED: 'red',
  PENDING: 'amber',
  POSTED: 'green',
  ANNUAL: 'blue',
  SICK: 'violet',
  CASUAL: 'slate',
  UNPAID: 'amber',
  // projects
  PLANNED: 'slate',
  ON_HOLD: 'amber',
  COMPLETED: 'green',
  TODO: 'slate',
  IN_PROGRESS: 'blue',
  REVIEW: 'violet',
  DONE: 'green',
  PRIORITY_LOW: 'slate',
  PRIORITY_MEDIUM: 'amber',
  PRIORITY_HIGH: 'red',
  ON_TRACK: 'green',
  AT_RISK: 'amber',
  OVER_BUDGET: 'red',
  CLOSED: 'slate',
  // point of sale
  OPEN: 'green',
  PARTIALLY_REFUNDED: 'amber',
  REFUNDED: 'red',
};

@Component({
  selector: 'app-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [attr.data-tone]="tone()"><span class="dot"></span>{{ text() }}</span>`,
})
export class Badge {
  readonly value = input.required<string>();
  readonly label = input<string>();
  protected readonly tone = computed(() => TONES[this.value()] ?? 'slate');
  protected readonly text = computed(() => this.label() ?? humanize(this.value()));
}
