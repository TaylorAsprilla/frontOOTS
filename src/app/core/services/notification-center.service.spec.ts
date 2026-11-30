import { TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NOTIFICATION_POLL_MS, NotificationCenterService, isInternalUrl } from './notification-center.service';

describe('NotificationCenterService', () => {
  let service: NotificationCenterService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NotificationCenterService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.stop();
    http.verify();
  });

  it('actualiza el contador de no leídas', () => {
    service.refreshCount();
    http.expectOne((r) => r.url.endsWith('/notifications/unread-count')).flush({ data: { count: 4 } });
    expect(service.unreadCount()).toBe(4);
    expect(service.connectionError()).toBeFalse();
  });

  it('marca error de conexión sin perder el contador previo', () => {
    service.unreadCount.set(2);
    service.refreshCount();
    http.expectOne((r) => r.url.endsWith('/unread-count')).error(new ProgressEvent('error'));
    expect(service.connectionError()).toBeTrue();
    expect(service.unreadCount()).toBe(2);
  });

  it('consulta periódicamente mientras la pestaña está visible', fakeAsync(() => {
    service.start();
    tick(0);
    http.expectOne((r) => r.url.endsWith('/unread-count')).flush({ data: { count: 0 } });
    tick(NOTIFICATION_POLL_MS);
    http.expectOne((r) => r.url.endsWith('/unread-count')).flush({ data: { count: 1 } });
    expect(service.unreadCount()).toBe(1);
    service.stop();
    discardPeriodicTasks();
  }));

  it('marcar como leída descuenta el contador localmente', () => {
    service.recent.set([
      { id: 1, type: 'CASE', title: 't', message: 'm', isRead: false, createdAt: '2026-11-18T10:00:00Z' },
    ]);
    service.unreadCount.set(1);
    service.markAsRead(1).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/notifications/1/read'));
    expect(req.request.method).toBe('PATCH');
    req.flush({});
    expect(service.unreadCount()).toBe(0);
    expect(service.recent()[0].isRead).toBeTrue();
  });

  it('marcar todas deja el contador en cero', () => {
    service.unreadCount.set(5);
    service.markAllAsRead().subscribe();
    http.expectOne((r) => r.url.endsWith('/notifications/read-all')).flush({});
    expect(service.unreadCount()).toBe(0);
  });

  it('envía filtros y paginación al servidor y omite los vacíos', () => {
    service.list({ page: 2, limit: 15, status: 'unread', type: '' }).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/notifications'));
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('status')).toBe('unread');
    expect(req.request.params.has('type')).toBeFalse();
    req.flush({ data: { items: [], total: 0, page: 2, limit: 15, totalPages: 0 } });
  });

  it('solo acepta rutas internas', () => {
    expect(isInternalUrl('/cases/detail/3')).toBeTrue();
    expect(isInternalUrl('//evil.com')).toBeFalse();
    expect(isInternalUrl('https://evil.com')).toBeFalse();
    expect(isInternalUrl(null)).toBeFalse();
  });
});
