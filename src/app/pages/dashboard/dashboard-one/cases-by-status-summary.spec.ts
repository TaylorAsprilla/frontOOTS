import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { NgApexchartsModule } from 'ng-apexcharts';
import { DashboardOneComponent } from './dashboard-one.component';
import { MyDay, MyStats, MyWorkService } from '../../../core/services/my-work.service';
import { of, throwError } from 'rxjs';

const stats = (over: Partial<MyStats> = {}): MyStats => ({
  totalParticipants: 2,
  totalCases: 2,
  byStatus: { open: 1, closed: 1 },
  openCases: 1,
  closedCases: 1,
  pendingFollowUps: 1,
  year: new Date().getFullYear(),
  byMonth: [{ month: `${new Date().getFullYear()}-03`, created: 2, closed: 1 }],
  recentCases: [{ id: 41, caseNumber: 'CASE-0041', status: 'open', createdAt: '2026-03-01T00:00:00Z', participant: { fullName: 'Ana Perez' } }],
  ...over,
});

const day = (over: Partial<MyDay> = {}): MyDay => ({
  today: '2026-03-03',
  upcomingDays: 7,
  inactiveDays: 30,
  appointments: [],
  inactiveCases: [],
  moreInactiveCases: false,
  pendingTransferReports: 0,
  ...over,
});

