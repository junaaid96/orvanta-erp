import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import {
  AccountLedger,
  AccountType,
  AccountView,
  BalanceSheet,
  ExpenseRequest,
  ExpenseView,
  JournalEntrySummary,
  JournalEntryView,
  ManualEntryRequest,
  Page,
  ProfitAndLoss,
  TrialBalance,
} from './models';

@Injectable({ providedIn: 'root' })
export class AccountingApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API}/accounting`;

  accounts() {
    return httpResource<AccountView[]>(() => `${this.base}/accounts`, { defaultValue: [] });
  }
  journal(query: () => Query) {
    return httpResource<Page<JournalEntrySummary>>(() => ({ url: `${this.base}/journal`, params: toParams(query()) }));
  }
  entry(id: () => number | undefined) {
    return httpResource<JournalEntryView>(() => (id() ? `${this.base}/journal/${id()}` : undefined));
  }
  expenses(query: () => Query) {
    return httpResource<Page<ExpenseView>>(() => ({ url: `${this.base}/expenses`, params: toParams(query()) }));
  }
  trialBalance(query: () => Query) {
    return httpResource<TrialBalance>(() => ({ url: `${this.base}/reports/trial-balance`, params: toParams(query()) }));
  }
  profitAndLoss(query: () => Query) {
    return httpResource<ProfitAndLoss>(() => ({ url: `${this.base}/reports/profit-and-loss`, params: toParams(query()) }));
  }
  balanceSheet(query: () => Query) {
    return httpResource<BalanceSheet>(() => ({ url: `${this.base}/reports/balance-sheet`, params: toParams(query()) }));
  }
  ledger(code: () => string | undefined, query: () => Query) {
    return httpResource<AccountLedger>(() =>
      code() ? { url: `${this.base}/reports/ledger/${code()}`, params: toParams(query()) } : undefined,
    );
  }

  createAccount(req: { code: string; name: string; type: AccountType; description?: string | null }) {
    return this.http.post<AccountView>(`${this.base}/accounts`, req);
  }
  postEntry(req: ManualEntryRequest) {
    return this.http.post<JournalEntrySummary>(`${this.base}/journal`, req);
  }
  createExpense(req: ExpenseRequest) {
    return this.http.post<ExpenseView>(`${this.base}/expenses`, req);
  }
}
