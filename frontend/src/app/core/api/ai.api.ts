import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API } from './http-utils';
import { AiStatus, AiText, ChatReply, ReportResult } from './models';

@Injectable({ providedIn: 'root' })
export class AiApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API}/ai`;

  status() {
    return this.http.get<AiStatus>(`${this.base}/status`);
  }
  chat(message: string, conversationId: string) {
    return this.http.post<ChatReply>(`${this.base}/chat`, { message, conversationId });
  }
  report(question: string) {
    return this.http.post<ReportResult>(`${this.base}/reports`, { question });
  }
  invoiceSummary(id: number) {
    return this.http.get<AiText>(`${this.base}/invoices/${id}/summary`);
  }
  purchaseOrderSummary(id: number) {
    return this.http.get<AiText>(`${this.base}/purchase-orders/${id}/summary`);
  }
  reorderAdvice() {
    return this.http.get<AiText>(`${this.base}/reorder-advice`);
  }
  explainAnomalies() {
    return this.http.get<AiText>(`${this.base}/anomalies/explain`);
  }
}
