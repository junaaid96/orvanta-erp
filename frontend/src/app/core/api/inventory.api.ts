import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API, Query, toParams } from './http-utils';
import {
  AdjustRequest,
  CategoryView,
  MovementView,
  Page,
  ProductDetail,
  ProductRequest,
  ProductView,
  TransferRequest,
  WarehouseRequest,
  WarehouseView,
} from './models';

@Injectable({ providedIn: 'root' })
export class InventoryApi {
  private readonly http = inject(HttpClient);

  products(query: () => Query) {
    return httpResource<Page<ProductView>>(() => ({ url: `${API}/products`, params: toParams(query()) }));
  }
  product(id: () => number | undefined) {
    return httpResource<ProductDetail>(() => (id() ? `${API}/products/${id()}` : undefined));
  }
  categories() {
    return httpResource<CategoryView[]>(() => `${API}/categories`, { defaultValue: [] });
  }
  warehouses() {
    return httpResource<WarehouseView[]>(() => `${API}/warehouses`, { defaultValue: [] });
  }
  movements(query: () => Query) {
    return httpResource<Page<MovementView>>(() => ({ url: `${API}/stock/movements`, params: toParams(query()) }));
  }

  searchProducts(q: string, size = 12) {
    return this.http.get<Page<ProductView>>(`${API}/products`, { params: toParams({ q, size, activeOnly: true }) });
  }
  lookup(code: string) {
    return this.http.get<ProductView>(`${API}/products/lookup`, { params: toParams({ code }) });
  }
  saveProduct(req: ProductRequest, id?: number) {
    return id
      ? this.http.put<ProductView>(`${API}/products/${id}`, req)
      : this.http.post<ProductView>(`${API}/products`, req);
  }
  createCategory(name: string, description?: string) {
    return this.http.post<CategoryView>(`${API}/categories`, { name, description });
  }
  saveWarehouse(req: WarehouseRequest, id?: number): Observable<unknown> {
    return id ? this.http.put<void>(`${API}/warehouses/${id}`, req) : this.http.post<WarehouseView>(`${API}/warehouses`, req);
  }
  adjust(req: AdjustRequest) {
    return this.http.post<void>(`${API}/stock/adjust`, req);
  }
  transfer(req: TransferRequest) {
    return this.http.post<void>(`${API}/stock/transfer`, req);
  }
}
