import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  TransferEntityType,
  TransferHistoryDetail,
  TransferHistoryPage,
  TransferHistoryQuery,
  TransferHistorySummary,
  TransferPeople,
  TransferTimeline,
} from '../interfaces/transfer-history.interface';

interface ApiEnvelope<T> {
  data: T;
}

/**
 * Consulta del historial de transferencias (solo lectura). El alcance de cada
 * usuario lo decide el backend; aquí los filtros solo restringen más.
 */
@Injectable({ providedIn: 'root' })
export class TransferHistoryService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/transfers`;

  list(query: TransferHistoryQuery): Observable<TransferHistoryPage> {
    return this.http
      .get<ApiEnvelope<TransferHistoryPage>>(this.apiUrl, { params: this.params(query) })
      .pipe(map((r) => r.data));
  }

  summary(query: Pick<TransferHistoryQuery, 'from' | 'to' | 'countryId'>): Observable<TransferHistorySummary> {
    return this.http
      .get<ApiEnvelope<TransferHistorySummary>>(`${this.apiUrl}/summary`, { params: this.params(query) })
      .pipe(map((r) => r.data));
  }

  people(): Observable<TransferPeople> {
    return this.http.get<ApiEnvelope<TransferPeople>>(`${this.apiUrl}/people`).pipe(map((r) => r.data));
  }

  detail(id: number): Observable<TransferHistoryDetail> {
    return this.http.get<ApiEnvelope<TransferHistoryDetail>>(`${this.apiUrl}/${id}`).pipe(map((r) => r.data));
  }

  timeline(entityType: TransferEntityType, entityId: number): Observable<TransferTimeline> {
    return this.http
      .get<ApiEnvelope<TransferTimeline>>(`${this.apiUrl}/entity/${entityType}/${entityId}`)
      .pipe(map((r) => r.data));
  }

  /** Omite los filtros vacíos para no enviar parámetros que el backend rechazaría */
  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === null || value === undefined || value === '') continue;
      params = params.set(key, String(value));
    }
    return params;
  }
}
