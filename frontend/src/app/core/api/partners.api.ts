import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';
import { CustomerRequest, CustomerView, Page, SupplierRequest, SupplierView } from './models';

@Injectable({ providedIn: 'root' })
export class PartnersApi {
  private readonly http = inject(HttpClient);

  customers(query: () => Query) {
    return httpResource<Page<CustomerView>>(() => ({ url: `${API}/customers`, params: toParams(query()) }));
  }
  suppliers(query: () => Query) {
    return httpResource<Page<SupplierView>>(() => ({ url: `${API}/suppliers`, params: toParams(query()) }));
  }
  /** Small option lists for selects. */
  customerOptions() {
    return httpResource<Page<CustomerView>>(() => ({ url: `${API}/customers`, params: toParams({ size: 500, activeOnly: true }) }));
  }
  supplierOptions() {
    return httpResource<Page<SupplierView>>(() => ({ url: `${API}/suppliers`, params: toParams({ size: 500, activeOnly: true }) }));
  }
  saveCustomer(req: CustomerRequest, id?: number) {
    return id
      ? this.http.put<CustomerView>(`${API}/customers/${id}`, req)
      : this.http.post<CustomerView>(`${API}/customers`, req);
  }
  saveSupplier(req: SupplierRequest, id?: number) {
    return id
      ? this.http.put<SupplierView>(`${API}/suppliers/${id}`, req)
      : this.http.post<SupplierView>(`${API}/suppliers`, req);
  }
}
