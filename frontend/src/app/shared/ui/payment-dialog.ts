import { ChangeDetectionStrategy, Component, OnInit, input, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PAYMENT_METHODS, PaymentMethod, PaymentRequest } from '../../core/api/models';
import { today } from '../util/format';
import { HumanizePipe, MoneyPipe } from '../util/pipes';
import { Modal } from './modal';

/** Record a payment against an invoice (incoming) or a purchase order (outgoing). */
@Component({
  selector: 'app-payment-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, ReactiveFormsModule, HumanizePipe, MoneyPipe],
  template: `
    <app-modal [title]="title()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4" data-testid="payment-form">
        <p class="text-sm text-muted">Outstanding: <span class="font-medium text-ink">{{ max() | money }}</span></p>
        <div class="grid grid-cols-2 gap-4">
          <div><label class="label" for="pay-amount">Amount (base currency)</label><input id="pay-amount" type="number" step="0.01" class="input" formControlName="amount" data-testid="pay-amount" /></div>
          <div>
            <label class="label" for="pay-method">Method</label>
            <select id="pay-method" class="input" formControlName="method">
              @for (m of methods; track m) {
                <option [value]="m">{{ m | humanize }}</option>
              }
            </select>
          </div>
          <div><label class="label" for="pay-date">Date</label><input id="pay-date" type="date" class="input" formControlName="paymentDate" /></div>
          <div><label class="label" for="pay-ref">Reference</label><input id="pay-ref" class="input" formControlName="reference" placeholder="Cheque / txn no." /></div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="form.invalid" data-testid="pay-submit">Record payment</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class PaymentDialog implements OnInit {
  readonly title = input('Record payment');
  readonly max = input.required<number>();
  readonly closed = output<void>();
  readonly submitted = output<PaymentRequest>();
  protected readonly methods = PAYMENT_METHODS;

  protected readonly form = new FormGroup({
    amount: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0.01)] }),
    method: new FormControl<PaymentMethod>('BANK_TRANSFER', { nonNullable: true }),
    paymentDate: new FormControl(today(), { nonNullable: true }),
    reference: new FormControl<string | null>(null),
  });

  ngOnInit(): void {
    this.form.controls.amount.setValue(Number(this.max()));
    this.form.controls.amount.addValidators(Validators.max(Number(this.max())));
  }

  protected submit(): void {
    if (this.form.valid) this.submitted.emit(this.form.getRawValue());
  }
}
