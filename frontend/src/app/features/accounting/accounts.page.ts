import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AccountingApi } from '../../core/api/accounting.api';
import { AccountType, AccountView } from '../../core/api/models';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/state/toast.service';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { HumanizePipe, MoneyPipe } from '../../shared/util/pipes';

const TYPES: AccountType[] = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];

@Component({
  selector: 'app-accounts-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Modal, ReactiveFormsModule, MoneyPipe, HumanizePipe],
  template: `
    <app-page-header eyebrow="Accounting" title="Chart of accounts" subtitle="Balances are computed from the immutable journal. Click an account to open its ledger.">
      @if (canEdit()) {
        <button type="button" class="btn btn-primary" (click)="open.set(true)"><app-icon name="plus" [size]="16" />New account</button>
      }
    </app-page-header>
    <div class="grid xl:grid-cols-2 gap-4">
      @for (g of groups(); track g.type) {
        <div class="card">
          <div class="flex items-center justify-between px-5 py-4 border-b border-line">
            <h2 class="font-display font-semibold">{{ g.type | humanize }}</h2>
            <span class="font-display font-semibold tabular-nums">{{ g.total | money }}</span>
          </div>
          <table class="table">
            <tbody>
              @for (a of g.accounts; track a.id) {
                <tr class="row-link" (click)="ledger(a)">
                  <td class="font-mono text-xs w-20">{{ a.code }}</td>
                  <td>{{ a.name }}@if (a.system) {<span class="ml-2 text-[10px] text-muted uppercase">system</span>}</td>
                  <td class="num font-medium">{{ a.balance | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
    @if (open()) {
      <app-modal title="New account" (closed)="open.set(false)">
        <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4">
          <div class="grid grid-cols-3 gap-3">
            <div><label class="label" for="a-code">Code</label><input id="a-code" class="input font-mono" formControlName="code" placeholder="6950" /></div>
            <div class="col-span-2"><label class="label" for="a-name">Name</label><input id="a-name" class="input" formControlName="name" /></div>
          </div>
          <div>
            <label class="label" for="a-type">Type</label>
            <select id="a-type" class="input" formControlName="type">
              @for (t of types; track t) {
                <option [value]="t">{{ t | humanize }}</option>
              }
            </select>
          </div>
          <div><label class="label" for="a-desc">Description</label><input id="a-desc" class="input" formControlName="description" /></div>
          <div class="flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="open.set(false)">Cancel</button><button class="btn btn-primary" type="submit">Create</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class AccountsPage {
  private readonly api = inject(AccountingApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly types = TYPES;
  protected readonly accounts = this.api.accounts();
  protected readonly open = signal(false);
  protected readonly canEdit = computed(() => this.auth.hasAnyRole(['ADMIN', 'ACCOUNTANT']));
  protected readonly groups = computed(() =>
    TYPES.map((type) => {
      const accounts = this.accounts.value().filter((a) => a.type === type);
      return { type, accounts, total: accounts.reduce((s, a) => s + Number(a.balance), 0) };
    }),
  );

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{4}$/)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    type: new FormControl<AccountType>('EXPENSE', { nonNullable: true }),
    description: new FormControl<string | null>(null),
  });

  protected ledger(a: AccountView): void {
    void this.router.navigate(['/accounting/reports'], { queryParams: { tab: 'ledger', code: a.code } });
  }

  protected save(): void {
    if (this.form.invalid) {
      this.toast.error('Use a 4-digit code and a name.');
      return;
    }
    this.api.createAccount(this.form.getRawValue()).subscribe(() => {
      this.toast.success('Account created');
      this.open.set(false);
      this.form.reset({ type: 'EXPENSE' });
      this.accounts.reload();
    });
  }
}
