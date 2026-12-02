import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { API, Query, toParams } from './http-utils';
import {
  Page,
  PosCatalog,
  PosCheckoutRequest,
  PosCustomer,
  PosHeldCart,
  PosOutletView,
  PosReceipt,
  PosRefundRequest,
  PosReport,
  PosSaleSummary,
  PosSessionReport,
  PosSessionSummary,
} from './models';

@Injectable({ providedIn: 'root' })
export class PosApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API}/pos`;

  outlets() {
    return httpResource<PosOutletView[]>(() => `${this.base}/outlets`, { defaultValue: [] });
  }
  catalog(registerId: () => number | undefined) {
    return httpResource<PosCatalog>(() => (registerId() ? `${this.base}/registers/${registerId()}/catalog` : undefined));
  }
  /** Resolves to null when the till has no open session (HTTP 204). */
  currentSession(registerId: number) {
    return this.http.get<PosSessionSummary | null>(`${this.base}/registers/${registerId}/session`);
  }
  customers(q: string) {
    return this.http.get<PosCustomer[]>(`${this.base}/customers`, { params: toParams({ q }) });
  }
  addCustomer(req: { name: string; phone?: string | null; email?: string | null }) {
    return this.http.post<PosCustomer>(`${this.base}/customers`, req);
  }

  sessions(query: () => Query) {
    return httpResource<Page<PosSessionSummary>>(() => ({ url: `${this.base}/sessions`, params: toParams(query()) }));
  }
  openSessions() {
    return this.http.get<Page<PosSessionSummary>>(`${this.base}/sessions`, { params: toParams({ status: 'OPEN', size: 50 }) }).pipe(map((p) => p.content));
  }
  sessionReport(id: () => number | undefined) {
    return httpResource<PosSessionReport>(() => (id() ? `${this.base}/sessions/${id()}` : undefined));
  }
  getSessionReport(id: number) {
    return this.http.get<PosSessionReport>(`${this.base}/sessions/${id}`);
  }
  openSession(registerId: number, openingFloat: number) {
    return this.http.post<PosSessionSummary>(`${this.base}/sessions`, { registerId, openingFloat });
  }
  moveCash(sessionId: number, req: { type: 'IN' | 'OUT'; amount: number; reason: string }) {
    return this.http.post<unknown>(`${this.base}/sessions/${sessionId}/cash`, req);
  }
  closeSession(sessionId: number, countedCash: number, note: string | null) {
    return this.http.post<PosSessionReport>(`${this.base}/sessions/${sessionId}/close`, { countedCash, note });
  }

  checkout(req: PosCheckoutRequest) {
    return this.http.post<PosReceipt>(`${this.base}/sales`, req);
  }
  sales(query: () => Query) {
    return httpResource<Page<PosSaleSummary>>(() => ({ url: `${this.base}/sales`, params: toParams(query()) }));
  }
  receipt(id: () => number | undefined) {
    return httpResource<PosReceipt>(() => (id() ? `${this.base}/sales/${id()}` : undefined));
  }
  lookupReceipt(number: string) {
    return this.http.get<PosReceipt>(`${this.base}/sales/lookup`, { params: toParams({ number }) });
  }
  refund(saleId: number, req: PosRefundRequest) {
    return this.http.post<PosReceipt>(`${this.base}/sales/${saleId}/refunds`, req);
  }

  held(registerId: number) {
    return this.http.get<PosHeldCart[]>(`${this.base}/held`, { params: toParams({ registerId }) });
  }
  hold(req: { registerId: number; label: string; customerName?: string | null; itemCount: number; total: number; payload: string }) {
    return this.http.post<PosHeldCart>(`${this.base}/held`, req);
  }
  resume(id: number) {
    return this.http.post<PosHeldCart>(`${this.base}/held/${id}/resume`, {});
  }
  discard(id: number) {
    return this.http.delete<void>(`${this.base}/held/${id}`);
  }

  report(query: () => Query) {
    return httpResource<PosReport>(() => ({ url: `${this.base}/reports`, params: toParams(query()) }));
  }
}