describe('Cases by status summary', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DashboardOneComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        {
          provide: MyWorkService,
          useValue: {
            stats: jasmine.createSpy('stats').and.returnValue(of(stats())),
            day: jasmine.createSpy('day').and.returnValue(of(day())),
          },
        },
      ],
    }).overrideComponent(DashboardOneComponent, {
      remove: { imports: [NgApexchartsModule] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    }).compileComponents();
    spyOn(DashboardOneComponent.prototype, 'ngOnInit');
  });

  it('shows the total and counts with percentages matching the donut series', () => {
    const fixture = TestBed.createComponent(DashboardOneComponent);
    const component = fixture.componentInstance;
    component.initChart();
    component.totalCases = 100;
    component.openCases = 72;
    component.closedCases = 28;
    component.updateCasesByStatusChart();
    fixture.detectChanges();
    expect(component.caseStatusSummary.map((item) => item.count)).toEqual([72, 28, 0]);
    expect(component.caseStatusSummary.map((item) => item.percentage)).toEqual([72, 28, 0]);
    expect(component.casesByStatusChart.series).toEqual([72, 28, 0]);
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.case-status-total strong')?.textContent).toBe('100');
    expect(element.querySelectorAll('.case-status-summary li').length).toBe(3);
    expect(element.querySelector('.case-status-values')?.textContent).toContain('72%');
    component.totalCases = 4;
    component.openCases = 1;
    component.closedCases = 1;
    component.updateCasesByStatusChart();
    fixture.detectChanges();
    expect(component.caseStatusSummary.map((item) => item.percentage)).toEqual([25, 25, 50]);
    expect(element.querySelector('.case-status-total strong')?.textContent).toBe('4');
  });

  it('avoids invalid percentages and keeps the empty state when no cases exist', () => {
    const fixture = TestBed.createComponent(DashboardOneComponent);
    fixture.componentInstance.initChart();
    fixture.componentInstance.updateCasesByStatusChart();
    fixture.detectChanges();
    expect(fixture.componentInstance.caseStatusSummary.map((item) => item.percentage)).toEqual([0, 0, 0]);
    expect(fixture.nativeElement.querySelector('.case-status-total')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('dashboard.charts.noData');
  });

  it('takes the figures from the server without sending a user or country id', () => {
    const component = TestBed.createComponent(DashboardOneComponent).componentInstance;
    component.initChart();
    component.loadDashboardData();
    const myWork = TestBed.inject(MyWorkService) as jasmine.SpyObj<MyWorkService>;
    expect(myWork.stats).toHaveBeenCalledOnceWith({});
    expect(component.totalParticipants).toBe(2);
    expect(component.totalCases).toBe(2);
    expect(component.openCases).toBe(1);
    expect(component.closedCases).toBe(1);
    expect(component.pendingFollowUps).toBe(1);
    expect(component.recentCases.map((c) => c.id)).toEqual([41]);
    const march = `${new Date().getFullYear()}-03`;
    expect(component.casesByMonth[march]).toBe(2);
    expect(component.closedCasesByMonth[march]).toBe(1);
    expect(Object.keys(component.casesByMonth).length).toBe(12);
  });

  it('asks the server for the selected month and for everything again on reset', () => {
    const component = TestBed.createComponent(DashboardOneComponent).componentInstance;
    component.initChart();
    const myWork = TestBed.inject(MyWorkService) as jasmine.SpyObj<MyWorkService>;
    component.date = { year: 2026, month: 3, day: 15 };
    component.applyDateFilter();
    expect(myWork.stats).toHaveBeenCalledWith({ year: 2026, month: 3 });
    expect(component.isFiltered).toBeTrue();
    component.resetDateFilter();
    expect(myWork.stats.calls.mostRecent().args).toEqual([{}]);
    expect(component.isFiltered).toBeFalse();
  });

  it('shows zeroed cards instead of failing when the figures cannot be loaded', () => {
    const myWork = TestBed.inject(MyWorkService) as jasmine.SpyObj<MyWorkService>;
    myWork.stats.and.returnValue(throwError(() => new Error('boom')));
    const component = TestBed.createComponent(DashboardOneComponent).componentInstance;
    component.initChart();
    component.loadDashboardData();
    expect(component.statisticsCardData.length).toBe(4);
    expect(component.totalCases).toBe(0);
  });

  describe('Mi día', () => {
    const q = (element: HTMLElement, id: string) => element.querySelectorAll(`[data-testid="${id}"]`);

    it('lists appointments, inactive cases and pending transfer reports', () => {
      const myWork = TestBed.inject(MyWorkService) as jasmine.SpyObj<MyWorkService>;
      myWork.day.and.returnValue(
        of(
          day({
            appointments: [
              { id: 1, date: '2026-03-01', time: '09:30', overdue: true, caseId: 7, caseNumber: 'CASE-0007', participant: { id: 3, name: 'Ana Perez' } },
              { id: 2, date: '2026-03-03', time: null, overdue: false, caseId: 8, caseNumber: null, participant: { id: 4, name: 'Luis Gomez' } },
              { id: 3, date: '2026-03-06', time: null, overdue: false, caseId: 9, caseNumber: null, participant: { id: 5, name: 'Rosa Diaz' } },
            ],
            inactiveCases: [{ caseId: 12, caseNumber: null, participant: { id: 6, name: 'Juan Ruiz' }, lastActivity: '2026-01-10T00:00:00Z' }],
            pendingTransferReports: 2,
          }),
        ),
      );
      const fixture = TestBed.createComponent(DashboardOneComponent);
      const component = fixture.componentInstance;
      component.initChart();
      component.updateCasesByStatusChart();
      component.loadMyDay();
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;
      expect(q(element, 'my-day-appointment').length).toBe(3);
      // Calendario: un cuadro por día, empezando por hoy
      const cells = q(element, 'my-day-cell');
      expect(cells.length).toBe(7);
      expect(component.myDayWeek.map((d) => d.date)).toEqual([
        '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09',
      ]);
      expect(cells[0].classList.contains('is-today')).toBeTrue();
      expect(cells[1].classList.contains('is-today')).toBeFalse();
      // Cada cita cae en el cuadro de su día
      expect(component.myDayWeek.map((d) => d.appointments.map((a) => a.id))).toEqual([[2], [], [], [3], [], [], []]);
      // La vencida va aparte, en tono pizarra (sin rojo)
      const overdue = q(element, 'my-day-overdue');
      expect(overdue.length).toBe(1);
      expect(component.overdueAppointments.map((a) => a.id)).toEqual([1]);
      expect(overdue[0].querySelectorAll('.my-day-chip').length).toBe(1);
      const myDay = q(element, 'my-day')[0] as HTMLElement;
      expect(myDay.querySelector('.my-day-badge-overdue')).not.toBeNull();
      expect(myDay.querySelector('.bg-danger')).toBeNull();
      // Desde aquí también se agenda una cita
      expect(q(element, 'my-day-schedule').length).toBe(1);
      expect(q(element, 'my-day-inactive').length).toBe(1);
      expect(q(element, 'my-day-reports').length).toBe(1);
      expect(component.myDay!.appointments.map((a) => component.appointmentLevel(a))).toEqual(['overdue', 'today', 'upcoming']);
      expect(element.querySelector('a[href="/cases/detail/7"]')).not.toBeNull();
      expect(element.querySelector('a[href="/cases/agenda"]')).not.toBeNull();
      // La fecha YYYY-MM-DD se interpreta como fecha local, sin desfase de un día
      expect(component.asLocalDate('2026-03-01').getDate()).toBe(1);
    });

    it('shows a clear message when there is nothing pending', () => {
      const fixture = TestBed.createComponent(DashboardOneComponent);
      const component = fixture.componentInstance;
      component.initChart();
      component.updateCasesByStatusChart();
      component.loadMyDay();
      fixture.detectChanges();
      expect(q(fixture.nativeElement, 'my-day-empty').length).toBe(1);
      // El calendario se muestra igual, con los días libres
      expect(q(fixture.nativeElement, 'my-day-cell').length).toBe(7);
      expect(q(fixture.nativeElement, 'my-day-overdue').length).toBe(0);
    });

    it('offers a retry when it cannot be loaded', () => {
      const myWork = TestBed.inject(MyWorkService) as jasmine.SpyObj<MyWorkService>;
      myWork.day.and.returnValue(throwError(() => new Error('boom')));
      const fixture = TestBed.createComponent(DashboardOneComponent);
      const component = fixture.componentInstance;
      component.initChart();
      component.updateCasesByStatusChart();
      component.loadMyDay();
      fixture.detectChanges();
      expect(q(fixture.nativeElement, 'my-day-error').length).toBe(1);
      myWork.day.and.returnValue(of(day()));
      component.loadMyDay();
      fixture.detectChanges();
      expect(q(fixture.nativeElement, 'my-day-error').length).toBe(0);
    });
  });

  it('renders the average without a percentage or cap and updates when totals change', () => {
    const fixture = TestBed.createComponent(DashboardOneComponent);
    const component = fixture.componentInstance;
    component.initChart();
    component.updateCasesByStatusChart();
    component.totalParticipants = 100;
    component.totalCases = 150;
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(component.averageCasesPerParticipant).toBe(1.5);
    expect(element.querySelector('.participant-average-value')?.textContent?.trim()).toBe('1.50');
    expect(element.textContent).not.toContain('dashboard.tables.recentParticipants');
    expect(element.textContent).toContain('dashboard.tables.recentCasesTitle');
    expect(element.querySelector('.participant-average')?.textContent).not.toContain('%');
    component.totalParticipants = 3;
    component.totalCases = 1;
    fixture.detectChanges();
    expect(element.querySelector('.participant-average-value')?.textContent?.trim()).toBe('0.33');
    component.totalCases = 0;
    fixture.detectChanges();
    expect(element.querySelector('.participant-average-value')?.textContent?.trim()).toBe('0.00');
    component.totalParticipants = 0;
    fixture.detectChanges();
    expect(component.averageCasesPerParticipant).toBeNull();
    expect(element.querySelector('.participant-average-value')?.textContent?.trim()).toBe('—');
    expect(element.querySelector('.participant-average')?.textContent).toContain('dashboard.charts.averageUnavailable');
  });
});
