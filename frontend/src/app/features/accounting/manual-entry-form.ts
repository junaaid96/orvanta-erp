import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { AccountingApi } from '../../core/api/accounting.api';
import { ToastService } from '../../core/state/toast.service';
import { Icon } from '../../shared/ui/icon';
import { Modal } from '../../shared/ui/modal';
import { today } from '../../shared/util/format';
import { MoneyPipe } from '../../shared/util/pipes';

interface Line {
  accountCode: string;
  debit: number;
  credit: number;
  description: string;
}

const blank = (): Line => ({ accountCode: '', debit: 0, credit: 0, description: '' });

/** Balanced manual journal entry. The backend rejects unbalanced entries too; this gives instant feedback. */
@Component({
  selector: 'app-manual-entry-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, Icon, MoneyPipe],
  template: `
    <app-modal title="Manual journal entry" width="sm:max-w-3xl" (closed)="closed.emit()">
      <div class="space-y-4" data-testid="manual-entry">
        <div class="grid sm:grid-cols-3 gap-3">
          <div><label class="label" for="je-date">Date</label><input id="je-date" type="date" class="input" [value]="date()" (change)="date.set($any($event.target).value)" /></div>
          <div class="sm:col-span-2"><label class="label" for="je-memo">Memo</label><input id="je-memo" class="input" [value]="memo()" (input)="memo.set($any($event.target).value)" placeholder="e.g. Accrue October internet bill" /></div>
        </div>
        <table class="table">
          <thead><tr><th>Account</th><th>Description</th><th class="num w-32">Debit</th><th class="num w-32">Credit</th><th></th></tr></thead>
          <tbody>
            @for (l of lines(); track $index; let i = $index) {
              <tr>
                <td>
                  <select class="input !h-9" [value]="l.accountCode" (change)="set(i, 'accountCode', $any($event.target).value)" [attr.aria-label]="'Account line ' + (i + 1)">
                    <option value="">Choose…</option>
                    @for (a of accounts.value(); track a.id) {
                      <option [value]="a.code">{{ a.code }} · {{ a.name }}</option>
                    }
                  </select>
                </td>
                <td><input class="input !h-9" [value]="l.description" (input)="set(i, 'description', $any($event.target).value)" [attr.aria-label]="'Description line ' + (i + 1)" /></td>
                <td><input type="number" min="0" step="0.01" class="input !h-9 text-right" [value]="l.debit" (input)="set(i, 'debit', $any($event.target).value)" [attr.aria-label]="'Debit line ' + (i + 1)" /></td>
                <td><input type="number" min="0" step="0.01" class="input !h-9 text-right" [value]="l.credit" (input)="set(i, 'credit', $any($event.target).value)" [attr.aria-label]="'Credit line ' + (i + 1)" /></td>
                <td><button type="button" class="btn-icon" (click)="remove(i)" [disabled]="lines().length <= 2" aria-label="Remove line"><app-icon name="x" [size]="14" /></button></td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr>
              <td colspan="2"><button type="button" class="btn btn-ghost btn-sm" (click)="add()"><app-icon name="plus" [size]="14" />Line</button></td>
              <td class="num font-semibold">{{ totals().debit | money }}</td>
              <td class="num font-semibold">{{ totals().credit | money }}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
        <div class="flex items-center justify-between">
          <p class="text-sm" [class]="totals().balanced ? 'text-pos' : 'text-neg'">{{ totals().balanced ? 'Balanced ✓' : 'Out of balance by ' + diff() }}</p>
          <div class="flex gap-2">
            <button type="button" class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
            <button type="button" class="btn btn-primary" [disabled]="!canPost()" (click)="post()" data-testid="post-entry">Post entry</button>
          </div>
        </div>
      </div>
    </app-modal>
  `,
})
export class ManualEntryForm {
  readonly closed = output<void>();
  readonly posted = output<void>();
  private readonly api = inject(AccountingApi);
  private readonly toast = inject(ToastService);
  protected readonly accounts = this.api.accounts();
  protected readonly date = signal(today());
  protected readonly memo = signal('');
  protected readonly lines = signal<Line[]>([blank(), blank()]);
  protected readonly totals = computed(() => {
    const debit = this.lines().reduce((s, l) => s + l.debit, 0);
    const credit = this.lines().reduce((s, l) => s + l.credit, 0);
    return { debit, credit, balanced: debit > 0 && Math.abs(debit - credit) < 0.005 };
  });
  protected readonly diff = computed(() => Math.abs(this.totals().debit - this.totals().credit).toFixed(2));
  protected readonly canPost = computed(() => this.totals().balanced && this.memo().trim().length > 0 && this.lines().every((l) => l.accountCode));

  protected set(i: number, field: keyof Line, raw: string): void {
    const value = field === 'debit' || field === 'credit' ? Math.max(0, Number(raw) || 0) : raw;
    this.lines.update((ls) => ls.map((l, idx) => (idx === i ? { ...l, [field]: value } : l)));
  }
  protected add(): void {
    this.lines.update((ls) => [...ls, blank()]);
  }
  protected remove(i: number): void {
    this.lines.update((ls) => ls.filter((_, idx) => idx !== i));
  }

  protected post(): void {
    this.api
      .postEntry({ entryDate: this.date(), memo: this.memo(), lines: this.lines().map((l) => ({ ...l, description: l.description || null })) })
      .subscribe((e) => {
        this.toast.success(`Posted ${e.number}`);
        this.posted.emit();
      });
  }
}
