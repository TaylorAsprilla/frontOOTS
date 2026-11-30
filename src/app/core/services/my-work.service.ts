import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CaseStatus, ProgressNoteDto } from '../interfaces/case.interface';

interface ApiEnvelope<T> {
  data: T;
}

export interface MyCasesQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: CaseStatus | '';
  sort?: 'id' | 'participantName' | 'status' | 'createdAt' | '';
  order?: 'ASC' | 'DESC';
}

export interface MyCasesPage {
  cases: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface MyStats {
  totalParticipants: number;
  totalCases: number;
  byStatus: Partial<Record<string, number>>;
  openCases: number;
  closedCases: number;
  pendingFollowUps: number;
  year: number;
  byMonth: { month: string; created: number; closed: number }[];
  recentCases: { id: number; caseNumber: string | null; status: string; createdAt: string; participant: { fullName: string } }[];
}

export interface MyAppointment {
  id: number;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm o null */
  time: string | null;
  overdue: boolean;
  caseId: number;
  caseNumber: string | null;
  participant: { id: number; name: string };
}

export interface MyDay {
  today: string;
  upcomingDays: number;
  inactiveDays: number;
  appointments: MyAppointment[];
  inactiveCases: { caseId: number; caseNumber: string | null; participant: { id: number; name: string }; lastActivity: string }[];
  moreInactiveCases: boolean;
  pendingTransferReports: number;
}

/** Fecha local del navegador en formato YYYY-MM-DD */
export function localDay(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Trabajo del usuario autenticado. El backend decide el alcance (sus casos o,
 * para ADMIN_COUNTRY, su país); aquí nunca se envía un id de usuario ni de país.
 */
@Injectable({ providedIn: 'root' })
export class MyWorkService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/my-work`;

  cases(query: MyCasesQuery): Observable<MyCasesPage> {
    return this.http.get<ApiEnvelope<MyCasesPage>>(`${this.apiUrl}/cases`, { params: this.params(query) }).pipe(map((r) => r.data));
  }

  stats(query: { year?: number; month?: number } = {}): Observable<MyStats> {
    return this.http
      .get<ApiEnvelope<MyStats>>(`${this.apiUrl}/stats`, { params: this.params({ ...query, today: localDay() }) })
      .pipe(map((r) => r.data));
  }

  day(): Observable<MyDay> {
    return this.http
      .get<ApiEnvelope<MyDay>>(`${this.apiUrl}/day`, { params: this.params({ today: localDay() }) })
      .pipe(map((r) => r.data));
  }

  appointments(from: string, to: string): Observable<MyAppointment[]> {
    return this.http
      .get<ApiEnvelope<{ appointments: MyAppointment[] }>>(`${this.apiUrl}/appointments`, { params: this.params({ from, to }) })
      .pipe(map((r) => r.data.appointments));
  }

  /** Registro rápido: agrega una sola nota sin reenviar el caso */
  addProgressNote(caseId: number, note: ProgressNoteDto): Observable<unknown> {
    return this.http.post<ApiEnvelope<unknown>>(`${environment.apiUrl}/cases/${caseId}/progress-notes`, note).pipe(map((r) => r.data));
  }

  /** Agenda, cambia o quita (fecha null) la próxima cita de seguimiento de un caso */
  setAppointment(caseId: number, date: string | null, time: string | null): Observable<unknown> {
    return this.http
      .put<ApiEnvelope<unknown>>(`${environment.apiUrl}/cases/${caseId}/appointment`, { appointmentDate: date, appointmentTime: time })
      .pipe(map((r) => r.data));
  }

  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === null || value === undefined || value === '') continue;
      params = params.set(key, String(value));
    }
    return params;
  }
}
