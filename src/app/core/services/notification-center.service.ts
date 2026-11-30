import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { EMPTY, Observable, Subscription, fromEvent, map, startWith, switchMap, tap, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AppNotification, NotificationPage, NotificationQuery } from '../interfaces/notification.interface';

/** Cada cuánto se consulta el contador (solo con la pestaña visible) */
export const NOTIFICATION_POLL_MS = 60_000;

interface ApiEnvelope<T> {
  data: T;
}

/**
 * Centro de notificaciones del usuario autenticado.
 *
 * Actualización automática por consulta periódica (polling) del contador: es
 * lo más simple y barato para pocos usuarios concurrentes y no exige
 * infraestructura adicional. Se detiene cuando la pestaña no está visible y
 * se consulta de inmediato al volver a ella.
 */
@Injectable({ providedIn: 'root' })
export class NotificationCenterService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/notifications`;

  /** Notificaciones sin leer */
  readonly unreadCount = signal(0);
  /** Más recientes, para el panel del encabezado */
  readonly recent = signal<AppNotification[]>([]);
  readonly loadingRecent = signal(false);
  /** true si falló la última consulta (sin conexión o error del servidor) */
  readonly connectionError = signal(false);
  /** Aumenta cuando el contador sube: permite refrescar el panel si está abierto */
  readonly arrivals = signal(0);

  private polling?: Subscription;

  /** Inicia la consulta periódica (idempotente) */
  start(): void {
    if (this.polling) return;
    const visible$ = fromEvent(document, 'visibilitychange').pipe(
      map(() => !document.hidden),
      startWith(!document.hidden),
    );
    this.polling = visible$
      .pipe(switchMap((visible) => (visible ? timer(0, NOTIFICATION_POLL_MS) : EMPTY)))
      .subscribe(() => this.refreshCount());
  }

  /** Detiene la consulta y limpia el estado (cierre de sesión) */
  stop(): void {
    this.polling?.unsubscribe();
    this.polling = undefined;
    this.unreadCount.set(0);
    this.recent.set([]);
    this.connectionError.set(false);
  }

  ngOnDestroy(): void {
    this.stop();
  }

  refreshCount(): void {
    this.http.get<ApiEnvelope<{ count: number }>>(`${this.apiUrl}/unread-count`).subscribe({
      next: (response) => {
        const count = response.data?.count ?? 0;
        if (count > this.unreadCount()) this.arrivals.update((n) => n + 1);
        this.unreadCount.set(count);
        this.connectionError.set(false);
      },
      error: () => this.connectionError.set(true),
    });
  }

  loadRecent(limit = 8): void {
    this.loadingRecent.set(true);
    this.list({ page: 1, limit }).subscribe({
      next: (page) => {
        this.recent.set(page.items);
        this.loadingRecent.set(false);
        this.connectionError.set(false);
      },
      error: () => {
        this.loadingRecent.set(false);
        this.connectionError.set(true);
      },
    });
  }

  /** Historial paginado con filtros (el filtrado lo hace el servidor) */
  list(query: NotificationQuery): Observable<NotificationPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<ApiEnvelope<NotificationPage>>(this.apiUrl, { params }).pipe(map((r) => r.data));
  }

  markAsRead(id: number): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/${id}/read`, {}).pipe(
      tap(() => {
        const wasUnread = this.recent().some((n) => n.id === id && !n.isRead);
        this.recent.update((items) => items.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
        if (wasUnread) this.unreadCount.update((c) => Math.max(0, c - 1));
        else this.refreshCount();
      }),
    );
  }

  markAllAsRead(): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/read-all`, {}).pipe(
      tap(() => {
        this.recent.update((items) => items.map((n) => ({ ...n, isRead: true })));
        this.unreadCount.set(0);
      }),
    );
  }

  dismiss(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`).pipe(
      tap(() => {
        this.recent.update((items) => items.filter((n) => n.id !== id));
        this.refreshCount();
      }),
    );
  }
}

/** Solo se navega a rutas internas de la aplicación (nunca a otro sitio) */
export function isInternalUrl(url: string | null | undefined): url is string {
  return !!url && url.startsWith('/') && !url.startsWith('//') && !url.includes('://');
}
