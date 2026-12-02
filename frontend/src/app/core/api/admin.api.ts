import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import {
  AuditEntry,
  ChainVerification,
  CompanyRequest,
  CompanyView,
  CurrencyRequest,
  CurrencyView,
  Page,
  UserRequest,
  UserView,
} from './models';

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  users() {
    return httpResource<UserView[]>(() => `${API}/users`, { defaultValue: [] });
  }
  audit(query: () => Query) {
    return httpResource<Page<AuditEntry>>(() => ({ url: `${API}/audit`, params: toParams(query()) }));
  }
  timeline(entityType: string, entityId: number | string) {
    return this.http.get<AuditEntry[]>(`${API}/audit/timeline/${entityType}/${entityId}`);
  }
  verify() {
    return this.http.get<ChainVerification>(`${API}/audit/verify`);
  }
  saveUser(req: UserRequest, id?: number) {
    return id ? this.http.put<UserView>(`${API}/users/${id}`, req) : this.http.post<UserView>(`${API}/users`, req);
  }

  company() {
    return httpResource<CompanyView>(() => `${API}/settings/company`);
  }
  saveCompany(req: CompanyRequest) {
    return this.http.put<CompanyView>(`${API}/settings/company`, req);
  }
  currencies() {
    return httpResource<CurrencyView[]>(() => `${API}/settings/currencies`, { defaultValue: [] });
  }
  saveCurrency(req: CurrencyRequest) {
    return this.http.put<CurrencyView>(`${API}/settings/currencies`, req);
  }
}
