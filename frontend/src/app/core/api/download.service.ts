import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API, Query, toParams } from './http-utils';

/** Downloads authenticated files (CSV, PDF) through HttpClient so the JWT interceptor applies. */
@Injectable({ providedIn: 'root' })
export class DownloadService {
  private readonly http = inject(HttpClient);

  save(path: string, filename: string, query: Query = {}): void {
    this.http.get(`${API}${path}`, { params: toParams(query), responseType: 'blob' }).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  open(path: string): void {
    this.http.get(`${API}${path}`, { responseType: 'blob' }).subscribe((blob) => {
      window.open(URL.createObjectURL(blob), '_blank');
    });
  }
}
