import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import {
  InvoiceSummary,
  InvoiceView,
  Page,
  PaymentRequest,
  PaymentView,
  ReturnRequest,
  SalesOrderRequest,
  SalesOrderSummary,
  SalesOrderView,
} from './models';

export type SalesOrderAction = 'confirm' | 'deliver' | 'invoice' | 'cancel';

@Injectable({ providedIn: 'root' })
export class SalesApi {
  private readonly http = inject(HttpClient);

  orders(query: () => Query) {
    return httpResource<Page<SalesOrderSummary>>(() => ({ url: `${API}/sales-orders`, params: toParams(query()) }));
  }
  order(id: () => number | undefined) {
    return httpResource<SalesOrderView>(() => (id() ? `${API}/sales-orders/${id()}` : undefined));
  }
  invoices(query: () => Query) {
    return httpResource<Page<InvoiceSummary>>(() => ({ url: `${API}/invoices`, params: toParams(query()) }));
  }
  invoice(id: () => number | undefined) {
    return httpResource<InvoiceView>(() => (id() ? `${API}/invoices/${id()}` : undefined));
  }
  payments(query: () => Query) {
    return httpResource<Page<PaymentView>>(() => ({ url: `${API}/payments`, params: toParams(query()) }));
  }

  saveOrder(req: SalesOrderRequest, id?: number) {
    return id
      ? this.http.put<SalesOrderView>(`${API}/sales-orders/${id}`, req)
      : this.http.post<SalesOrderView>(`${API}/sales-orders`, req);
  }
  act(id: number, action: SalesOrderAction) {
    return this.http.post<SalesOrderView | InvoiceSummary>(`${API}/sales-orders/${id}/${action}`, {});
  }
  pay(invoiceId: number, req: PaymentRequest) {
    return this.http.post<PaymentView>(`${API}/invoices/${invoiceId}/payments`, req);
  }
  createReturn(invoiceId: number, req: ReturnRequest) {
    return this.http.post<InvoiceView>(`${API}/invoices/${invoiceId}/returns`, req);
  }
}
