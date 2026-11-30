import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of, throwError } from 'rxjs';
import {
  TransferHistoryDetail,
  TransferHistoryItem,
  TransferHistoryPage,
} from '../../../core/interfaces/transfer-history.interface';
import { CountryService } from '../../../core/services/country.service';
import { RoleService } from '../../../core/services/role.service';
import { TransferHistoryService } from '../../../core/services/transfer-history.service';
import { TransferHistoryComponent } from './transfer-history.component';

describe('TransferHistoryComponent', () => {
  beforeAll(() => registerLocaleData(localeEsCo));

  let fixture: ComponentFixture<TransferHistoryComponent>;
  let service: jasmine.SpyObj<TransferHistoryService>;
  let isAdmin = false;

  const item = (over: Partial<TransferHistoryItem> = {}): TransferHistoryItem => ({
    id: 1,
    type: 'CASE',
    status: 'APPROVED',
    at: '2026-03-01T10:00:00.000Z',
    requestedAt: '2026-02-28T10:00:00.000Z',
    reviewedAt: '2026-03-01T10:00:00.000Z',
    caseId: 7,
    caseNumber: 'CASE-0007',
    participant: { id: 3, name: 'Ana Pérez' },
    country: { id: 1, name: 'Colombia' },
    previousResponsible: { id: 10, name: 'Luis Gómez' },
    newResponsible: { id: 11, name: 'Marta Ruiz' },
    requestedBy: { id: 12, name: 'Coord Uno' },
    approvedBy: { id: 13, name: 'Sup Uno' },
    reason: 'Cambio de sede',
    ...over,
  });

  const page = (items: TransferHistoryItem[], total = items.length): TransferHistoryPage => ({
    items,
    total,
    page: 1,
    limit: 20,
    totalPages: Math.ceil(total / 20),
    updatedAt: '2026-03-02T00:00:00.000Z',
  });

  const detail = (): TransferHistoryDetail => ({
    ...item(),
    report: { workSummary: 'Trabajo', assessment: null, achievements: null, recommendations: null, reportedAt: null, reviewNote: null },
    timeline: {
      entityType: 'CASE',
      entityId: 7,
      events: [
        { kind: 'INITIAL', at: '2026-01-01T00:00:00.000Z', caseId: 7, caseNumber: 'CASE-0007', responsible: { id: 10, name: 'Luis Gómez' } },
        { kind: 'TRANSFER', ...item() },
      ],
    },
  });

  const setup = async () => {
    service = jasmine.createSpyObj<TransferHistoryService>('TransferHistoryService', ['list', 'summary', 'people', 'detail', 'timeline']);
    service.list.and.returnValue(of(page([item()])));
    service.summary.and.returnValue(
      of({ total: 1, participantsAffected: 1, casesTransferred: 1, period: { from: '2026-02-01', to: '2026-03-01', count: 1 }, byStatus: {}, updatedAt: '' }),
    );
    service.people.and.returnValue(of({ previousResponsible: [], newResponsible: [], requestedBy: [] }));
    service.detail.and.returnValue(of(detail()));
    await TestBed.configureTestingModule({
      imports: [
        TransferHistoryComponent,
        TranslocoTestingModule.forRoot({ langs: { es: {} }, translocoConfig: { availableLangs: ['es'], defaultLang: 'es' } }),
      ],
      providers: [
        provideRouter([]),
        { provide: TransferHistoryService, useValue: service },
        { provide: RoleService, useValue: { isAdmin: () => isAdmin } },
        { provide: CountryService, useValue: { getCountries: () => of([{ id: 1, name: 'Colombia' }]) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TransferHistoryComponent);
    fixture.detectChanges();
  };

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);
  const all = (id: string) => fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`);

  beforeEach(() => {
    isAdmin = false;
  });

  it('carga la primera página desde el backend y muestra las filas', async () => {
    await setup();
    expect(service.list).toHaveBeenCalledWith(jasmine.objectContaining({ page: 1, limit: 20, order: 'DESC', status: 'APPROVED' }));
    expect(all('row').length).toBe(1);
    expect(q('row').textContent).toContain('Ana Pérez');
    expect(q('row').textContent).toContain('Luis Gómez');
    expect(q('row').textContent).toContain('Marta Ruiz');
  });

  it('muestra "—" cuando un dato no quedó registrado', async () => {
    await setup();
    service.list.and.returnValue(of(page([item({ previousResponsible: null, reason: null })])));
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(q('row').textContent).toContain('—');
  });

  it('muestra el estado vacío', async () => {
    await setup();
    service.list.and.returnValue(of(page([])));
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(q('empty')).not.toBeNull();
    expect(all('row').length).toBe(0);
  });

  it('muestra el error y permite reintentar', async () => {
    await setup();
    service.list.and.returnValue(throwError(() => new Error('boom')));
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(q('error')).not.toBeNull();
    service.list.and.returnValue(of(page([item()])));
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(q('error')).toBeNull();
    expect(all('row').length).toBe(1);
  });

  it('cambiar de página pide esa página al backend', async () => {
    await setup();
    service.list.calls.reset();
    fixture.componentInstance.onPageChange(3);
    expect(service.list).toHaveBeenCalledWith(jasmine.objectContaining({ page: 3 }));
  });

  it('invertir el orden vuelve a la página 1 con orden ascendente', async () => {
    await setup();
    fixture.componentInstance.page = 4;
    service.list.calls.reset();
    fixture.componentInstance.toggleOrder();
    expect(service.list).toHaveBeenCalledWith(jasmine.objectContaining({ page: 1, order: 'ASC' }));
  });

  it('la búsqueda se envía al backend con retraso y reinicia la página', fakeAsync(() => {
    TestBed.resetTestingModule();
    setup().then(() => undefined);
    tick();
    service.list.calls.reset();
    fixture.componentInstance.page = 5;
    fixture.componentInstance.onSearch('  ana  ');
    tick(100);
    expect(service.list).not.toHaveBeenCalled();
    tick(400);
    expect(service.list).toHaveBeenCalledWith(jasmine.objectContaining({ page: 1, search: 'ana' }));
  }));

  it('un rol que no es ADMIN nunca envía el filtro de país', async () => {
    await setup();
    fixture.componentInstance.filters.countryId = 99;
    service.list.calls.reset();
    fixture.componentInstance.applyFilters();
    expect(service.list).toHaveBeenCalledWith(jasmine.objectContaining({ countryId: null }));
    expect(fixture.nativeElement.querySelector('#th-country')).toBeNull();
  });

  it('ADMIN ve el filtro de país y lo envía', async () => {
    isAdmin = true;
    await setup();
    fixture.componentInstance.filters.countryId = 2;
    service.list.calls.reset();
    fixture.componentInstance.applyFilters();
    expect(service.list).toHaveBeenCalledWith(jasmine.objectContaining({ countryId: 2 }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#th-country')).not.toBeNull();
  });

  it('limpiar filtros restablece los valores y recarga', async () => {
    await setup();
    fixture.componentInstance.filters.search = 'x';
    fixture.componentInstance.filters.status = 'REJECTED';
    service.list.calls.reset();
    fixture.componentInstance.clearFilters();
    expect(fixture.componentInstance.filters.status).toBe('APPROVED');
    expect(fixture.componentInstance.filters.search).toBe('');
    expect(service.list).toHaveBeenCalled();
  });

  it('abre el detalle con la línea de tiempo y alterna a la del participante', async () => {
    await setup();
    fixture.componentInstance.open(item());
    fixture.detectChanges();
    expect(service.detail).toHaveBeenCalledWith(1);
    expect(q('detail')).not.toBeNull();
    expect(q('timeline')).not.toBeNull();

    service.timeline.and.returnValue(of({ entityType: 'PARTICIPANT', entityId: 3, events: [] }));
    fixture.componentInstance.showTrace('PARTICIPANT');
    expect(service.timeline).toHaveBeenCalledWith('PARTICIPANT', 3);
  });

  it('muestra un error cuando el detalle no se puede cargar', async () => {
    await setup();
    service.detail.and.returnValue(throwError(() => new Error('403')));
    fixture.componentInstance.open(item());
    fixture.detectChanges();
    expect(fixture.componentInstance.detailError).toBeTrue();
    fixture.componentInstance.close();
    fixture.detectChanges();
    expect(q('detail')).toBeNull();
  });
});
