import { TranslocoService } from '@ngneat/transloco';
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, throwError } from 'rxjs';
import { map, catchError, tap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';
import { NotificationService } from './notification.service';
import {
  Case,
  CaseResponse,
  CaseListResponse,
  CasesByUserResponse,
  CasesByCountryResponse,
  CreateCaseDto,
  CaseStatus,
  TransferCaseDto,
  SubmitTransferReportDto,
  CaseTransfer,
  CaseTransferListResponse,
} from '../interfaces/case.interface';

/**
 * Service for managing participant cases
 */
@Injectable({
  providedIn: 'root',
})
export class CaseService {
  private readonly http = inject(HttpClient);
  private readonly tokenStorageService = inject(TokenStorageService);
  private readonly notificationService = inject(NotificationService);
  private readonly translocoService = inject(TranslocoService);

  private readonly apiUrl = `${environment.apiUrl}/cases`;

  // State management
  private casesSubject = new BehaviorSubject<Case[]>([]);
  private loadingSubject = new BehaviorSubject<boolean>(false);

  public cases$ = this.casesSubject.asObservable();
  public loading$ = this.loadingSubject.asObservable();

  /**
   * Get authorization headers with Bearer token
   */
  private getHeaders(): HttpHeaders {
    const token = this.tokenStorageService.getToken();
    return new HttpHeaders({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    });
  }

  /**
   * Get all cases with automatic filtering by role (countryId/userId)
   */
  getCases(filters?: {
    page?: number;
    limit?: number;
    participantId?: number;
    status?: CaseStatus;
    countryId?: number;
    userId?: number;
  }): Observable<CaseListResponse> {
    this.loadingSubject.next(true);

    // Obtener usuario autenticado
    const user = this.tokenStorageService.getUser();
    const role = this.tokenStorageService.getRole();
    const countryId = (user as any)?.countryId || (user as any)?.country?.id;
    const userId = (user as any)?.id;

    // Clonar filtros para no mutar el objeto original
    const mergedFilters: any = { ...filters };

    // Filtrado automático según rol
    if (role === 'ADMIN_COUNTRY' && countryId) {
      mergedFilters.countryId = countryId;
    } else if (role === 'USER' && userId) {
      mergedFilters.userId = userId;
    }

    let params = '';
    if (mergedFilters) {
      const searchParams = new URLSearchParams();
      Object.entries(mergedFilters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, value.toString());
        }
      });
      params = searchParams.toString() ? `?${searchParams.toString()}` : '';
    }

    return this.http.get<CaseListResponse>(`${this.apiUrl}${params}`, { headers: this.getHeaders() }).pipe(
      map((response) => {
        this.casesSubject.next(response.data);
        this.loadingSubject.next(false);
        return response;
      }),
      catchError((error) => {
        this.loadingSubject.next(false);
        this.notificationService.showError(error.error?.message || 'Error al cargar los casos');
        return throwError(() => error);
      }),
    );
  }

  /**
   * Get a single case by ID
   */
  getCaseById(id: number): Observable<CaseResponse> {
    this.loadingSubject.next(true);

    return this.http.get<CaseResponse>(`${this.apiUrl}/${id}`, { headers: this.getHeaders() }).pipe(
      tap(() => this.loadingSubject.next(false)),
      catchError((error) => {
        this.loadingSubject.next(false);
        this.notificationService.showError(error.error?.message || 'Error al cargar el caso');
        return throwError(() => error);
      }),
    );
  }

  /**
   * Get cases by participant ID
   */
  getCasesByParticipantId(participantId: number): Observable<CaseListResponse> {
    return this.getCases({ participantId });
  }

  /**
   * Get cases by user ID
   */
  getCasesByUserId(userId: number): Observable<CasesByUserResponse> {
    this.loadingSubject.next(true);

    return this.http
      .get<{ data: CasesByUserResponse }>(`${this.apiUrl}/by-user/${userId}`, { headers: this.getHeaders() })
      .pipe(
        map((response) => response.data),
        tap(() => {
          this.loadingSubject.next(false);
        }),
        catchError((error) => {
          this.loadingSubject.next(false);
          this.notificationService.showError(error.error?.message || 'Error al cargar los casos del usuario');
          return throwError(() => error);
        }),
      );
  }

  getCasesByCountry(countryId: number): Observable<CasesByCountryResponse> {
    this.loadingSubject.next(true);
    return this.http
      .get<{ data: CasesByCountryResponse }>(`${this.apiUrl}/by-country/${countryId}`, {
        headers: this.getHeaders(),
      })
      .pipe(
        map((response) => response.data),
        tap(() => this.loadingSubject.next(false)),
        catchError((error) => {
          this.loadingSubject.next(false);
          this.notificationService.showError(error.error?.message || 'Error al cargar los casos del país');
          return throwError(() => error);
        }),
      );
  }

  /**
   * Create a new case
   */
  createCase(caseData: CreateCaseDto): Observable<CaseResponse> {
    this.loadingSubject.next(true);

    return this.http.post<CaseResponse>(this.apiUrl, caseData, { headers: this.getHeaders() }).pipe(
      tap((response) => {
        this.loadingSubject.next(false);
        this.notificationService.showSuccess(this.translocoService.translate('messages.caseCreated'));

        // Update the cases list
        const currentCases = this.casesSubject.value;
        this.casesSubject.next([...currentCases, response.data]);
      }),
      catchError((error) => {
        this.loadingSubject.next(false);
        this.notificationService.showError(error.error?.message || 'Error al crear el caso');
        return throwError(() => error);
      }),
    );
  }

  /**
   * Update an existing case
   */
  updateCase(id: number, caseData: Partial<CreateCaseDto>): Observable<CaseResponse> {
    this.loadingSubject.next(true);

    return this.http.patch<CaseResponse>(`${this.apiUrl}/${id}`, caseData, { headers: this.getHeaders() }).pipe(
      tap((response) => {
        this.loadingSubject.next(false);
        this.notificationService.showSuccess(this.translocoService.translate('messages.caseUpdated'));

        // Update the cases list
        const currentCases = this.casesSubject.value;
        const index = currentCases.findIndex((c) => c.id === id);
        if (index !== -1) {
          currentCases[index] = response.data;
          this.casesSubject.next([...currentCases]);
        }
      }),
      catchError((error) => {
        this.loadingSubject.next(false);
        this.notificationService.showError(error.error?.message || 'Error al actualizar el caso');
        return throwError(() => error);
      }),
    );
  }

  /**
   * Update case status via dedicated endpoint
   */
  updateCaseStatus(id: number, status: CaseStatus): Observable<CaseResponse> {
    return this.http
      .patch<CaseResponse>(`${this.apiUrl}/${id}/status`, { status }, { headers: this.getHeaders() })
      .pipe(
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al cambiar el estado del caso');
          return throwError(() => error);
        }),
      );
  }

  /**
   * Close a case
   */
  closeCase(id: number, closingNote: any): Observable<CaseResponse> {
    return this.http
      .patch<CaseResponse>(`${this.apiUrl}/${id}/close`, closingNote, { headers: this.getHeaders() })
      .pipe(
        tap(() => {
          this.notificationService.showSuccess(this.translocoService.translate('messages.caseClosed'));
        }),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al cerrar el caso');
          return throwError(() => error);
        }),
      );
  }

  /**
   * Step 1: request the transfer. The current professional then writes the report,
   * and the case moves only after a supervisor approves it.
   */
  transferCase(id: number, dto: TransferCaseDto): Observable<unknown> {
    return this.http.patch<unknown>(`${this.apiUrl}/${id}/transfer`, dto, { headers: this.getHeaders() }).pipe(
      tap(() => {
        this.notificationService.showSuccess(this.translocoService.translate('messages.transferRequested'));
      }),
      catchError((error) => {
        this.notificationService.showError(error.error?.message || 'Error al solicitar la transferencia');
        return throwError(() => error);
      }),
    );
  }

  /** Transferencias cuyo informe debe elaborar el usuario actual */
  getAwaitingReportTransfers(): Observable<CaseTransfer[]> {
    return this.http
      .get<CaseTransferListResponse>(`${this.apiUrl}/transfers/awaiting-report`, { headers: this.getHeaders() })
      .pipe(
        map((response) => response.data || []),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al cargar los informes por elaborar');
          return throwError(() => error);
        }),
      );
  }

  /** Step 2: the professional who holds the case writes the transfer report */
  submitTransferReport(caseId: number, transferId: number, dto: SubmitTransferReportDto): Observable<unknown> {
    return this.http
      .patch<unknown>(`${this.apiUrl}/${caseId}/transfers/${transferId}/report`, dto, { headers: this.getHeaders() })
      .pipe(
        tap(() => this.notificationService.showSuccess(this.translocoService.translate('messages.reportSent'))),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al enviar el informe de transferencia');
          return throwError(() => error);
        }),
      );
  }

  /** Informes de transferencia pendientes de aprobación */
  getPendingTransfers(): Observable<CaseTransfer[]> {
    return this.http
      .get<CaseTransferListResponse>(`${this.apiUrl}/transfers/pending`, { headers: this.getHeaders() })
      .pipe(
        map((response) => response.data || []),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al cargar las transferencias pendientes');
          return throwError(() => error);
        }),
      );
  }

  approveTransfer(caseId: number, transferId: number, reviewNote?: string): Observable<unknown> {
    return this.http
      .patch<unknown>(`${this.apiUrl}/${caseId}/transfers/${transferId}/approve`, { reviewNote }, { headers: this.getHeaders() })
      .pipe(
        tap(() => this.notificationService.showSuccess(this.translocoService.translate('messages.transferApproved'))),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al aprobar la transferencia');
          return throwError(() => error);
        }),
      );
  }

  rejectTransfer(caseId: number, transferId: number, reviewNote: string): Observable<unknown> {
    return this.http
      .patch<unknown>(`${this.apiUrl}/${caseId}/transfers/${transferId}/reject`, { reviewNote }, { headers: this.getHeaders() })
      .pipe(
        tap(() => this.notificationService.showSuccess(this.translocoService.translate('messages.transferRejected'))),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al rechazar la transferencia');
          return throwError(() => error);
        }),
      );
  }

  /** Descarga el informe de transferencia en PDF */
  downloadTransferPdf(caseId: number, transferId: number): Observable<Blob> {
    const token = this.tokenStorageService.getToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return this.http.get(`${this.apiUrl}/${caseId}/transfers/${transferId}/pdf`, { headers, responseType: 'blob' });
  }

  /**
   * Get the transfer history of a case
   */
  getCaseTransfers(id: number): Observable<CaseTransfer[]> {
    return this.http
      .get<CaseTransferListResponse>(`${this.apiUrl}/${id}/transfers`, { headers: this.getHeaders() })
      .pipe(
        map((response) => response.data || []),
        catchError((error) => {
          this.notificationService.showError(error.error?.message || 'Error al cargar el historial de transferencias');
          return throwError(() => error);
        }),
      );
  }

  /**
   * Download case PDF report
   */
  downloadCasePdf(id: number): Observable<Blob> {
    const token = this.tokenStorageService.getToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return this.http.get(`${this.apiUrl}/${id}/pdf`, { headers, responseType: 'blob' });
  }

  /**
   * Delete a case
   */
  deleteCase(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`, { headers: this.getHeaders() }).pipe(
      tap(() => {
        this.notificationService.showSuccess(this.translocoService.translate('messages.caseDeleted'));

        // Update the cases list
        const currentCases = this.casesSubject.value;
        this.casesSubject.next(currentCases.filter((c) => c.id !== id));
      }),
      catchError((error) => {
        this.notificationService.showError(error.error?.message || 'Error al eliminar el caso');
        return throwError(() => error);
      }),
    );
  }
}
