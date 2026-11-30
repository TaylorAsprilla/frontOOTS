import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of, throwError } from 'rxjs';
import { MyWorkService } from '../../../core/services/my-work.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ApproachTypeService } from '../../../pages/configuration/approach-types/approach-type.service';
import { ProcessTypeService } from '../../../pages/configuration/process-types/process-type.service';
import { QuickNoteModalComponent } from './quick-note-modal.component';

describe('QuickNoteModalComponent', () => {
  let fixture: ComponentFixture<QuickNoteModalComponent>;
  let component: QuickNoteModalComponent;
  let addProgressNote: jasmine.Spy;
  let modal: { close: jasmine.Spy; dismiss: jasmine.Spy };
  let notifications: { showSuccess: jasmine.Spy; showError: jasmine.Spy };

  beforeEach(async () => {
    addProgressNote = jasmine.createSpy('addProgressNote').and.returnValue(of({ id: 1 }));
    modal = { close: jasmine.createSpy('close'), dismiss: jasmine.createSpy('dismiss') };
    notifications = { showSuccess: jasmine.createSpy('showSuccess'), showError: jasmine.createSpy('showError') };
    await TestBed.configureTestingModule({
      imports: [
        QuickNoteModalComponent,
        TranslocoTestingModule.forRoot({ langs: { es: {} }, translocoConfig: { availableLangs: ['es'], defaultLang: 'es' } }),
      ],
      providers: [
        { provide: NgbActiveModal, useValue: modal },
        { provide: MyWorkService, useValue: { addProgressNote } },
        { provide: NotificationService, useValue: notifications },
        { provide: ApproachTypeService, useValue: { getActive: () => of([{ id: 1, name: 'Individual' }]) } },
        { provide: ProcessTypeService, useValue: { getActive: () => of([{ id: 2, name: 'Seguimiento' }]) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(QuickNoteModalComponent);
    component = fixture.componentInstance;
    component.caseId = 7;
    fixture.detectChanges();
  });

  it('starts with today and requires the session summary', () => {
    expect(component.form.get('startDate')?.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    component.save();
    expect(addProgressNote).not.toHaveBeenCalled();
    expect(component.invalid('summary')).toBeTrue();
  });

  it('saves a single note for the case and closes reporting success', () => {
    component.form.patchValue({ summary: '  Sesión de seguimiento  ', approachTypeId: 1, processTypeId: 2, observations: '' });
    component.save();
    expect(addProgressNote).toHaveBeenCalledOnceWith(
      7,
      jasmine.objectContaining({ attended: true, summary: 'Sesión de seguimiento', approachTypeId: 1, processTypeId: 2, observations: undefined }),
    );
    expect(modal.close).toHaveBeenCalledOnceWith(true);
    expect(notifications.showSuccess).toHaveBeenCalled();
  });

  it('asks only for the reason when the participant did not attend', () => {
    component.form.patchValue({ attended: false });
    fixture.detectChanges();
    component.save();
    expect(addProgressNote).not.toHaveBeenCalled();
    expect(component.invalid('absenceReason')).toBeTrue();

    component.form.patchValue({ absenceReason: 'Enfermedad' });
    component.save();
    const dto = addProgressNote.calls.mostRecent().args[1];
    expect(dto).toEqual(jasmine.objectContaining({ attended: false, absenceReason: 'Enfermedad' }));
    expect(dto.summary).toBeUndefined();
  });

  it('keeps the modal open and lets the user retry when saving fails', () => {
    addProgressNote.and.returnValue(throwError(() => ({ error: { message: 'Solo el profesional responsable del caso puede editarlo' } })));
    component.form.patchValue({ summary: 'x' });
    component.save();
    expect(modal.close).not.toHaveBeenCalled();
    expect(component.saving).toBeFalse();
    expect(notifications.showError).toHaveBeenCalledWith('Solo el profesional responsable del caso puede editarlo');
  });

  it('does not send the note twice while saving', () => {
    component.form.patchValue({ summary: 'x' });
    component.saving = true;
    component.save();
    expect(addProgressNote).not.toHaveBeenCalled();
  });
});
