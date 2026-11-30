import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { Subject, takeUntil } from 'rxjs';

import { ProgressNoteDto } from '../../../core/interfaces/case.interface';
import { MyWorkService, localDay } from '../../../core/services/my-work.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ApproachTypeService } from '../../../pages/configuration/approach-types/approach-type.service';
import { ProcessTypeService } from '../../../pages/configuration/process-types/process-type.service';

/**
 * Registro rápido de una nota de progreso, sin abrir el formulario completo
 * del caso. Agrega una sola nota; las anteriores no se tocan.
 *
 * Uso: `const ref = modal.open(QuickNoteModalComponent); ref.componentInstance.caseId = id;`
 * Se cierra con `true` cuando la nota se guardó.
 */
@Component({
  selector: 'app-quick-note-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslocoModule],
  template: `
    <div class="modal-header">
      <h5 class="modal-title">
        <i class="mdi mdi-note-plus-outline me-1"></i>{{ 'quickNote.title' | transloco }}
        @if (caseLabel) {
          <small class="text-muted ms-2">{{ caseLabel }}</small>
        }
      </h5>
      <button type="button" class="btn-close" [attr.aria-label]="'quickNote.cancel' | transloco" (click)="modal.dismiss()"></button>
    </div>

    <form [formGroup]="form" (ngSubmit)="save()">
      <div class="modal-body">
        <div class="row g-2">
          <div class="col-6 col-md-4">
            <label class="form-label" for="qn-date">{{ 'quickNote.date' | transloco }} *</label>
            <input id="qn-date" type="date" class="form-control" formControlName="startDate" [class.is-invalid]="invalid('startDate')" />
          </div>
          <div class="col-6 col-md-4">
            <label class="form-label" for="qn-start">{{ 'quickNote.startTime' | transloco }}</label>
            <input id="qn-start" type="time" class="form-control" formControlName="startTime" />
          </div>
          <div class="col-6 col-md-4">
            <label class="form-label" for="qn-end">{{ 'quickNote.endTime' | transloco }}</label>
            <input id="qn-end" type="time" class="form-control" formControlName="endTime" />
          </div>

          <div class="col-12">
            <div class="form-check form-switch mt-1">
              <input id="qn-attended" type="checkbox" class="form-check-input" formControlName="attended" />
              <label class="form-check-label" for="qn-attended">{{ 'quickNote.attended' | transloco }}</label>
            </div>
          </div>

          @if (form.get('attended')?.value) {
            <div class="col-12 col-md-6">
              <label class="form-label" for="qn-approach">{{ 'quickNote.approachType' | transloco }}</label>
              <select id="qn-approach" class="form-select" formControlName="approachTypeId">
                <option [ngValue]="null">—</option>
                @for (item of approachTypes; track item.id) {
                  <option [ngValue]="item.id">{{ item.name }}</option>
                }
              </select>
            </div>
            <div class="col-12 col-md-6">
              <label class="form-label" for="qn-process">{{ 'quickNote.processType' | transloco }}</label>
              <select id="qn-process" class="form-select" formControlName="processTypeId">
                <option [ngValue]="null">—</option>
                @for (item of processTypes; track item.id) {
                  <option [ngValue]="item.id">{{ item.name }}</option>
                }
              </select>
            </div>
            <div class="col-12">
              <label class="form-label" for="qn-summary">{{ 'quickNote.summary' | transloco }} *</label>
              <textarea id="qn-summary" rows="4" class="form-control" formControlName="summary" [class.is-invalid]="invalid('summary')"></textarea>
            </div>
            <div class="col-12 col-md-6">
              <label class="form-label" for="qn-observations">{{ 'quickNote.observations' | transloco }}</label>
              <textarea id="qn-observations" rows="2" class="form-control" formControlName="observations"></textarea>
            </div>
            <div class="col-12 col-md-6">
              <label class="form-label" for="qn-agreements">{{ 'quickNote.agreements' | transloco }}</label>
              <textarea id="qn-agreements" rows="2" class="form-control" formControlName="agreements"></textarea>
            </div>
          } @else {
            <div class="col-12">
              <label class="form-label" for="qn-absence">{{ 'quickNote.absenceReason' | transloco }} *</label>
              <textarea id="qn-absence" rows="3" class="form-control" formControlName="absenceReason" [class.is-invalid]="invalid('absenceReason')"></textarea>
            </div>
          }
        </div>
        <p class="text-muted small mt-2 mb-0">{{ 'quickNote.locked' | transloco }}</p>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-light" (click)="modal.dismiss()" [disabled]="saving">{{ 'quickNote.cancel' | transloco }}</button>
        <button type="submit" class="btn btn-primary" [disabled]="saving" data-testid="quick-note-save">
          @if (saving) {
            <span class="spinner-border spinner-border-sm me-1"></span>
          }
          {{ 'quickNote.save' | transloco }}
        </button>
      </div>
    </form>
  `,
})
export class QuickNoteModalComponent implements OnInit, OnDestroy {
  @Input() caseId!: number;
  @Input() caseLabel = '';

