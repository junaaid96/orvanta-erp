import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { PosApi } from '../../core/api/pos.api';
import { PosCustomer, PosHeldCart } from '../../core/api/models';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { TakaPipe } from '../../shared/util/pipes';
import { debounced } from '../../shared/util/signals';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';

/** Find a customer by name / phone / email, or quick-add a walk-in so they start earning points. */
@Component({
  selector: 'app-pos-customer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, Icon],
  template: `
    <app-modal title="Customer & loyalty" (closed)="closed.emit()">
      @if (!adding()) {
        <div class="space-y-3" data-testid="customer-dialog">
          <input #q class="input h-11" placeholder="Search name, phone, email or code…" [value]="query()" (input)="query.set($any($event.target).value)" data-testid="customer-search" />
          <div class="max-h-72 overflow-auto rounded-xl border border-line divide-y divide-line">
            @for (c of results(); track c.id) {
              <button type="button" class="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-surface-2" (click)="picked.emit(c)" [attr.data-testid]="'customer-' + c.id">
                <span><span class="font-medium">{{ c.name }}</span> <span class="text-xs text-muted font-mono">{{ c.code }}</span><br /><span class="text-xs text-muted">{{ c.phone || c.email || '—' }}</span></span>
                <span class="text-xs font-semibold rounded-lg bg-accent/15 px-2 py-1">{{ c.loyaltyPoints }} pts</span>
              </button>
            } @empty {
              <p class="px-3 py-6 text-center text-sm text-muted">No match. Add them as a new customer.</p>
            }
          </div>
          <div class="flex justify-between">
            <button type="button" class="btn btn-ghost" (click)="picked.emit(null)">Walk-in (no customer)</button>
            <button type="button" class="btn btn-primary" (click)="startAdd()" data-testid="customer-new"><app-icon name="plus" [size]="15" />New customer</button>
          </div>
        </div>
      } @else {
        <form class="space-y-3" (submit)="save($event)" data-testid="customer-form">
          <div><label class="label" for="qc-name">Name</label><input id="qc-name" class="input" [value]="name()" (input)="name.set($any($event.target).value)" required data-testid="qc-name" /></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label" for="qc-phone">Phone</label><input id="qc-phone" class="input" [value]="phone()" (input)="phone.set($any($event.target).value)" data-testid="qc-phone" /></div>
            <div><label class="label" for="qc-email">Email</label><input id="qc-email" type="email" class="input" [value]="email()" (input)="email.set($any($event.target).value)" /></div>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="adding.set(false)">Back</button>
            <button type="submit" class="btn btn-primary" [disabled]="!name().trim() || saving()" data-testid="qc-save">Add & select</button>
          </div>
        </form>
      }
    </app-modal>
  `,
})
export class PosCustomerDialog {
  private readonly api = inject(PosApi);
  readonly closed = output<void>();
  readonly picked = output<PosCustomer | null>();
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('q');
  protected readonly query = signal('');
  protected readonly adding = signal(false);
  protected readonly saving = signal(false);
  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly email = signal('');
  protected readonly results = toSignal(
    toObservable(debounced(this.query, 200)).pipe(switchMap((q) => this.api.customers(q).pipe(catchError(() => of([] as PosCustomer[]))))),
    { initialValue: [] as PosCustomer[] },
  );

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected startAdd(): void {
    const q = this.query().trim();
    this.adding.set(true);
    if (/^[\d+\-\s]{6,}$/.test(q)) this.phone.set(q);
    else this.name.set(q);
  }

  protected save(event: Event): void {
    event.preventDefault();
    this.saving.set(true);
    this.api.addCustomer({ name: this.name().trim(), phone: this.phone().trim() || null, email: this.email().trim() || null }).subscribe({
      next: (c) => this.picked.emit(c),
      error: () => this.saving.set(false),
    });
  }
}

/** Parked carts on this register. */
@Component({
  selector: 'app-pos-held-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, Icon, TakaPipe, DatePipe],
  template: `
    <app-modal title="Parked sales" (closed)="closed.emit()">
      <div class="space-y-2" data-testid="held-dialog">
        @for (h of carts(); track h.id) {
          <div class="flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
            <div>
              <p class="font-medium">{{ h.label }}</p>
              <p class="text-xs text-muted">{{ h.itemCount }} items · {{ h.total | taka }} · {{ h.createdAt | date: 'HH:mm' }} · {{ h.cashier }}@if (h.customerName) { · {{ h.customerName }} }</p>
            </div>
            <div class="flex gap-1">
              <button type="button" class="btn btn-primary h-9" (click)="resumed.emit(h)" [attr.data-testid]="'resume-' + h.id"><app-icon name="undo" [size]="14" />Resume</button>
              <button type="button" class="btn-icon" (click)="discarded.emit(h)" aria-label="Discard parked sale"><app-icon name="x" [size]="15" /></button>
            </div>
          </div>
        } @empty {
          <p class="py-6 text-center text-sm text-muted">Nothing parked on this till.</p>
        }
      </div>
    </app-modal>
  `,
})
export class PosHeldDialog {
  readonly carts = input.required<PosHeldCart[]>();
  readonly closed = output<void>();
  readonly resumed = output<PosHeldCart>();
  readonly discarded = output<PosHeldCart>();
}

