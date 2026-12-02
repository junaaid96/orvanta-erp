import { HttpClient, httpResource } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, toParams } from './http-utils';
import { AnomalyReport, CashFlowForecast, CreatedPo, Dashboard, ReorderPlan } from './models';

@Injectable({ providedIn: 'root' })
export class InsightsApi {
  private readonly http = inject(HttpClient);

  dashboard() {
    return httpResource<Dashboard>(() => `${API}/dashboard`);
  }
  reorder(includeOk: () => boolean) {
    return httpResource<ReorderPlan>(() => ({ url: `${API}/insights/reorder`, params: toParams({ includeOk: includeOk() }) }));
  }
  cashFlow(weeks: () => number) {
    return httpResource<CashFlowForecast>(() => ({ url: `${API}/insights/cash-flow`, params: toParams({ weeks: weeks() }) }));
  }
  anomalies(days: () => number) {
    return httpResource<AnomalyReport>(() => ({ url: `${API}/insights/anomalies`, params: toParams({ days: days() }) }));
  }
  createPurchaseOrders(warehouseId: number, productIds: number[]) {
    return this.http.post<CreatedPo[]>(`${API}/insights/reorder/purchase-orders`, { warehouseId, productIds });
  }
}
