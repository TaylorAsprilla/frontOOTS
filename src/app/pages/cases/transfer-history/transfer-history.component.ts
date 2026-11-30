import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule } from '@ngneat/transloco';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';

import {
  PersonRef,
  TransferEntityType,
  TransferHistoryDetail,
  TransferHistoryItem,
  TransferHistoryQuery,
  TransferHistoryStatus,
  TransferHistorySummary,
  TransferPeople,
  TransferTimeline,
} from '../../../core/interfaces/transfer-history.interface';
import { TransferHistoryService } from '../../../core/services/transfer-history.service';
import { CountryService } from '../../../core/services/country.service';
import { RoleService } from '../../../core/services/role.service';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { TransferTimelineComponent } from '../../../shared/components/transfer-timeline/transfer-timeline.component';

interface Filters {
  status: TransferHistoryStatus | 'ALL';
  from: string;
  to: string;
  transferredById: number | null;
  fromUserId: number | null;
  toUserId: number | null;
  countryId: number | null;
  search: string;
}

const EMPTY_FILTERS: Filters = {
  status: 'APPROVED',
  from: '',
  to: '',
  transferredById: null,
  fromUserId: null,
  toUserId: null,
  countryId: null,
  search: '',
};

/**
 * Historial de transferencias (solo lectura). Cada usuario recibe únicamente lo
 * que el backend le autoriza (todo, su país o sus asignaciones); los filtros
 * de esta pantalla solo restringen más, nunca amplían el acceso.
 */
@Component({
  selector: 'app-transfer-history',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NgbPaginationModule,
    TranslocoModule,
    LocalizedDatePipe,
    TransferTimelineComponent,
  ],
  templateUrl: './transfer-history.component.html',
})
export class TransferHistoryComponent implements OnInit, OnDestroy {
  private readonly service = inject(TransferHistoryService);
  private readonly countryService = inject(CountryService);
  private readonly roleService = inject(RoleService);
  private readonly destroy$ = new Subject<void>();
  private readonly search$ = new Subject<string>();

  readonly statuses: (TransferHistoryStatus | 'ALL')[] = ['APPROVED', 'ALL', 'PENDING', 'AWAITING_REPORT', 'REJECTED'];
  readonly pageSizes = [10, 20, 50];

  filters: Filters = { ...EMPTY_FILTERS };
  order: 'ASC' | 'DESC' = 'DESC';
  page = 1;
  pageSize = 20;

  items: TransferHistoryItem[] = [];
  total = 0;
  updatedAt: string | null = null;
  summary: TransferHistorySummary | null = null;
  people: TransferPeople = { previousResponsible: [], newResponsible: [], requestedBy: [] };
  countries: { id: number; name: string }[] = [];

  isLoading = false;
  hasError = false;
  summaryError = false;

  // Detalle
  selected: TransferHistoryDetail | null = null;
  detailLoading = false;
  detailError = false;
  traceType: TransferEntityType = 'CASE';
  trace: TransferTimeline | null = null;
  traceLoading = false;

  /** Solo ADMIN elige país; para el resto el backend ya limita a su ámbito */
  get canFilterCountry(): boolean {
    return this.roleService.isAdmin();
  }

  ngOnInit(): void {
    this.search$.pipe(debounceTime(400), distinctUntilChanged(), takeUntil(this.destroy$)).subscribe(() => this.applyFilters());

    this.service
      .people()
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (people) => (this.people = people), error: () => undefined });

    if (this.canFilterCountry) {
      this.countryService
        .getCountries()
        .pipe(takeUntil(this.destroy$))
        .subscribe({ next: (list) => (this.countries = list ?? []), error: () => undefined });
    }

    this.reload();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearch(value: string): void {
    this.filters.search = value;
    this.search$.next(value.trim());
  }

  applyFilters(): void {
    this.page = 1;
    this.reload();
  }

  clearFilters(): void {
    this.filters = { ...EMPTY_FILTERS };
    this.applyFilters();
  }

  toggleOrder(): void {
    this.order = this.order === 'DESC' ? 'ASC' : 'DESC';
    this.applyFilters();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadList();
  }

  onPageSizeChange(): void {
    this.applyFilters();
  }

  reload(): void {
    this.loadList();
    this.loadSummary();
  }

  private query(): TransferHistoryQuery {
    const f = this.filters;
    return {
      page: this.page,
      limit: this.pageSize,
      order: this.order,
      status: f.status,
      from: f.from,
      to: f.to,
      transferredById: f.transferredById,
      fromUserId: f.fromUserId,
      toUserId: f.toUserId,
      countryId: this.canFilterCountry ? f.countryId : null,
      search: f.search.trim(),
    };
  }

  private loadList(): void {
    this.isLoading = true;
    this.hasError = false;
    this.service
      .list(this.query())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result) => {
          this.items = result.items;
          this.total = result.total;
          this.updatedAt = result.updatedAt;
          this.isLoading = false;
        },
        error: () => {
          this.items = [];
          this.total = 0;
          this.isLoading = false;
          this.hasError = true;
        },
      });
  }

  private loadSummary(): void {
    this.summaryError = false;
    const q = this.query();
    this.service
      .summary({ from: q.from, to: q.to, countryId: q.countryId })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (summary) => (this.summary = summary),
        error: () => {
          this.summary = null;
          this.summaryError = true;
        },
      });
  }

  // ───────────────────────────── Detalle ─────────────────────────────

  open(item: TransferHistoryItem): void {
    this.selected = null;
    this.detailError = false;
    this.detailLoading = true;
    this.traceType = 'CASE';
    this.trace = null;
    this.service
      .detail(item.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (detail) => {
          this.selected = detail;
          this.trace = detail.timeline;
          this.detailLoading = false;
        },
        error: () => {
          this.detailLoading = false;
          this.detailError = true;
        },
      });
  }

  close(): void {
    this.selected = null;
    this.detailLoading = false;
    this.detailError = false;
    this.trace = null;
  }

  /** Alterna entre la trazabilidad del caso y la de todos los casos del participante */
  showTrace(type: TransferEntityType): void {
    if (!this.selected || type === this.traceType) return;
    this.traceType = type;
    this.traceLoading = true;
    const id = type === 'CASE' ? this.selected.caseId : this.selected.participant.id;
    this.service
      .timeline(type, id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (timeline) => {
          this.trace = timeline;
          this.traceLoading = false;
        },
        error: () => {
          this.trace = null;
          this.traceLoading = false;
        },
      });
  }

  person(p: PersonRef | null | undefined): string {
    return p?.name || '—';
  }

  statusClass(status: TransferHistoryStatus): string {
    if (status === 'APPROVED') return 'bg-success';
    if (status === 'REJECTED') return 'bg-danger';
    return 'bg-warning text-dark';
  }

  trackById(_: number, item: TransferHistoryItem): number {
    return item.id;
  }
}
