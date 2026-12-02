import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApi } from '../../core/api/admin.api';
import { CurrencyView } from '../../core/api/models';
import { CurrencyStore } from '../../core/state/currency.store';
import { ToastService } from '../../core/state/toast.service';
import { Badge } from '../../shared/ui/badge';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { PageHeader } from '../../shared/ui/page-header';
import { Timeline } from '../../shared/ui/timeline';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Badge, Icon, Modal, ReactiveFormsModule, Timeline],
  template: `
    <app-page-header eyebrow="Admin" title="Settings" subtitle="Company profile (printed on invoices), approval policy and the FX table that powers multi-currency views." />

    <div class="grid gap-5 xl:grid-cols-2">
      <section class="card p-5">
        <h2 class="font-display text-lg font-semibold mb-4">Company</h2>
        <form [formGroup]="form" (ngSubmit)="saveCompany()" class="grid sm:grid-cols-2 gap-4" data-testid="company-form">
          <div><label class="label" for="c-name">Trading name</label><input id="c-name" class="input" formControlName="name" data-testid="company-name" /></div>
          <div><label class="label" for="c-legal">Legal name</label><input id="c-legal" class="input" formControlName="legalName" /></div>
          <div><label class="label" for="c-tax">Tax ID / BIN</label><input id="c-tax" class="input font-mono" formControlName="taxId" /></div>
          <div><label class="label" for="c-email">Email</label><input id="c-email" type="email" class="input" formControlName="email" /></div>
          <div><label class="label" for="c-phone">Phone</label><input id="c-phone" class="input" formControlName="phone" /></div>
          <div>
            <label class="label" for="c-fy">Fiscal year starts</label>
            <select id="c-fy" class="input" formControlName="fiscalYearStartMonth">
              @for (m of months; track $index) {
                <option [ngValue]="$index + 1">{{ m }}</option>
              }
            </select>
          </div>
          <div class="sm:col-span-2"><label class="label" for="c-addr">Address</label><input id="c-addr" class="input" formControlName="address" /></div>
          <div class="sm:col-span-2">
            <label class="label" for="c-thr">Purchase approval threshold ({{ company.value()?.baseCurrency }})</label>
            <input id="c-thr" type="number" step="1000" class="input" formControlName="approvalThreshold" data-testid="approval-threshold" />
            <p class="text-xs text-muted mt-1">Purchase orders above this total need a second person's approval (segregation of duties).</p>
          </div>
          <div class="sm:col-span-2 flex items-center justify-between gap-2">
            <p class="text-xs text-muted">@if (company.value()?.updatedBy) {Last changed by {{ company.value()?.updatedBy }}}</p>
            <button type="submit" class="btn btn-primary" [disabled]="saving()" data-testid="save-company">Save company</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="flex items-center justify-between p-5 pb-3">
          <div>
            <h2 class="font-display text-lg font-semibold">Currencies & FX rates</h2>
            <p class="text-xs text-muted">Rate = {{ company.value()?.baseCurrency }} per 1 unit. The ledger stays in the base currency.</p>
          </div>
          <button type="button" class="btn btn-ghost" (click)="editCurrency(null)" data-testid="add-currency"><app-icon name="plus" [size]="16" />Currency</button>
        </div>
        <div class="table-wrap">
          <table class="table" data-testid="currency-table">
            <thead><tr><th>Code</th><th>Name</th><th class="num">Rate</th><th class="num">100,000 base =</th><th>Status</th><th></th></tr></thead>
            <tbody>
              @for (c of currencies.value(); track c.code) {
                <tr>
                  <td class="font-mono font-medium">{{ c.symbol }} {{ c.code }}</td>
                  <td>{{ c.name }} @if (c.base) {<span class="chip ml-1">Base</span>}</td>
                  <td class="num">{{ c.rateToBase }}</td>
                  <td class="num text-muted">{{ preview(c) }}</td>
                  <td><app-badge [value]="c.active ? 'ACTIVE' : 'INACTIVE'" /></td>
                  <td class="text-right">
                    @if (!c.base) {
                      <button type="button" class="btn-icon" (click)="editCurrency(c)" [attr.aria-label]="'Edit ' + c.code" [attr.data-testid]="'edit-currency-' + c.code"><app-icon name="edit" [size]="15" /></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <section class="card p-5 mt-5">
      <h2 class="font-display text-lg font-semibold mb-3">Company profile history</h2>
      <app-timeline entityType="Settings" entityId="company" [version]="version()" />
    </section>

    @if (currencyOpen()) {
      <app-modal [title]="editingCode() ? 'Edit ' + editingCode() : 'Add currency'" (closed)="currencyOpen.set(false)">
        <form [formGroup]="currencyForm" (ngSubmit)="saveCurrency()" class="grid grid-cols-2 gap-4" data-testid="currency-form">
          <div><label class="label" for="cu-code">ISO code</label><input id="cu-code" class="input font-mono uppercase" maxlength="3" formControlName="code" /></div>
          <div><label class="label" for="cu-sym">Symbol</label><input id="cu-sym" class="input" formControlName="symbol" /></div>
          <div class="col-span-2"><label class="label" for="cu-name">Name</label><input id="cu-name" class="input" formControlName="name" /></div>
          <div><label class="label" for="cu-rate">Rate to base</label><input id="cu-rate" type="number" step="0.0001" class="input" formControlName="rateToBase" data-testid="currency-rate" /></div>
          <label class="flex items-center gap-2 text-sm mt-7"><input type="checkbox" formControlName="active" /> Active</label>
          <div class="col-span-2 flex justify-end gap-2"><button type="button" class="btn btn-ghost" (click)="currencyOpen.set(false)">Cancel</button><button type="submit" class="btn btn-primary" data-testid="save-currency">Save</button></div>
        </form>
      </app-modal>
    }
  `,
})
export default class SettingsPage {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly currencyStore = inject(CurrencyStore);
  protected readonly months = MONTHS;
  protected readonly company = this.api.company();
  protected readonly currencies = this.api.currencies();
  protected readonly saving = signal(false);
  protected readonly currencyOpen = signal(false);
  protected readonly editingCode = signal<string | null>(null);
  protected readonly version = signal(0);

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    legalName: new FormControl<string | null>(null),
    taxId: new FormControl<string | null>(null),
    email: new FormControl<string | null>(null, [Validators.email]),
    phone: new FormControl<string | null>(null),
    address: new FormControl<string | null>(null),
    fiscalYearStartMonth: new FormControl(1, { nonNullable: true }),
    approvalThreshold: new FormControl(50000, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
  });
  protected readonly currencyForm = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    symbol: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    rateToBase: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(0.000001)] }),
    active: new FormControl(true, { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const c = this.company.value();
      if (c) {
        this.form.reset({
          name: c.name,
          legalName: c.legalName,
          taxId: c.taxId,
          email: c.email,
          phone: c.phone,
          address: c.address,
          fiscalYearStartMonth: c.fiscalYearStartMonth,
          approvalThreshold: Number(c.approvalThreshold),
        });
      }
    });
  }

  protected preview(c: CurrencyView): string {
    const value = 100000 / (Number(c.rateToBase) || 1);
    return `${c.symbol}${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }

  protected saveCompany(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Company name and a valid threshold are required.');
      return;
    }
    this.saving.set(true);
    this.api.saveCompany(this.form.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('Company settings saved');
        this.company.reload();
        this.version.update((v) => v + 1);
      },
      error: () => this.saving.set(false),
    });
  }

  protected editCurrency(c: CurrencyView | null): void {
    this.editingCode.set(c?.code ?? null);
    this.currencyForm.reset(c ? { code: c.code, name: c.name, symbol: c.symbol, rateToBase: Number(c.rateToBase), active: c.active } : { code: '', name: '', symbol: '', rateToBase: 1, active: true });
    if (c) this.currencyForm.controls.code.disable();
    else this.currencyForm.controls.code.enable();
    this.currencyOpen.set(true);
  }

  protected saveCurrency(): void {
    if (this.currencyForm.invalid) {
      this.toast.error('Use a 3-letter code, a name, a symbol and a positive rate.');
      return;
    }
    const v = this.currencyForm.getRawValue();
    this.api.saveCurrency({ ...v, code: v.code.toUpperCase() }).subscribe((c) => {
      this.toast.success(`${c.code} saved`);
      this.currencyOpen.set(false);
      this.currencies.reload();
      this.currencyStore.load();
      this.version.update((x) => x + 1);
    });
  }
}
