import { Component, OnInit, inject, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { NgbPaginationModule, NgbDropdownModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { downloadCsv, toCsv } from '../../../core/utils/csv-export';
import { Subject, takeUntil, debounceTime, distinctUntilChanged, map } from 'rxjs';

import { ParticipantService } from '../../../core/services/participant.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthenticationService } from '../../../core/services/auth.service';
import { PageTitleComponent } from '../../../shared/page-title/page-title.component';
import { BreadcrumbItem } from '../../../shared/page-title/page-title.model';
import { Participant, ParticipantStatus } from '../../../core/interfaces/participant.interface';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { RoleService } from '../../../core/services/role.service';
import {
  participantFullName, assignedUserFullName, participantLocation, messagingPhone, participantEmailLink,
} from '../../../shared/participant-table-helpers';

@Component({
  selector: 'app-participant-list',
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
  templateUrl: './participant-list.component.html',
  styleUrls: ['./participant-list.component.scss'],
})
export class ParticipantListComponent implements OnInit, OnDestroy {
  getParticipantFullName = participantFullName;
  getAssignedUserFullName = assignedUserFullName;
  getLocation = participantLocation;
  getEmailLink = participantEmailLink;

  getMessagingPhone(participant: Participant): string | null {
    return messagingPhone({
      phoneNumber: participant.phoneNumber,
      country: typeof participant.country === 'object' ? participant.country : null,
    });
  }
  private readonly roleService = inject(RoleService);
  canCreateParticipant(): boolean {
    // ADMIN, COORDINADOR y TRABAJO_SOCIAL pueden crear
    return this.roleService.hasAnyRole('ADMIN', 'COORDINADOR', 'TRABAJO_SOCIAL');
  }

  canCreateCase(): boolean {
    return this.roleService.hasAnyRole('ADMIN', 'COORDINADOR', 'TRABAJO_SOCIAL');
  }

  canEditParticipant(): boolean {
    return this.roleService.hasAnyRole('ADMIN', 'ADMIN_COUNTRY', 'TRABAJO_SOCIAL');
  }

  private readonly participantService = inject(ParticipantService);
  private readonly notificationService = inject(NotificationService);
  private readonly authService = inject(AuthenticationService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly translocoService = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  // Data and state
  participants: Participant[] = [];
  filteredParticipants: Participant[] = [];
  /** Todos los que cumplen la búsqueda y el estado (no solo la página visible) */
  private filteredAll: Participant[] = [];
  isLoading = false;

  // Pagination
  currentPage = 1;
  pageSize = 10;
  totalItems = 0;

  // Filters
  searchForm!: FormGroup;
  statusFilter: ParticipantStatus | 'all' = 'all';

  // Breadcrumb
  breadcrumbItems: BreadcrumbItem[] = [{ label: 'participants.title', active: true }];

  // Status options
  statusOptions: Array<{ value: ParticipantStatus | 'all'; label: string }> = [
    { value: 'all', label: 'participants.allStatuses' },
    { value: ParticipantStatus.ACTIVE, label: 'participants.active' },
    { value: ParticipantStatus.INACTIVE, label: 'participants.inactive' },
    { value: ParticipantStatus.DISCHARGED, label: 'participants.discharged' },
    { value: ParticipantStatus.TRANSFERRED, label: 'participants.transferred' },
  ];

  // Math utility for templates
  Math = Math;

  ngOnInit(): void {
    this.initializeSearchForm();
    this.setupSearchSubscription();
    this.loadParticipants();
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
        this.loadParticipants();
      });
  }

  /** Exporta a CSV (Excel) todos los participantes que cumplen los filtros actuales */
  exportCsv(): void {
    const t = (key: string) => this.translocoService.translate(key);
    const country = (p: Participant) => (typeof p.country === 'string' ? p.country : ((p.country as { name?: string; iso?: string | null } | null)?.name ?? (p.country as { iso?: string | null } | null)?.iso ?? ''));
    const csv = toCsv(this.filteredAll, [
      { header: t('participants.export.name'), value: (p) => this.getParticipantFullName(p) },
      { header: t('participants.export.document'), value: (p) => p.documentNumber },
      { header: t('participants.export.phone'), value: (p) => p.phoneNumber },
      { header: t('participants.export.email'), value: (p) => p.email },
      { header: t('participants.export.city'), value: (p) => [p.city, p.state].filter(Boolean).join(' / ') },
      { header: t('participants.export.country'), value: (p) => country(p) },
      { header: t('participants.export.cases'), value: (p) => p.casesCount ?? 0 },
      { header: t('participants.export.createdAt'), value: (p) => (p.createdAt ? String(p.createdAt).slice(0, 10) : '') },
    ]);
    downloadCsv(`participantes-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  loadParticipants(): void {
    this.isLoading = true;
    this.searchForm.get('searchTerm')?.disable({ emitEvent: false });

    // Obtener el usuario actual
    const currentUser = this.authService.currentUser();

    if (!currentUser || !currentUser.id) {
      this.notificationService.showError(this.translocoService.translate('usersUi.userInfoError'));
      this.isLoading = false;
      this.searchForm.get('searchTerm')?.enable({ emitEvent: false });
      return;
    }

    const participantsRequest = this.roleService.isAdminCountry()
      ? currentUser.country?.id
        ? this.participantService
            .getParticipantsByCountry(currentUser.country.id)
            .pipe(map((response) => response.data.participants))
        : null
      : this.participantService
          .getParticipantsByUser(currentUser.id)
          .pipe(map((response) => response.data.participants));

    if (!participantsRequest) {
      this.notificationService.showError(this.translocoService.translate('usersUi.userCountryError'));
      this.isLoading = false;
      this.searchForm.get('searchTerm')?.enable({ emitEvent: false });
      return;
    }

    participantsRequest.pipe(takeUntil(this.destroy$)).subscribe({
      next: (allParticipants) => {
        // Aplicar filtros localmente
        let filteredData = [...allParticipants];

        // Filtrar por búsqueda local
        const searchTerm = this.searchForm.get('searchTerm')?.value?.toLowerCase() || '';
        if (searchTerm) {
          filteredData = filteredData.filter(
            (participant) =>
              this.getParticipantFullName(participant).toLowerCase().includes(searchTerm) ||
              this.getAssignedUserFullName(participant).toLowerCase().includes(searchTerm) ||
              participant.registeredBy?.email?.toLowerCase().includes(searchTerm) ||
              participant.email?.toLowerCase().includes(searchTerm) ||
              participant.documentNumber?.includes(searchTerm),
          );
        }

        // Filtrar por estado local
        if (this.statusFilter !== 'all') {
          filteredData = filteredData.filter((participant) => participant.status === this.statusFilter);
        }

        // Calcular total después de filtros
        this.totalItems = filteredData.length;
        this.filteredAll = filteredData;

        // Aplicar paginación local
        const startIndex = (this.currentPage - 1) * this.pageSize;
        const endIndex = startIndex + this.pageSize;

        this.participants = allParticipants; // Guardar todos los participantes
        this.filteredParticipants = filteredData.slice(startIndex, endIndex); // Mostrar solo la página actual
        this.isLoading = false;
        this.searchForm.get('searchTerm')?.enable({ emitEvent: false });
      },
      error: (error) => {
        this.participants = [];
        this.filteredParticipants = [];
        this.filteredAll = [];
        this.totalItems = 0;
        this.isLoading = false;
        this.searchForm.get('searchTerm')?.enable({ emitEvent: false });
      },
    });
  }

  onStatusFilterChange(status: ParticipantStatus | 'all'): void {
    this.statusFilter = status;
    this.currentPage = 1;
    this.loadParticipants();
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.loadParticipants();
  }

  deleteParticipant(participant: Participant): void {
    if (!participant.id) return;

    const participantName = `${participant.firstName} ${participant.firstLastName}`;

    this.notificationService.showDeleteConfirmation(participantName).then((result) => {
      if (result.isConfirmed && participant.id) {
        this.participantService
          .deleteParticipant(participant.id)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: () => {
              this.loadParticipants();
            },
            error: (error) => {},
          });
      }
    });
  }

  getStatusBadgeClass(status?: ParticipantStatus): string {
    switch (status) {
      case ParticipantStatus.ACTIVE:
        return 'badge bg-success text-white';
      case ParticipantStatus.INACTIVE:
        return 'badge bg-secondary';
      case ParticipantStatus.DISCHARGED:
        return 'badge bg-info';
      case ParticipantStatus.TRANSFERRED:
        return 'badge bg-warning';
      default:
        return 'badge bg-secondary';
    }
  }

  getStatusLabel(status: ParticipantStatus | 'all'): string {
    const option = this.statusOptions.find((s) => s.value === status);
    return option?.label || 'participants.unknown';
  }

  clearSearch(): void {
    this.searchForm.patchValue({ searchTerm: '' });
    this.statusFilter = 'all';
    this.currentPage = 1;
    this.loadParticipants();
  }

  viewParticipant(participant: Participant): void {
    if (participant.id) {
      this.router.navigate(['/participants/detail', participant.id]);
    }
  }
}