  readonly modal = inject(NgbActiveModal);
  private readonly fb = inject(FormBuilder);
  private readonly myWork = inject(MyWorkService);
  private readonly notifications = inject(NotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly approachTypeService = inject(ApproachTypeService);
  private readonly processTypeService = inject(ProcessTypeService);
  private readonly destroy$ = new Subject<void>();

  form!: FormGroup;
  approachTypes: { id: number; name: string }[] = [];
  processTypes: { id: number; name: string }[] = [];
  saving = false;
  submitted = false;

  ngOnInit(): void {
    const now = new Date();
    const hhmm = (d: Date) => d.toTimeString().slice(0, 5);
    this.form = this.fb.group({
      startDate: [localDay(now), Validators.required],
      startTime: [hhmm(now)],
      endTime: [hhmm(new Date(now.getTime() + 60 * 60 * 1000))],
      attended: [true],
      absenceReason: [''],
      approachTypeId: [null],
      processTypeId: [null],
      summary: ['', Validators.required],
      observations: [''],
      agreements: [''],
    });

    // Si no asistió solo se exige el motivo; si asistió, el resumen
    this.form
      .get('attended')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((attended: boolean) => {
        this.form.get('summary')?.setValidators(attended ? [Validators.required] : []);
        this.form.get('absenceReason')?.setValidators(attended ? [] : [Validators.required]);
        this.form.get('summary')?.updateValueAndValidity();
        this.form.get('absenceReason')?.updateValueAndValidity();
      });

    this.approachTypeService
      .getActive()
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (list) => (this.approachTypes = list ?? []), error: () => undefined });
    this.processTypeService
      .getActive()
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: (list) => (this.processTypes = list ?? []), error: () => undefined });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  invalid(name: string): boolean {
    const control = this.form.get(name);
    return !!control && control.invalid && (control.touched || this.submitted);
  }

  toDto(): ProgressNoteDto {
    const v = this.form.getRawValue();
    const text = (value: string) => value?.trim() || undefined;
    if (!v.attended) {
      return { startDate: v.startDate, startTime: v.startTime || undefined, attended: false, absenceReason: text(v.absenceReason) };
    }
    return {
      startDate: v.startDate,
      endDate: v.startDate,
      startTime: v.startTime || undefined,
      endTime: v.endTime || undefined,
      attended: true,
      approachTypeId: v.approachTypeId ?? undefined,
      processTypeId: v.processTypeId ?? undefined,
      summary: text(v.summary),
      observations: text(v.observations),
      agreements: text(v.agreements),
    };
  }

  save(): void {
    this.submitted = true;
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    this.myWork
      .addProgressNote(this.caseId, this.toDto())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.notifications.showSuccess(this.transloco.translate('quickNote.saved'));
          this.modal.close(true);
        },
        error: (error) => {
          this.saving = false;
          this.notifications.showError(error?.error?.message || this.transloco.translate('quickNote.error'));
        },
      });
  }
}