/** Cash paid in / taken out of the drawer. */
@Component({
  selector: 'app-pos-cash-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal],
  template: `
    <app-modal title="Cash in / out" (closed)="closed.emit()">
      <form class="space-y-3" (submit)="submit($event)" data-testid="cash-form">
        <div class="flex gap-2">
          <button type="button" class="chip flex-1 justify-center h-10" [class.active]="type() === 'IN'" (click)="type.set('IN')" data-testid="cash-type-IN">Cash in</button>
          <button type="button" class="chip flex-1 justify-center h-10" [class.active]="type() === 'OUT'" (click)="type.set('OUT')" data-testid="cash-type-OUT">Cash out</button>
        </div>
        <div><label class="label" for="cash-amount">Amount</label><input id="cash-amount" type="number" min="0.01" step="0.01" class="input" [value]="amount()" (input)="amount.set(+$any($event.target).value)" data-testid="cash-amount" /></div>
        <div><label class="label" for="cash-reason">Reason</label><input id="cash-reason" class="input" [value]="reason()" (input)="reason.set($any($event.target).value)" placeholder="Change top-up, safe drop, courier…" data-testid="cash-reason" /></div>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="amount() <= 0 || !reason().trim()" data-testid="cash-save">Record</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class PosCashDialog {
  readonly closed = output<void>();
  readonly saved = output<{ type: 'IN' | 'OUT'; amount: number; reason: string }>();
  protected readonly type = signal<'IN' | 'OUT'>('OUT');
  protected readonly amount = signal(0);
  protected readonly reason = signal('');

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.amount() > 0 && this.reason().trim()) this.saved.emit({ type: this.type(), amount: this.amount(), reason: this.reason().trim() });
  }
}

const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

/** Blind-friendly close: count notes, see over / short against the expected drawer before confirming the Z report. */
@Component({
  selector: 'app-pos-close-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, TakaPipe],
  template: `
    <app-modal title="Close register (Z report)" width="sm:max-w-xl" (closed)="closed.emit()">
      <form class="space-y-4" (submit)="submit($event)" data-testid="close-form">
        <div class="grid grid-cols-5 gap-2">
          @for (n of notes; track n; let i = $index) {
            <label class="text-xs text-muted">৳{{ n }}
              <input type="number" min="0" class="input h-9 mt-1" [value]="counts()[i] || ''" (input)="setCount(i, +$any($event.target).value)" [attr.aria-label]="'Count of ' + n + ' notes'" />
            </label>
          }
        </div>
        <div><label class="label" for="counted">Counted cash</label><input id="counted" type="number" min="0" step="0.01" class="input h-11 text-lg font-mono" [value]="counted()" (input)="counted.set(+$any($event.target).value)" data-testid="counted-cash" /></div>
        <div class="grid grid-cols-3 gap-3 text-center">
          <div class="rounded-xl bg-surface-2 p-3"><p class="label">Expected</p><p class="font-semibold" data-testid="expected-cash">{{ expected() | taka }}</p></div>
          <div class="rounded-xl bg-surface-2 p-3"><p class="label">Counted</p><p class="font-semibold">{{ counted() | taka }}</p></div>
          <div class="rounded-xl p-3" [class]="diff() === 0 ? 'bg-pos/15 text-pos' : 'bg-neg/15 text-neg'"><p class="label">{{ diff() >= 0 ? 'Over' : 'Short' }}</p><p class="font-semibold" data-testid="over-short">{{ diff() | taka }}</p></div>
        </div>
        <div><label class="label" for="close-note">Note</label><input id="close-note" class="input" [value]="note()" (input)="note.set($any($event.target).value)" /></div>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" data-testid="close-confirm">Close & print Z report</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class PosCloseDialog {
  readonly expected = input.required<number>();
  readonly closed = output<void>();
  readonly confirmed = output<{ counted: number; note: string | null }>();
  protected readonly notes = NOTES;
  protected readonly counts = signal<number[]>(NOTES.map(() => 0));
  protected readonly counted = signal(0);
  protected readonly note = signal('');
  protected readonly diff = computed(() => Math.round((this.counted() - this.expected()) * 100) / 100);

  protected setCount(i: number, value: number): void {
    this.counts.update((c) => c.map((v, j) => (j === i ? Math.max(0, Math.trunc(value) || 0) : v)));
    this.counted.set(this.counts().reduce((a, c, j) => a + c * NOTES[j], 0));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.confirmed.emit({ counted: this.counted(), note: this.note().trim() || null });
  }
}
