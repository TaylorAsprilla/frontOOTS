import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { NgbPaginationModule, NgbDropdownModule, NgbTooltipModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { EMPTY, Subject, expand, reduce, takeUntil, debounceTime, distinctUntilChanged, finalize } from 'rxjs';

import { CaseService } from '../../../core/services/case.service';
import { CasePdfService } from '../../../core/services/case-pdf.service';
import { TokenStorageService } from '../../../core/services/token-storage.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PageTitleComponent } from '../../../shared/page-title/page-title.component';
import { BreadcrumbItem } from '../../../shared/page-title/page-title.model';
import { CaseStatus, CaseType } from '../../../core/interfaces/case.interface';
import { MyWorkService } from '../../../core/services/my-work.service';
import { downloadCsv, toCsv } from '../../../core/utils/csv-export';
import { QuickNoteModalComponent } from '../../../shared/components/quick-note-modal/quick-note-modal.component';
import { AppointmentModalComponent } from '../../../shared/components/appointment-modal/appointment-modal.component';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { RoleService } from '../../../core/services/role.service';
import { CountryService } from '../../../core/services/country.service';
import { participantFullName } from '../../../shared/participant-table-helpers';

@Component({
  selector: 'app-case-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    NgbPaginationModule,
    NgbDropdownModule,
    NgbTooltipModule,
    TranslocoModule,
    PageTitleComponent,
    LocalizedDatePipe,
  ],
  templateUrl: './case-list.component.html',
  styleUrls: ['./case-list.component.scss'],
})
export class CaseListComponent implements OnInit, OnDestroy {
  private readonly roleService = inject(RoleService);
  canSupervise(): boolean {
    return this.roleService.canSupervise();
  }

  canCreateCase(): boolean {
    // ADMIN, COORDINADOR y TRABAJO_SOCIAL pueden crear
    return this.roleService.hasAnyRole('ADMIN', 'COORDINADOR', 'TRABAJO_SOCIAL');
  }
  /** Responsable actual: el asignado por transferencia o, si no hay, quien creó el caso */
  private isResponsible(caseItem: { assignedToId?: number | null; createdById?: number | null }): boolean {
    return (caseItem.assignedToId ?? caseItem.createdById) === this.tokenStorageService.getUser()?.id;
  }

  canManageCase(caseItem: { assignedToId?: number | null; createdById?: number | null }): boolean {
    return !this.roleService.isAdminCountry() || this.isResponsible(caseItem);
  }

  /** Nota rápida: el responsable del caso (o ADMIN_COUNTRY en su país), con el caso abierto */
  canAddNote(caseItem: { status: string; assignedToId?: number | null; createdById?: number | null }): boolean {
    return caseItem.status !== 'closed' && (this.roleService.isAdminCountry() || this.isResponsible(caseItem));
  }

  canEditCase(caseItem: { status: string; assignedToId?: number | null; createdById?: number | null }): boolean {
    return caseItem.status !== 'closed' && this.canManageCase(caseItem);
  }
  private readonly caseService = inject(CaseService);
  private readonly myWork = inject(MyWorkService);
  private readonly modalService = inject(NgbModal);
  private readonly casePdfService = inject(CasePdfService);
  private readonly tokenStorageService = inject(TokenStorageService);
  private readonly notificationService = inject(NotificationService);
  private readonly countryService = inject(CountryService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly translocoService = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  // Data and state
  cases: any[] = [];
  filteredCases: any[] = [];
  isLoading = false;
  hasError = false;
  isExporting = false;
  readonly downloadingPdf = new Set<number>();

  // Pagination
  currentPage = 1;
  pageSize = 10;
  totalItems = 0;
  expandedCaseId: number | null = null;
  getProfessionalFullName = participantFullName;

  // Filters
  searchForm!: FormGroup;
  statusFilter: CaseStatus | 'all' = 'all';

  // Sorting
  sortColumn: 'id' | 'participantName' | 'status' | 'createdAt' | null = null;
  sortDirection: 'asc' | 'desc' = 'asc';

  // Breadcrumb
  breadcrumbItems: BreadcrumbItem[] = [{ label: 'cases.title', active: true }];

  // Status options
  statusOptions: Array<{ value: CaseStatus | 'all'; label: string }> = [
    { value: 'all', label: 'cases.allStatuses' },
    { value: CaseStatus.OPEN, label: 'cases.open' },
    { value: CaseStatus.IN_PROGRESS, label: 'cases.inProgress' },
    { value: CaseStatus.CLOSED, label: 'cases.closed' },
  ];

  // Math utility for templates
  Math = Math;

  ngOnInit(): void {
    this.initializeSearchForm();
    this.setupSearchSubscription();
    this.loadCases();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeSearchForm(): void {
    this.searchForm = this.formBuilder.group({
      searchTerm: [''],
    });
  }

  private setupSearchSubscription(): void {
    this.searchForm
      .get('searchTerm')
      ?.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.currentPage = 1;
        this.loadCases();
      });
  }

