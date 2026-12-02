import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, signal, viewChild } from '@angular/core';
import { POS_PAYMENT_METHODS, PosPaymentMethod, PosPaymentRequest } from '../../core/api/models';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { HumanizePipe, TakaPipe } from '../../shared/util/pipes';
import { quickTenders } from './pos-math';

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Split tender: any mix of cash, card and mobile wallet. Only cash can be over-tendered; the excess is change. */
@Component({
  selector: 'app-pos-payment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, Icon, HumanizePipe, TakaPipe],
  template: `
    <app-modal title="Take payment" width="sm:max-w-xl" (closed)="closed.emit()">
      <div class="space-y-4" data-testid="payment-dialog">
        <div class="grid grid-cols-3 gap-3 text-center">
          <div class="rounded-xl bg-surface-2 p-3"><p class="label">Total</p><p class="font-display text-xl font-semibold" data-testid="pay-total">{{ total() | taka }}</p></div>
          <div class="rounded-xl bg-surface-2 p-3"><p class="label">Remaining</p><p class="font-display text-xl font-semibold" data-testid="pay-remaining">{{ remaining() | taka }}</p></div>
          <div class="rounded-xl p-3" [class]="change() > 0 ? 'bg-pos/15 text-pos' : 'bg-surface-2'"><p class="label">Change</p><p class="font-display text-xl font-semibold" data-testid="pay-change">{{ change() | taka }}</p></div>
        </div>

        <div class="flex gap-2" role="tablist">
          @for (m of methods; track m) {
            <button type="button" role="tab" class="chip flex-1 justify-center h-10 text-sm" [class.active]="method() === m" [attr.aria-selected]="method() === m" (click)="pick(m)" [attr.data-testid]="'pay-method-' + m">
              <app-icon [name]="m === 'CASH' ? 'coins' : m === 'CARD' ? 'wallet' : 'scan'" [size]="15" />{{ m | humanize }}
            </button>
          }
        </div>

        <div class="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
          <div>
            <label class="label" for="pay-amount">Amount</label>
            <input #amountBox id="pay-amount" type="number" min="0" step="0.01" class="input h-11 text-lg font-mono" [value]="amount()" (input)="amount.set(+$any($event.target).value)" (keydown.enter)="enter($event)" data-testid="pay-amount" />
          </div>
          <div>
            <label class="label" for="pay-ref">{{ method() === 'CASH' ? 'Note' : method() === 'CARD' ? 'Card / approval no.' : 'Wallet TRX id' }}</label>
            <input id="pay-ref" class="input h-11" [value]="reference()" (input)="reference.set($any($event.target).value)" [placeholder]="method() === 'MOBILE_WALLET' ? 'bKash / Nagad TRX' : ''" data-testid="pay-ref" />
          </div>
          <button type="button" class="btn btn-ghost h-11" (click)="addCurrent()" [disabled]="!canAdd()" data-testid="pay-add"><app-icon name="plus" [size]="15" />Add</button>
        </div>
        @if (method() === 'CASH') {
          <div class="flex flex-wrap gap-2">
            @for (q of tenders(); track q; let i = $index) {
              <button type="button" class="chip h-9" (click)="addCash(q)" [attr.data-testid]="'quick-tender-' + i">{{ q | taka }}</button>
            }
          </div>
        }
        @if (method() !== 'CASH' && wouldOverpay()) {
          <p class="text-sm text-neg">Card and wallet payments cannot exceed what is left to pay.</p>
        }

        @if (payments().length) {
          <div class="rounded-xl border border-line divide-y divide-line" data-testid="pay-lines">
            @for (p of payments(); track $index; let i = $index) {
              <div class="flex items-center justify-between px-3 py-2 text-sm">
                <span>{{ p.method | humanize }} @if (p.reference) { <span class="text-muted">· {{ p.reference }}</span> }</span>
                <span class="flex items-center gap-2 font-mono">{{ p.amount | taka }}
                  <button type="button" class="btn-icon" (click)="removeAt(i)" aria-label="Remove payment"><app-icon name="x" [size]="14" /></button>
                </span>
              </div>
            }
          </div>
        }

        <div class="flex justify-between items-center pt-2">
          <p class="text-xs text-muted">Enter adds the amount · Enter again completes</p>
          <div class="flex gap-2">
            <button type="button" class="btn btn-ghost" (click)="closed.emit()">Back to cart</button>
            <button type="button" class="btn btn-primary h-11 px-6" [disabled]="!covered() || busy()" (click)="complete()" data-testid="pay-complete">
              <app-icon name="check" [size]="16" />{{ busy() ? 'Completing…' : 'Complete sale' }}
            </button>
          </div>
        </div>
      </div>
    </app-modal>
  `,
})
export class PosPaymentDialog {
  readonly total = input.required<number>();
  readonly busy = input(false);
  readonly closed = output<void>();
  readonly paid = output<PosPaymentRequest[]>();
  private readonly amountBox = viewChild<ElementRef<HTMLInputElement>>('amountBox');

  protected readonly methods = POS_PAYMENT_METHODS;
  protected readonly method = signal<PosPaymentMethod>('CASH');
  protected readonly amount = signal(0);
  protected readonly reference = signal('');
  protected readonly payments = signal<PosPaymentRequest[]>([]);

  protected readonly paidSoFar = computed(() => round2(this.payments().reduce((a, p) => a + p.amount, 0)));
  protected readonly remaining = computed(() => Math.max(0, round2(this.total() - this.paidSoFar())));
  protected readonly change = computed(() => Math.max(0, round2(this.paidSoFar() - this.total())));
  protected readonly covered = computed(() => this.paidSoFar() >= round2(this.total()) && this.payments().length > 0);
  protected readonly tenders = computed(() => quickTenders(this.remaining()));
  protected readonly wouldOverpay = computed(() => this.method() !== 'CASH' && round2(this.amount()) > this.remaining());
  protected readonly canAdd = computed(() => this.amount() > 0 && !this.wouldOverpay() && this.remaining() > 0);

  constructor() {
    afterNextRender(() => {
      this.amount.set(this.remaining());
      this.amountBox()?.nativeElement.select();
    });
  }

  protected pick(m: PosPaymentMethod): void {
    this.method.set(m);
    this.amount.set(this.remaining());
    this.reference.set('');
  }

  protected addCash(value: number): void {
    this.method.set('CASH');
    this.push({ method: 'CASH', amount: round2(value), reference: null });
  }

  protected addCurrent(): void {
    if (!this.canAdd()) return;
    this.push({ method: this.method(), amount: round2(this.amount()), reference: this.reference().trim() || null });
  }

  private push(p: PosPaymentRequest): void {
    this.payments.update((list) => [...list, p]);
    this.reference.set('');
    this.amount.set(this.remaining());
    this.amountBox()?.nativeElement.select();
  }

  protected removeAt(i: number): void {
    this.payments.update((list) => list.filter((_, j) => j !== i));
    this.amount.set(this.remaining());
  }

  protected enter(event: Event): void {
    event.preventDefault();
    if (this.covered()) this.complete();
    else this.addCurrent();
  }

  protected complete(): void {
    if (this.covered() && !this.busy()) this.paid.emit(this.payments());
  }
}
