import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of, throwError } from 'rxjs';
import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { CaseListComponent } from './case-list.component';
import { CaseService } from '../../../core/services/case.service';
import { CasePdfService } from '../../../core/services/case-pdf.service';
import { TokenStorageService } from '../../../core/services/token-storage.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RoleService } from '../../../core/services/role.service';
import { CountryService } from '../../../core/services/country.service';
import { MyCasesPage, MyCasesQuery, MyWorkService } from '../../../core/services/my-work.service';
import { CaseStatus } from '../../../core/interfaces/case.interface';

describe('Social work case list', () => {
  const allCases: any[] = [
    {
      id: 36, caseNumber: 'LEGACY-A', status: CaseStatus.OPEN,
      participant: { fullName: 'Ana Perez', documentNumber: '12345', city: 'Bogota', state: 'DC' },
      createdBy: { firstName: 'Sara', firstLastName: 'Diaz', email: 'sara@example.test', status: 'ACTIVE' },
      intervention: 'Intervencion inicial',
      createdAt: '2026-10-16T12:00:00',
      consultationReason: 'Motivo detallado de consulta '.repeat(12),
      followUpPlans: [{ orientationAppointment: true, appointmentDate: new Date().toISOString() }],
    },
    { id: 37, status: CaseStatus.CLOSED },
    { id: 38, status: CaseStatus.IN_PROGRESS },
  ];

  let casesSpy: jasmine.Spy<(query: MyCasesQuery) => ReturnType<MyWorkService['cases']>>;
  const page = (cases: any[], total = cases.length, pageNumber = 1, limit = 10): MyCasesPage => ({
    cases,
    total,
    page: pageNumber,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  });

  beforeEach(async () => {
    registerLocaleData(localeEsCo);
    casesSpy = jasmine.createSpy('cases').and.returnValue(of(page(allCases)));
    await TestBed.configureTestingModule({
      imports: [
        CaseListComponent,
        TranslocoTestingModule.forRoot({
          langs: {
            es: {
              cases: {
                caseNumber: '# Caso', status: 'Estado',
                open: 'Abierto', closed: 'Cerrado', inProgress: 'En Progreso',
              },
            },
          },
          translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: CaseService, useValue: {} },
        { provide: MyWorkService, useValue: { cases: casesSpy } },
        { provide: CasePdfService, useValue: {} },
        { provide: TokenStorageService, useValue: { getUser: () => ({ id: 10 }) } },
        { provide: NotificationService, useValue: { showError: jasmine.createSpy('showError') } },
        { provide: RoleService, useValue: { hasAnyRole: () => true, isAdminCountry: () => false, canSupervise: () => false } },
        { provide: CountryService, useValue: { getAvailableCountries: () => [] } },
      ],
    }).compileComponents();
  });

  it('groups the ID, status and appointment alert and preserves case actions', () => {
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('table')?.classList.contains('table-nowrap')).toBeTrue();
    expect(element.querySelector('thead')?.classList.contains('bg-light')).toBeTrue();
    expect(element.querySelector('.entity-cell')?.textContent).toContain('12345');
    expect(element.querySelector('.entity-cell')?.textContent).toContain('Bogota / DC');
    expect(element.querySelectorAll('thead th').length).toBe(7);
    expect(element.querySelector('thead')?.textContent).not.toContain('adminCases.professional');
    expect(Array.from(element.querySelectorAll('thead th')).some((th) => th.textContent?.trim() === 'Estado')).toBeFalse();
    const identities = element.querySelectorAll('.case-identity');
    expect(identities[0].parentElement?.querySelector('.case-created-at')?.textContent).toContain('16/10/2026');
    expect(identities[1].parentElement?.querySelector('.case-created-at')?.textContent).toContain('—');
    ['#36', '#37', '#38'].forEach((id, index) => {
      expect(identities[index].querySelector('strong')?.textContent).toBe(id);
    });
    ['Abierto', 'Cerrado', 'En Progreso'].forEach((status, index) => {
      expect(identities[index].querySelector('.badge')?.textContent?.trim()).toBe(status);
    });
    ['bg-info', 'bg-success', 'bg-warning'].forEach((color, index) => {
      expect(identities[index].querySelector('.badge')?.classList.contains(color)).toBeTrue();
    });
    expect(identities[0].querySelector('.mdi-calendar-clock')).not.toBeNull();
    expect(element.querySelector('a[href="/cases/detail/36"]')).not.toBeNull();
    expect(element.querySelector('a[href="/cases/edit/36"]')).not.toBeNull();
    expect(element.querySelector('a[href="/cases/edit/37"]')).toBeNull();
    const reason = element.querySelector<HTMLElement>('.reason-cell');
    expect(reason?.textContent?.trim()).toBe('Motivo detallado de consulta '.repeat(12).trim());
    expect(getComputedStyle(reason!).whiteSpace).toBe('normal');
    expect(parseFloat(getComputedStyle(reason!).minWidth)).toBeGreaterThanOrEqual(320);
    fixture.componentInstance.toggleExpand(fixture.componentInstance.filteredCases[0]);
    fixture.detectChanges();
    expect(element.querySelector('.case-extra-row td[colspan]')?.getAttribute('colspan')).toBe('6');
    expect(element.querySelector('.case-extra-row')?.textContent).toContain('Intervencion inicial');
    fixture.componentInstance.toggleExpand(fixture.componentInstance.filteredCases[0]);
    fixture.detectChanges();
    expect(element.querySelector('.case-extra-row')).toBeNull();
  });

  it('asks the server for one page and sends search, status and sorting to it', fakeAsync(() => {
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    expect(casesSpy).toHaveBeenCalledOnceWith(jasmine.objectContaining({ page: 1, limit: 10, search: '', status: '' }));

    fixture.componentInstance.currentPage = 4;
    fixture.componentInstance.searchForm.patchValue({ searchTerm: '  #36 ' });
    tick(300);
    expect(casesSpy.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ page: 1, search: '#36' }));

    fixture.componentInstance.onStatusFilterChange(CaseStatus.CLOSED);
    expect(casesSpy.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ page: 1, status: CaseStatus.CLOSED }));

    fixture.componentInstance.sortBy('id');
    expect(casesSpy.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ sort: 'id', order: 'ASC' }));
    fixture.componentInstance.sortBy('id');
    expect(casesSpy.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ sort: 'id', order: 'DESC' }));

    fixture.componentInstance.onPageChange(3);
    expect(casesSpy.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ page: 3 }));
    fixture.destroy();
  }));

  it('shows the total reported by the server, not the size of the page', () => {
    casesSpy.and.returnValue(of(page(allCases, 45)));
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.totalItems).toBe(45);
    expect(fixture.nativeElement.querySelector('ngb-pagination')).not.toBeNull();
  });

  it('never sends a user or country id: the server decides the scope', () => {
    spyOn(TestBed.inject(RoleService), 'isAdminCountry').and.returnValue(true);
    casesSpy.and.returnValue(of(page([{ id: 41, status: CaseStatus.OPEN, createdById: 7 }, { id: 42, status: CaseStatus.OPEN, createdById: 8 }])));
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    const sent = casesSpy.calls.mostRecent().args[0] as Record<string, unknown>;
    expect(Object.keys(sent)).not.toContain('userId');
    expect(Object.keys(sent)).not.toContain('countryId');
    expect(fixture.componentInstance.totalItems).toBe(2);
    // Un administrador de país ve los casos de su país pero no edita ni elimina los ajenos
    expect(fixture.nativeElement.querySelector('a[href="/cases/edit/41"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/cases/detail/41"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('tbody .mdi-delete')).toBeNull();
    fixture.destroy();
  });

  it('offers the quick note only on open cases the user is responsible for', () => {
    casesSpy.and.returnValue(
      of(
        page([
          { id: 50, status: CaseStatus.OPEN, createdById: 7, assignedToId: 10 }, // recibido por transferencia
          { id: 51, status: CaseStatus.CLOSED, createdById: 10, assignedToId: 10 },
          { id: 52, status: CaseStatus.OPEN, createdById: 10, assignedToId: 99 }, // ya transferido a otro
        ]),
      ),
    );
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.cases.map((c) => component.canAddNote(c))).toEqual([true, false, false]);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="quick-note"]').length).toBe(1);
  });

  it('exports every page that matches the filters, not only the visible one', () => {
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    casesSpy.calls.reset();
    casesSpy.and.callFake((query: MyCasesQuery) =>
      of(page(query.page === 1 ? [allCases[0]] : [allCases[1]], 150, query.page, 100)),
    );
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    fixture.componentInstance.exportCsv();
    expect(casesSpy.calls.allArgs().map((args) => (args[0] as MyCasesQuery).page)).toEqual([1, 2]);
    expect(casesSpy.calls.first().args[0]).toEqual(jasmine.objectContaining({ limit: 100 }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.isExporting).toBeFalse();
  });

  it('keeps the screen usable when the server fails', () => {
    casesSpy.and.returnValue(throwError(() => new Error('boom')));
    const fixture = TestBed.createComponent(CaseListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.hasError).toBeTrue();
    expect(fixture.componentInstance.isLoading).toBeFalse();
    expect(fixture.componentInstance.cases).toEqual([]);
  });
});
