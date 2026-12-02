import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import {
  Page,
  PaymentRequest,
  PurchaseOrderRequest,
  PurchaseOrderSummary,
  PurchaseOrderView,
  ReceiveRequest,
} from './models';

export type PoAction = 'submit' | 'approve' | 'reject' | 'cancel';

@Injectable({ providedIn: 'root' })
export class PurchasingApi {
  private readonly http = inject(HttpClient);

  orders(query: () => Query) {
    return httpResource<Page<PurchaseOrderSummary>>(() => ({ url: `${API}/purchase-orders`, params: toParams(query()) }));
  }
  order(id: () => number | undefined) {
    return httpResource<PurchaseOrderView>(() => (id() ? `${API}/purchase-orders/${id()}` : undefined));
  }
  settings() {
    return httpResource<{ approvalThreshold: number }>(() => `${API}/purchase-orders/settings`);
  }

  save(req: PurchaseOrderRequest, id?: number) {
    return id
      ? this.http.put<PurchaseOrderView>(`${API}/purchase-orders/${id}`, req)
      : this.http.post<PurchaseOrderView>(`${API}/purchase-orders`, req);
  }
  act(id: number, action: PoAction, reason?: string) {
    return this.http.post<PurchaseOrderView>(`${API}/purchase-orders/${id}/${action}`, reason ? { reason } : {});
  }
  receive(id: number, req: ReceiveRequest) {
    return this.http.post<PurchaseOrderView>(`${API}/purchase-orders/${id}/receive`, req);
  }
  pay(id: number, req: PaymentRequest) {
    return this.http.post<PurchaseOrderView>(`${API}/purchase-orders/${id}/payments`, req);
  }
}
