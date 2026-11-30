import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of } from 'rxjs';
import { AppNotification } from '../../../core/interfaces/notification.interface';
import { NotificationCenterService } from '../../../core/services/notification-center.service';
import { NotificationBellComponent } from './notification-bell.component';

describe('NotificationBellComponent', () => {
  let fixture: ComponentFixture<NotificationBellComponent>;
  let center: any;
  let router: Router;

  const item = (over: Partial<AppNotification> = {}): AppNotification => ({
    id: 1,
    type: 'CASE',
    title: 'Caso asignado',
    message: 'Se te asignó el caso C-1',
    isRead: false,
    actionUrl: '/cases/detail/7',
    createdAt: new Date().toISOString(),
    ...over,
  });

  beforeEach(async () => {
    center = {
      unreadCount: signal(0),
      recent: signal<AppNotification[]>([]),
      loadingRecent: signal(false),
      connectionError: signal(false),
      arrivals: signal(0),
      start: jasmine.createSpy('start'),
      stop: jasmine.createSpy('stop'),
      loadRecent: jasmine.createSpy('loadRecent'),
      markAsRead: jasmine.createSpy('markAsRead').and.returnValue(of({})),
      markAllAsRead: jasmine.createSpy('markAllAsRead').and.returnValue(of({})),
    };
    await TestBed.configureTestingModule({
      imports: [
        NotificationBellComponent,
        TranslocoTestingModule.forRoot({
          langs: { es: {} },
          translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
        }),
      ],
      providers: [provideRouter([]), { provide: NotificationCenterService, useValue: center }],
    }).compileComponents();
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NotificationBellComponent);
  });

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  it('inicia el polling y no muestra badge sin pendientes', () => {
    fixture.detectChanges();
    expect(center.start).toHaveBeenCalled();
    expect(q('bell-badge')).toBeNull();
  });

  it('muestra el número de no leídas y 99+ al exceder', () => {
    center.unreadCount.set(3);
    fixture.detectChanges();
    expect(q('bell-badge').textContent.trim()).toBe('3');
    center.unreadCount.set(150);
    fixture.detectChanges();
    expect(q('bell-badge').textContent.trim()).toBe('99+');
  });

  it('al abrir el panel carga las recientes y muestra estado vacío', () => {
    fixture.detectChanges();
    fixture.componentInstance.onToggle(true);
    expect(center.loadRecent).toHaveBeenCalled();
    expect(q('bell-empty')).not.toBeNull();
  });

  it('muestra error de conexión con opción de reintentar', () => {
    center.connectionError.set(true);
    fixture.detectChanges();
    expect(q('bell-error')).not.toBeNull();
  });

  it('al abrir una notificación la marca leída y navega a su ruta interna', () => {
    const nav = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    center.recent.set([item()]);
    fixture.detectChanges();
    q('bell-item').click();
    expect(center.markAsRead).toHaveBeenCalledWith(1);
    expect(nav).toHaveBeenCalledWith('/cases/detail/7');
  });

  it('no navega a URLs externas', () => {
    const nav = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    center.recent.set([item({ actionUrl: 'https://evil.com' })]);
    fixture.detectChanges();
    q('bell-item').click();
    expect(nav).not.toHaveBeenCalled();
  });

  it('"marcar todas" llama al servicio', () => {
    center.unreadCount.set(2);
    center.recent.set([item()]);
    fixture.detectChanges();
    q('bell-mark-all').click();
    expect(center.markAllAsRead).toHaveBeenCalled();
  });
});