  /** Filtros actuales; el backend decide el alcance (mis casos o, para ADMIN_COUNTRY, su país) */
  private query(page: number, limit: number) {
    return {
      page,
      limit,
      search: (this.searchForm.get('searchTerm')?.value ?? '').trim(),
      status: this.statusFilter === 'all' ? ('' as const) : this.statusFilter,
      sort: this.sortColumn ?? ('' as const),
      order: this.sortColumn ? (this.sortDirection === 'asc' ? ('ASC' as const) : ('DESC' as const)) : undefined,
    };
  }

  /** Carga solo la página visible: la búsqueda, el estado y el orden se resuelven en el servidor */
  loadCases(): void {
    this.isLoading = true;
    this.hasError = false;
    this.expandedCaseId = null;

    this.myWork
      .cases(this.query(this.currentPage, this.pageSize))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.cases = response.cases;
          this.filteredCases = response.cases;
          this.totalItems = response.total;
          this.isLoading = false;
          // Si la página quedó vacía (p. ej. tras eliminar el último caso), retrocede
          if (response.cases.length === 0 && this.currentPage > 1) {
            this.currentPage = Math.max(1, response.totalPages);
            this.loadCases();
          }
        },
        error: () => {
          this.cases = [];
          this.filteredCases = [];
          this.totalItems = 0;
          this.isLoading = false;
          this.hasError = true;
        },
      });
  }

  onStatusFilterChange(status: CaseStatus | 'all'): void {
    this.statusFilter = status;
    this.currentPage = 1;
    this.loadCases();
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.loadCases();
  }

  /** Registro rápido de una nota de progreso sin abrir el formulario del caso */
  openQuickNote(caseItem: any): void {
    const ref = this.modalService.open(QuickNoteModalComponent, { size: 'lg', backdrop: 'static' });
    ref.componentInstance.caseId = caseItem.id;
    ref.componentInstance.caseLabel = `${caseItem.caseNumber || '#' + caseItem.id} · ${this.getParticipantName(caseItem)}`;
    ref.result.then(
      (saved) => {
        if (saved) this.loadCases();
      },
      () => undefined,
    );
  }

  /** Agendar cita: mismo permiso que la nota rápida, salvo en consultas breves (no tienen seguimiento) */
  canSchedule(caseItem: { status: string; caseType?: CaseType; assignedToId?: number | null; createdById?: number | null }): boolean {
    return this.canAddNote(caseItem) && !this.isBriefConsultation(caseItem);
  }

  /** Agenda, cambia o quita la próxima cita de seguimiento del caso */
  openAppointment(caseItem: any): void {
    const plans: any[] = caseItem.followUpPlans ?? [];
    const current = [...plans].reverse().find((p) => p.orientationAppointment && p.appointmentDate);
    const ref = this.modalService.open(AppointmentModalComponent, { backdrop: 'static' });
    ref.componentInstance.caseId = caseItem.id;
    ref.componentInstance.caseLabel = `${this.getParticipantName(caseItem)} · ${caseItem.caseNumber || '#' + caseItem.id}`;
    ref.componentInstance.date = current?.appointmentDate ? String(current.appointmentDate).slice(0, 10) : null;
    ref.componentInstance.time = current?.appointmentTime ? String(current.appointmentTime).slice(0, 5) : null;
    ref.result.then(
      (changed) => {
        if (changed) this.loadCases();
      },
      () => undefined,
    );
  }

  /** Exporta a CSV (Excel) todos los casos que cumplen los filtros actuales, no solo la página visible */
  exportCsv(): void {
    if (this.isExporting) return;
    this.isExporting = true;
    const PAGE = 100;
    const MAX_PAGES = 50;
    this.myWork
      .cases(this.query(1, PAGE))
      .pipe(
        expand((res) => (res.page < res.totalPages && res.page < MAX_PAGES ? this.myWork.cases(this.query(res.page + 1, PAGE)) : EMPTY)),
        reduce((all, res) => all.concat(res.cases), [] as any[]),
        takeUntil(this.destroy$),
        finalize(() => (this.isExporting = false)),
      )
      .subscribe({
        next: (rows) => {
          const t = (key: string) => this.translocoService.translate(key);
          const day = (value?: string) => (value ? String(value).slice(0, 10) : '');
          const csv = toCsv(rows, [
            { header: t('cases.export.case'), value: (c) => c.caseNumber || c.id },
            { header: t('cases.export.participant'), value: (c) => c.participant?.fullName },
            { header: t('cases.export.document'), value: (c) => c.participant?.documentNumber },
            { header: t('cases.export.status'), value: (c) => t(this.getStatusLabel(c.status)) },
            { header: t('cases.export.type'), value: (c) => t(this.getCaseTypeLabel(c)) },
            { header: t('cases.export.createdAt'), value: (c) => day(c.createdAt) },
            { header: t('cases.export.closedAt'), value: (c) => day(c.closedAt) },
            { header: t('cases.export.notes'), value: (c) => this.getProgressNotesCount(c) },
            { header: t('cases.export.city'), value: (c) => this.getLocation(c) },
            { header: t('cases.export.country'), value: (c) => this.getCountryName(c) },
            { header: t('cases.export.reason'), value: (c) => c.consultationReason },
          ]);
          downloadCsv(`casos-${new Date().toISOString().slice(0, 10)}.csv`, csv);
        },
        error: () => this.notificationService.showError(this.translocoService.translate('cases.export.error')),
      });
  }

  downloadPdf(caseItem: any): void {
    if (!caseItem.id || this.downloadingPdf.has(caseItem.id)) return;
    this.downloadingPdf.add(caseItem.id);
    this.caseService
      .downloadCasePdf(caseItem.id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.downloadingPdf.delete(caseItem.id)),
      )
      .subscribe({
        next: (blob: Blob) => {
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `caso-${caseItem.caseNumber || caseItem.id}.pdf`;
          anchor.click();
          URL.revokeObjectURL(url);
        },
        error: (error) => {
          void this.casePdfService.handlePdfError(error);
        },
      });
  }

  deleteCase(caseItem: any): void {
    if (!caseItem.id) return;

    const participantName = this.getParticipantName(caseItem);
    const deleteMessage = `${this.translocoService.translate('cases.deleteConfirmation')} ${participantName}`;

    this.notificationService.showDeleteConfirmation(deleteMessage).then((result) => {
      if (result.isConfirmed && caseItem.id) {
        this.caseService
          .deleteCase(caseItem.id)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: () => {
              this.loadCases();
            },
            error: (error) => {},
          });
      }
    });
  }

  getStatusBadgeClass(status?: CaseStatus): string {
    switch (status) {
      case CaseStatus.OPEN:
        return 'badge bg-info text-white';
      case CaseStatus.IN_PROGRESS:
        return 'badge bg-warning text-dark';
      case CaseStatus.CLOSED:
        return 'badge bg-success text-white';
      default:
        return 'badge bg-light text-dark';
    }
  }

  getStatusLabel(status: CaseStatus | 'all'): string {
    const option = this.statusOptions.find((s) => s.value === status);
    return option?.label || 'cases.unknown';
  }

  toggleExpand(caseItem: { id: number }): void {
    this.expandedCaseId = this.expandedCaseId === caseItem.id ? null : caseItem.id;
  }

  isExpanded(caseItem: { id: number }): boolean {
    return this.expandedCaseId === caseItem.id;
  }

  isBriefConsultation(caseItem: { caseType?: CaseType }): boolean {
    return caseItem.caseType === CaseType.BRIEF_CONSULTATION;
  }

  getCaseTypeLabel(caseItem: { caseType?: CaseType }): string {
    return this.isBriefConsultation(caseItem) ? 'cases.briefConsultation' : 'cases.activeCase';
  }

  getCaseTypeBadgeClass(caseItem: { caseType?: CaseType }): string {
    return this.isBriefConsultation(caseItem)
      ? 'badge bg-warning-subtle text-warning'
      : 'badge bg-info-subtle text-info';
  }

  /** URL de la bandera del país del participante (o null si no se puede determinar). */
  getCountryFlag(caseItem: any): string | null {
    const participant = caseItem?.participant;
    if (!participant) return null;
    if (participant.country?.flagUrl) return participant.country.flagUrl;
    if (participant.countryId) {
      const config = this.countryService.getAvailableCountries().find((c) => c.id === participant.countryId);
      if (config?.flag) return config.flag;
    }
    return null;
  }

  /** Nombre del país del participante (para el tooltip de la bandera). */
  getCountryName(caseItem: any): string {
    const participant = caseItem?.participant;
    if (!participant) return '';
    if (participant.country?.name) return participant.country.name;
    if (participant.countryId) {
      const config = this.countryService.getAvailableCountries().find((c) => c.id === participant.countryId);
      if (config?.name) return config.name;
    }
    return '';
  }

  /** Cantidad de notas de progreso registradas en el caso. */
  getProgressNotesCount(caseItem: any): number {
    if (typeof caseItem?.progressNotesCount === 'number') return caseItem.progressNotesCount;
    if (Array.isArray(caseItem?.progressNotes)) return caseItem.progressNotes.length;
    return 0;
  }

  /** Días transcurridos desde la apertura del caso (null si el caso ya está cerrado). */
  getDaysOpen(caseItem: any): number | null {
    if ((caseItem?.status ?? '').toString().toLowerCase() === 'closed') return null;
    if (!caseItem?.createdAt) return null;
    const start = new Date(caseItem.createdAt).getTime();
    const end = Date.now();
    if (Number.isNaN(start) || end < start) return 0;
    return Math.floor((end - start) / (1000 * 60 * 60 * 24));
  }

  getParticipantName(caseItem: any): string {
    if (caseItem?.participant?.fullName) {
      return caseItem.participant.fullName;
    }
    return this.translocoService.translate('cases.loadingParticipant');
  }

  getLocation(caseItem: { participant?: { city?: string | null; state?: string | null } | null }): string {
    return [caseItem.participant?.city, caseItem.participant?.state]
      .filter((part) => !!part && part.trim().length > 0)
      .join(' / ');
  }

  clearSearch(): void {
    this.searchForm.patchValue({ searchTerm: '' });
    this.statusFilter = 'all';
    this.currentPage = 1;
    this.loadCases();
  }

  /**
   * Sort cases by column
   */
  sortBy(column: 'id' | 'participantName' | 'status' | 'createdAt'): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.currentPage = 1;
    this.loadCases();
  }

  /**
   * Get sort icon for column
   */
  getSortIcon(column: 'id' | 'participantName' | 'status' | 'createdAt'): string {
    if (this.sortColumn !== column) {
      return 'mdi mdi-sort';
    }
    return this.sortDirection === 'asc' ? 'mdi mdi-sort-ascending' : 'mdi mdi-sort-descending';
  }

  /**
   * Returns the appointment alert level for a case based on the latest follow-up plan date.
   * 'overdue'  → appointment date is in the past
   * 'today'    → appointment is today
   * 'soon'     → appointment is within the next 3 days
   * null       → no upcoming appointment or case is closed
   */
  getAppointmentAlert(caseItem: any): 'overdue' | 'today' | 'soon' | null {
    if (caseItem.status === CaseStatus.CLOSED) return null;

    // API returns followUpPlans (array) or followUpPlan
    const plans: any[] = caseItem.followUpPlans ?? caseItem.followUpPlan ?? [];
    if (!plans.length) return null;

    // Take the most recent plan with an appointment date
    const latestPlan = [...plans].reverse().find((p) => p.orientationAppointment && p.appointmentDate);

    if (!latestPlan?.appointmentDate) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const appointmentDate = new Date(latestPlan.appointmentDate);
    appointmentDate.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((appointmentDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return 'overdue';
    if (diffDays === 0) return 'today';
    if (diffDays <= 3) return 'soon';
    return null;
  }

  /**
   * Returns the CSS class for the appointment alert badge.
   */
  getAppointmentAlertClass(caseItem: any): string {
    const level = this.getAppointmentAlert(caseItem);
    switch (level) {
      case 'overdue':
        return 'badge bg-danger text-white ms-1';
      case 'today':
        return 'badge bg-warning text-dark ms-1';
      case 'soon':
        return 'badge bg-info text-white ms-1';
      default:
        return '';
    }
  }

  /**
   * Returns the tooltip label for the appointment alert.
   */
  getAppointmentAlertLabel(caseItem: any): string {
    const level = this.getAppointmentAlert(caseItem);
    switch (level) {
      case 'overdue':
        return this.translocoService.translate('cases.appointmentOverdue');
      case 'today':
        return this.translocoService.translate('cases.appointmentToday');
      case 'soon':
        return this.translocoService.translate('cases.appointmentSoon');
      default:
        return '';
    }
  }
}
