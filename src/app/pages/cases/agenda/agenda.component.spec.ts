import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FullCalendarModule } from '@fullcalendar/angular';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of, throwError } from 'rxjs';
import { MyAppointment, MyWorkService, localDay } from '../../../core/services/my-work.service';
import { AppointmentModalComponent } from '../../../shared/components/appointment-modal/appointment-modal.component';
import { APPOINTMENT_COLORS, AgendaComponent } from './agenda.component';

describe('AgendaComponent', () => {
  let appointments: jasmine.Spy;
  let modalOpen: jasmine.Spy;
  let modalInstance: Record<string, unknown>;
  let closeModal: (value: unknown) => void;

  const shift = (days: number) => {
    const now = new Date();
    return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  };

  const appointment = (over: Partial<MyAppointment> = {}): MyAppointment => ({
    id: 1,
    date: shift(3),
    time: '09:30',
    overdue: false,
    caseId: 7,
    caseNumber: 'CASE-0007',
    participant: { id: 3, name: 'Ana Perez' },
    ...over,
  });

  beforeAll(() => registerLocaleData(localeEsCo));

  beforeEach(async () => {
    appointments = jasmine.createSpy('appointments').and.returnValue(of([appointment()]));
    modalInstance = {};
    modalOpen = jasmine.createSpy('open').and.callFake(() => ({
      componentInstance: modalInstance,
      result: new Promise((resolve) => (closeModal = resolve)),
    }));
    await TestBed.configureTestingModule({
      imports: [
        AgendaComponent,
        TranslocoTestingModule.forRoot({ langs: { es: {} }, translocoConfig: { availableLangs: ['es'], defaultLang: 'es' } }),
      ],
      providers: [
        provideRouter([]),
        { provide: MyWorkService, useValue: { appointments } },
        { provide: NgbModal, useValue: { open: modalOpen } },
      ],
    })
      // El calendario real no hace falta para probar la carga y el mapeo de citas
      .overrideComponent(AgendaComponent, { remove: { imports: [FullCalendarModule] }, add: { schemas: [NO_ERRORS_SCHEMA] } })
      .compileComponents();
  });

  const create = (): ComponentFixture<AgendaComponent> => {
    const fixture = TestBed.createComponent(AgendaComponent);
    fixture.detectChanges();
    return fixture;
  };
  const q = (fixture: ComponentFixture<AgendaComponent>, id: string) => fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`);

  it('asks the calendar only for the visible range (the end date is exclusive)', () => {
    const component = create().componentInstance;
    appointments.calls.reset();
    const success = jasmine.createSpy('success');
    component.loadEvents({ start: new Date(2026, 2, 1), end: new Date(2026, 3, 5) }, success, () => undefined);
    expect(appointments).toHaveBeenCalledOnceWith('2026-03-01', '2026-04-04');
    expect(success).toHaveBeenCalledWith([jasmine.objectContaining({ id: '1', allDay: false })]);
  });

  it('lists the upcoming appointments next to the calendar, from 30 days back to 30 days ahead', () => {
    appointments.and.returnValue(
      of([appointment({ id: 1, date: shift(-2) }), appointment({ id: 2, date: shift(0), time: null }), appointment({ id: 3, date: shift(5) })]),
    );
    const fixture = create();
    expect(appointments).toHaveBeenCalledWith(shift(-30), shift(30));
    const items = q(fixture, 'agenda-item');
    expect(items.length).toBe(3);
    expect(fixture.componentInstance.upcoming.map((a) => fixture.componentInstance.level(a))).toEqual(['overdue', 'today', 'upcoming']);
    expect(items[0].classList.contains('is-overdue')).toBeTrue();
    expect(items[1].classList.contains('is-today')).toBeTrue();
    expect(items[0].textContent).toContain('Ana Perez');
  });

  it('explains how to get appointments into the agenda when there are none', () => {
    appointments.and.returnValue(of([]));
    const fixture = create();
    expect(q(fixture, 'agenda-empty').length).toBe(1);
    expect(q(fixture, 'agenda-item').length).toBe(0);
    expect(q(fixture, 'agenda-schedule').length).toBe(1);
  });

  it('shows an appointment without time as an all-day event', () => {
    const event = create().componentInstance.toEvent(appointment({ time: null, caseNumber: null }));
    expect(event.allDay).toBeTrue();
    expect(event.title).toBe('Ana Perez · #7');
  });

  it('colors overdue, today and upcoming appointments differently, with no red', () => {
    const component = create().componentInstance;
    const colors = [shift(-5), shift(0), shift(5)].map((date) => component.toEvent(appointment({ date })).backgroundColor);
    expect(colors).toEqual([APPOINTMENT_COLORS.overdue, APPOINTMENT_COLORS.today, APPOINTMENT_COLORS.upcoming]);
    expect(new Set(colors).size).toBe(3);
    expect(colors).not.toContain('#f1556c');
  });

  it('opens the scheduling window with a case picker from the button', () => {
    const fixture = create();
    q(fixture, 'agenda-schedule')[0].click();
    expect(modalOpen).toHaveBeenCalledOnceWith(AppointmentModalComponent, jasmine.any(Object));
    expect(modalInstance['caseId']).toBeUndefined();
  });

  it('opens an existing appointment prefilled, from the list or from the calendar', () => {
    const fixture = create();
    const component = fixture.componentInstance;
    q(fixture, 'agenda-item')[0].click();
    expect(modalInstance).toEqual(jasmine.objectContaining({ caseId: 7, date: shift(3), time: '09:30' }));
    modalInstance = {};
    component.onEventClick({ event: { extendedProps: { appointment: appointment({ caseId: 9 }) } } } as never);
    expect(modalInstance['caseId']).toBe(9);
  });

  it('reloads the list after an appointment is saved, and not when the window is cancelled', async () => {
    const component = create().componentInstance;
    component.schedule();
    appointments.calls.reset();
    closeModal(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(appointments).toHaveBeenCalledTimes(1);

    component.schedule();
    appointments.calls.reset();
    closeModal(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(appointments).not.toHaveBeenCalled();
  });

  it('reports the failure to the calendar and shows a notice', () => {
    const fixture = create();
    appointments.and.returnValue(throwError(() => new Error('boom')));
    const failure = jasmine.createSpy('failure');
    fixture.componentInstance.loadEvents({ start: new Date(2026, 2, 1), end: new Date(2026, 3, 1) }, () => undefined, failure);
    fixture.detectChanges();
    expect(failure).toHaveBeenCalled();
    expect(q(fixture, 'agenda-error').length).toBe(1);
  });
});
