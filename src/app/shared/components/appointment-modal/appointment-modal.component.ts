import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap, takeUntil } from 'rxjs';

import { MyWorkService } from '../../../core/services/my-work.service';
import { NotificationService } from '../../../core/services/notification.service';

interface CaseOption {
  id: number;
  label: string;
}

/**
 * Agenda, cambia o quita la próxima cita de seguimiento de un caso sin abrir
 * el formulario completo. Es lo que alimenta la agenda y "Mi día".
 *
 * Con `caseId` trabaja sobre ese caso; sin él, deja buscar uno de los casos
 * abiertos del usuario. Se cierra con `true` cuando hubo cambios.
 */
@Component({
  selector: 'app-appointment-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, TranslocoModule],
  template: `
    <div class="modal-header">
      <h5 class="modal-title">
        <i class="mdi mdi-calendar-plus me-1"></i>{{ (hadAppointment ? 'appointment.titleEdit' : 'appointment.title') | transloco }}
      </h5>
      <button type="button" class="btn-close" [attr.aria-label]="'appointment.cancel' | transloco" (click)="modal.dismiss()"></button>
    </div>

    <form [formGroup]="form" (ngSubmit)="save()">
      <div class="modal-body">
        @if (caseId) {
          <p class="mb-3">
            <strong>{{ caseLabel }}</strong>
            <a [routerLink]="['/cases/detail', caseId]" class="ms-2 small" (click)="modal.dismiss()" data-testid="appointment-open-case">
              {{ 'appointment.openCase' | transloco }}
            </a>
          </p>
        } @else {
          <label class="form-label" for="ap-search">{{ 'appointment.case' | transloco }} *</label>
          <input
            id="ap-search"
            type="search"
            class="form-control"
            formControlName="search"
            autocomplete="off"
            [placeholder]="'appointment.searchPlaceholder' | transloco"
          />
          <div class="list-group mb-3 mt-1" data-testid="appointment-options">
            @if (searching) {
              <div class="list-group-item text-muted small"><span class="spinner-border spinner-border-sm me-1"></span>{{ 'appointment.searching' | transloco }}</div>
            } @else if (options.length === 0) {
              <div class="list-group-item text-muted small">{{ 'appointment.noCases' | transloco }}</div>
            } @else {
              @for (option of options; track option.id) {
                <button type="button" class="list-group-item list-group-item-action" (click)="pick(option)" data-testid="appointment-option">
                  {{ option.label }}
                </button>
              }
            }
          </div>
          @if (submitted) {
            <div class="text-danger small mb-2">{{ 'appointment.pickCase' | transloco }}</div>
          }
        }

        <div class="row g-2">
          <div class="col-7">
            <label class="form-label" for="ap-date">{{ 'appointment.date' | transloco }} *</label>
            <input id="ap-date" type="date" class="form-control" formControlName="date" [class.is-invalid]="submitted && form.get('date')?.invalid" />
          </div>
          <div class="col-5">
            <label class="form-label" for="ap-time">{{ 'appointment.time' | transloco }}</label>
            <input id="ap-time" type="time" class="form-control" formControlName="time" />
          </div>
        </div>
        <p class="text-muted small mt-2 mb-0">{{ 'appointment.hint' | transloco }}</p>
      </div>

      <div class="modal-footer">
        @if (caseId && hadAppointment) {
          <button type="button" class="btn btn-outline-secondary me-auto" (click)="remove()" [disabled]="saving" data-testid="appointment-remove">
            {{ 'appointment.remove' | transloco }}
          </button>
        }
        <button type="button" class="btn btn-light" (click)="modal.dismiss()" [disabled]="saving">{{ 'appointment.cancel' | transloco }}</button>
        <button type="submit" class="btn btn-primary" [disabled]="saving" data-testid="appointment-save">
          @if (saving) {
            <span class="spinner-border spinner-border-sm me-1"></span>
          }
          {{ 'appointment.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class AppointmentModalComponent implements OnInit, OnDestroy {
  /** Caso sobre el que se agenda; si falta, se elige en el buscador */
  @Input() caseId: number | null = null;
  @Input() caseLabel = '';
  /** Cita actual del caso (YYYY-MM-DD y HH:mm), si la tiene */
  @Input() date: string | null = null;
  @Input() time: string | null = null;

  readonly modal = inject(NgbActiveModal);
  private readonly fb = inject(FormBuilder);
  private readonly myWork = inject(MyWorkService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  form!: FormGroup;
  options: CaseOption[] = [];
  searching = false;
  saving = false;
  submitted = false;
  hadAppointment = false;

  ngOnInit(): void {
    this.hadAppointment = !!this.date;
    this.form = this.fb.group({
      search: [''],
      date: [this.date ?? '', Validators.required],
      time: [this.time ?? ''],
    });

    if (!this.caseId) {
      this.searching = true;
      this.form
        .get('search')!
        .valueChanges.pipe(
          debounceTime(300),
          distinctUntilChanged(),
          switchMap((term: string) => this.search(term)),
          takeUntil(this.destroy$),
        )
        .subscribe((options) => this.setOptions(options));
      this.search('')
        .pipe(takeUntil(this.destroy$))
        .subscribe((options) => this.setOptions(options));
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Casos abiertos del alcance del usuario en los que se puede agendar (no consultas breves) */
  private search(term: string) {
    this.searching = true;
    return this.myWork.cases({ search: (term ?? '').trim(), limit: 25 }).pipe(
      catchError(() => of({ cases: [] as any[] })),
      switchMap((page) =>
        of(
          page.cases
            .filter((c) => c.status !== 'closed' && c.caseType !== 'brief_consultation')
            .slice(0, 8)
            .map((c) => ({ id: c.id, label: `${c.participant?.fullName ?? ''} · ${c.caseNumber || '#' + c.id}` })),
        ),
      ),
    );
  }

  private setOptions(options: CaseOption[]): void {
    this.options = options;
    this.searching = false;
  }

  pick(option: CaseOption): void {
    this.caseId = option.id;
    this.caseLabel = option.label;
  }

  save(): void {
    this.submitted = true;
    if (!this.caseId || this.form.invalid || this.saving) return;
    const { date, time } = this.form.getRawValue();
    this.send(date, time || null, 'appointment.saved');
  }

  remove(): void {
    if (!this.caseId || this.saving) return;
    this.send(null, null, 'appointment.removed');
  }

  private send(date: string | null, time: string | null, messageKey: string): void {
    this.saving = true;
    this.myWork
      .setAppointment(this.caseId!, date, time)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.notifications.showSuccess(this.transloco.translate(messageKey));
          this.modal.close(true);
        },
        error: (error) => {
          this.saving = false;
          this.notifications.showError(error?.error?.message || this.transloco.translate('appointment.error'));
        },
      });
  }
}
