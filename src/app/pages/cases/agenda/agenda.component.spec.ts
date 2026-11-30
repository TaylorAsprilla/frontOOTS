import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { FullCalendarModule } from '@fullcalendar/angular';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of, throwError } from 'rxjs';
import { MyAppointment, MyWorkService, localDay } from '../../../core/services/my-work.service';
import { AgendaComponent } from './agenda.component';

describe('AgendaComponent', () => {
  let appointments: jasmine.Spy;

  const appointment = (over: Partial<MyAppointment> = {}): MyAppointment => ({
    id: 1,
    date: '2026-03-10',
    time: '09:30',
    overdue: false,
    caseId: 7,
    caseNumber: 'CASE-0007',
    participant: { id: 3, name: 'Ana Perez' },
    ...over,
  });

  beforeEach(async () => {
    appointments = jasmine.createSpy('appointments').and.returnValue(of([appointment()]));
    await TestBed.configureTestingModule({
      imports: [
        AgendaComponent,
        TranslocoTestingModule.forRoot({ langs: { es: {} }, translocoConfig: { availableLangs: ['es'], defaultLang: 'es' } }),
      ],
      providers: [provideRouter([]), { provide: MyWorkService, useValue: { appointments } }],
    })
      // El calendario real no hace falta para probar la carga y el mapeo de citas
      .overrideComponent(AgendaComponent, { remove: { imports: [FullCalendarModule] }, add: { schemas: [NO_ERRORS_SCHEMA] } })
      .compileComponents();
  });

  const create = () => TestBed.createComponent(AgendaComponent).componentInstance;

  it('asks only for the visible range (the end date is exclusive)', () => {
    const component = create();
    const success = jasmine.createSpy('success');
    component.loadEvents({ start: new Date(2026, 2, 1), end: new Date(2026, 3, 5) }, success, () => undefined);
    expect(appointments).toHaveBeenCalledOnceWith('2026-03-01', '2026-04-04');
    expect(success).toHaveBeenCalledWith([jasmine.objectContaining({ id: '1', start: '2026-03-10T09:30', allDay: false })]);
  });

  it('shows an appointment without time as an all-day event', () => {
    const event = create().toEvent(appointment({ time: null, caseNumber: null }));
    expect(event.allDay).toBeTrue();
    expect(event.start).toBe('2026-03-10');
    expect(event.title).toBe('Ana Perez · #7');
  });

  it('colors overdue, today and upcoming appointments differently', () => {
    const component = create();
    const today = localDay();
    const colors = [
      component.toEvent(appointment({ date: '2000-01-01' })).backgroundColor,
      component.toEvent(appointment({ date: today })).backgroundColor,
      component.toEvent(appointment({ date: '2999-01-01' })).backgroundColor,
    ];
    expect(new Set(colors).size).toBe(3);
  });

  it('opens the case of the selected appointment', () => {
    const component = create();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component.openCase({ event: { extendedProps: { caseId: 7 } } } as never);
    expect(navigate).toHaveBeenCalledOnceWith(['/cases/detail', 7]);
  });

  it('reports the failure to the calendar and shows a notice', () => {
    appointments.and.returnValue(throwError(() => new Error('boom')));
    const component = create();
    const failure = jasmine.createSpy('failure');
    component.loadEvents({ start: new Date(2026, 2, 1), end: new Date(2026, 3, 1) }, () => undefined, failure);
    expect(failure).toHaveBeenCalled();
    expect(component.loadError).toBeTrue();
  });
});
