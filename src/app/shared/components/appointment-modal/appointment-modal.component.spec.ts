import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoTestingModule } from '@ngneat/transloco';
import { of, throwError } from 'rxjs';
import { MyWorkService } from '../../../core/services/my-work.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AppointmentModalComponent } from './appointment-modal.component';

describe('AppointmentModalComponent', () => {
  let fixture: ComponentFixture<AppointmentModalComponent>;
  let component: AppointmentModalComponent;
  let setAppointment: jasmine.Spy;
  let cases: jasmine.Spy;
  let modal: { close: jasmine.Spy; dismiss: jasmine.Spy };
  let notifications: { showSuccess: jasmine.Spy; showError: jasmine.Spy };

  const openCases = [
    { id: 7, caseNumber: 'CASE-0007', status: 'open', caseType: 'active_case', participant: { fullName: 'Ana Perez' } },
    { id: 8, caseNumber: null, status: 'in_progress', caseType: 'active_case', participant: { fullName: 'Luis Gomez' } },
    { id: 9, caseNumber: 'CASE-0009', status: 'closed', caseType: 'active_case', participant: { fullName: 'Cerrado' } },
    { id: 10, caseNumber: 'CASE-0010', status: 'open', caseType: 'brief_consultation', participant: { fullName: 'Consulta breve' } },
  ];

  const setup = (inputs: Partial<AppointmentModalComponent> = {}) => {
    setAppointment = jasmine.createSpy('setAppointment').and.returnValue(of({}));
    cases = jasmine.createSpy('cases').and.returnValue(of({ cases: openCases, total: 4, page: 1, limit: 25, totalPages: 1 }));
    modal = { close: jasmine.createSpy('close'), dismiss: jasmine.createSpy('dismiss') };
    notifications = { showSuccess: jasmine.createSpy('showSuccess'), showError: jasmine.createSpy('showError') };
    TestBed.configureTestingModule({
      imports: [
        AppointmentModalComponent,
        TranslocoTestingModule.forRoot({ langs: { es: {} }, translocoConfig: { availableLangs: ['es'], defaultLang: 'es' } }),
      ],
      providers: [
        provideRouter([]),
        { provide: NgbActiveModal, useValue: modal },
        { provide: MyWorkService, useValue: { setAppointment, cases } },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    fixture = TestBed.createComponent(AppointmentModalComponent);
    component = fixture.componentInstance;
    Object.assign(component, inputs);
    fixture.detectChanges();
  };
  const q = (id: string) => fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`);

  it('schedules the appointment of a given case', () => {
    setup({ caseId: 7, caseLabel: 'Ana Perez · CASE-0007' });
    expect(cases).not.toHaveBeenCalled();
    component.form.patchValue({ date: '2026-12-15', time: '09:30' });
    component.save();
    expect(setAppointment).toHaveBeenCalledOnceWith(7, '2026-12-15', '09:30');
    expect(modal.close).toHaveBeenCalledOnceWith(true);
    expect(notifications.showSuccess).toHaveBeenCalled();
  });

  it('requires a date and sends no time when it is left empty', () => {
    setup({ caseId: 7 });
    component.save();
    expect(setAppointment).not.toHaveBeenCalled();
    component.form.patchValue({ date: '2026-12-15' });
    component.save();
    expect(setAppointment).toHaveBeenCalledOnceWith(7, '2026-12-15', null);
  });

  it('lets the user pick one of their open cases, never closed cases or brief consultations', () => {
    setup();
    expect(cases).toHaveBeenCalledWith(jasmine.objectContaining({ search: '' }));
    const options = q('appointment-option');
    expect(options.length).toBe(2);
    expect(component.options.map((o) => o.id)).toEqual([7, 8]);
    expect(options[1].textContent).toContain('Luis Gomez · #8');

    component.form.patchValue({ date: '2026-12-15' });
    component.save();
    expect(setAppointment).not.toHaveBeenCalled(); // falta elegir el caso

    options[0].click();
    fixture.detectChanges();
    expect(q('appointment-open-case').length).toBe(1);
    component.save();
    expect(setAppointment).toHaveBeenCalledOnceWith(7, '2026-12-15', null);
  });

  it('searches the cases on the server while typing', fakeAsync(() => {
    setup();
    cases.calls.reset();
    component.form.get('search')!.setValue('ana');
    tick(300);
    expect(cases).toHaveBeenCalledOnceWith(jasmine.objectContaining({ search: 'ana' }));
  }));

  it('prefills an existing appointment and can remove it', () => {
    setup({ caseId: 7, date: '2026-12-15', time: '09:30' });
    expect(component.form.getRawValue()).toEqual(jasmine.objectContaining({ date: '2026-12-15', time: '09:30' }));
    expect(q('appointment-remove').length).toBe(1);
    component.remove();
    expect(setAppointment).toHaveBeenCalledOnceWith(7, null, null);
    expect(modal.close).toHaveBeenCalledOnceWith(true);
  });

  it('does not offer to remove an appointment that does not exist', () => {
    setup({ caseId: 7 });
    expect(q('appointment-remove').length).toBe(0);
  });

  it('keeps the window open and shows the server message when saving fails', () => {
    setup({ caseId: 7 });
    setAppointment.and.returnValue(throwError(() => ({ error: { message: 'Una consulta breve no tiene plan de seguimiento ni citas' } })));
    component.form.patchValue({ date: '2026-12-15' });
    component.save();
    expect(modal.close).not.toHaveBeenCalled();
    expect(component.saving).toBeFalse();
    expect(notifications.showError).toHaveBeenCalledWith('Una consulta breve no tiene plan de seguimiento ni citas');
  });
});
