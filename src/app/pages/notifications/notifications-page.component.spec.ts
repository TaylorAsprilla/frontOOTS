import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AppNotification, NotificationPage } from '../../core/interfaces/notification.interface';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { NotificationsPageComponent } from './notifications-page.component';

const item = (id: number, isRead = false): AppNotification => ({
  id,
  type: 'TRANSFER',
  title: `T${id}`,
  message: 'm',
  isRead,
  actionUrl: '/cases/list',
  createdAt: new Date().toISOString(),
});

const result = (items: AppNotification[], page = 1, totalPages = 1): NotificationPage => ({
  items,
  total: items.length,
  page,
  limit: 15,
  totalPages,
});

describe('NotificationsPageComponent', () => {
  const center = {
    unreadCount: signal(2),
    list: jasmine.createSpy('list'),
    markAsRead: jasmine.createSpy('markAsRead').and.returnValue(of({})),
    markAllAsRead: jasmine.createSpy('markAllAsRead').and.returnValue(of({})),
    dismiss: jasmine.createSpy('dismiss').and.returnValue(of({})),
  };

  const create = () => {
    TestBed.configureTestingModule({
      imports: [NotificationsPageComponent],
      providers: [{ provide: NotificationCenterService, useValue: center }],
    });
    const fixture = TestBed.createComponent(NotificationsPageComponent);
    fixture.detectChanges();
    return fixture;
  };
  const q = (f: { nativeElement: HTMLElement }, id: string) =>
    f.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
  const last = () => center.list.calls.mostRecent().args[0];

  beforeEach(() => {
    center.list.calls.reset();
    center.list.and.returnValue(of(result([item(1), item(2, true)])));
    center.markAsRead.calls.reset();
    center.markAllAsRead.calls.reset();
    center.dismiss.calls.reset();
  });

  it('carga la primera página (no todo el historial)', () => {
    create();
    expect(last()).toEqual(jasmine.objectContaining({ page: 1, limit: 15, status: 'all' }));
  });

  it('lista las notificaciones y muestra la acción solo en las no leídas', () => {
    const f = create();
    expect(f.nativeElement.querySelectorAll('[data-testid="page-item"]').length).toBe(2);
    expect(f.nativeElement.querySelectorAll('[data-testid="page-mark-read"]').length).toBe(1);
  });

  it('filtra por estado desde el servidor y vuelve a la página 1', () => {
    const f = create();
    q(f, 'status-unread')!.click();
    expect(last()).toEqual(jasmine.objectContaining({ page: 1, status: 'unread' }));
  });

  it('filtra por categoría y por fechas (días completos)', () => {
    const f = create();
    f.componentInstance.type = 'DOCUMENT';
    f.componentInstance.from = '2026-03-01';
    f.componentInstance.to = '2026-03-31';
    f.componentInstance.applyFilters();
    const query = last();
    expect(query.type).toBe('DOCUMENT');
    expect(new Date(query.from).getTime()).toBeLessThan(new Date(query.to).getTime());
  });

  it('pagina hacia adelante y hacia atrás', () => {
    center.list.and.returnValue(of(result([item(1)], 1, 3)));
    const f = create();
    q(f, 'page-next')!.click();
    expect(last().page).toBe(2);
    center.list.and.returnValue(of(result([item(1)], 2, 3)));
    f.detectChanges();
    q(f, 'page-prev')!.click();
    expect(last().page).toBe(1);
  });

  it('deshabilita "anterior" en la primera página', () => {
    center.list.and.returnValue(of(result([item(1)], 1, 3)));
    expect(q(create(), 'page-prev')!.disabled).toBeTrue();
  });

  it('marca como leída y marca todas', () => {
    const f = create();
    q(f, 'page-mark-read')!.click();
    expect(center.markAsRead).toHaveBeenCalledWith(1);
    q(f, 'page-mark-all')!.click();
    expect(center.markAllAsRead).toHaveBeenCalled();
  });

  it('muestra el estado vacío', () => {
    center.list.and.returnValue(of(result([])));
    expect(q(create(), 'page-empty')).not.toBeNull();
  });

  it('muestra el error cuando falla el servidor', () => {
    center.list.and.returnValue(throwError(() => new Error('x')));
    expect(q(create(), 'page-error')).not.toBeNull();
  });
});
