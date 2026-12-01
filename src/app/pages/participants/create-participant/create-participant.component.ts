import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
  ReactiveFormsModule,
  ValidatorFn,
  AbstractControl,
  ValidationErrors,
} from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { NgbNavModule, NgbProgressbarModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { Subject, debounceTime, takeUntil } from 'rxjs';
import { NgxIntlTelInputModule, SearchCountryField, CountryISO, PhoneNumberFormat } from 'ngx-intl-tel-input';
import { ParticipantService } from '../../../core/services/participant.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PageTitleComponent } from '../../../shared/page-title/page-title.component';
import { BreadcrumbItem } from '../../../shared/page-title/page-title.model';
import { ValidationMessages } from '../../../core/interfaces/participant.interface';
import { CreateParticipantDto } from '../../../core/interfaces/participant-create.interface';
import { CaseService } from '../../../core/services/case.service';
import { TokenStorageService } from '../../../core/services/token-storage.service';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { FormDraftService } from '../../../core/services/form-draft.service';
import { DocumentType } from '../../configuration/document-types/document-type.interface';
import { Gender } from '../../configuration/genders/gender.interface';
import { MaritalStatus } from '../../configuration/marital-status/marital-status.interface';
import { HealthInsurance } from '../../configuration/health-insurance/health-insurance.interface';
import { FamilyRelationship } from '../../configuration/family-relationship/family-relationship.interface';
import { IncomeSource } from '../../configuration/income-source/income-source.interface';
import { IncomeLevel } from '../../configuration/income-level/income-level.interface';
import { HousingType } from '../../configuration/housing-type/housing-type.interface';
import { AcademicLevel } from '../../../core/interfaces/academic-level.interface';
import { CountryService, CountryConfig } from '../../../core/services/country.service';
import { environment } from '../../../../environments/environment';
import { AuthenticatedUser } from '../../../core/interfaces/auth.interface';
import { Participant } from 'src/app/core/interfaces/participant-create.interface';

@Component({
  selector: 'app-create-participant',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    NgbNavModule,
    NgbProgressbarModule,
    TranslocoModule,
    PageTitleComponent,
    NgxIntlTelInputModule,
    LocalizedDatePipe,
  ],
  templateUrl: './create-participant.component.html',
  styleUrls: ['./create-participant.component.scss'],
})
export class CreateParticipantComponent implements OnInit, OnDestroy {
  private readonly caseService = inject(CaseService);
  private readonly tokenStorageService = inject(TokenStorageService);
  private readonly formDrafts = inject(FormDraftService);
  private static readonly DRAFT_KEY = 'create-participant';
  /** Fecha del borrador recuperado (null si no se recuperó ninguno) */
  draftRestoredAt: string | null = null;
  private readonly route = inject(ActivatedRoute);
  private readonly countryService = inject(CountryService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly participantService = inject(ParticipantService);
  private readonly notificationService = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly translocoService = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  participantId: number | null = null;
  // Form and wizard state
  participantForm!: FormGroup;
  activeWizardStep: number = 1;
  isLoading = false;
  isSubmitting = false;
  isLookingUpMita = false;
  isLookingUpDocument = false;

  // Document Types from resolver
  documentTypes: DocumentType[] = [];

  // Genders from resolver
  genders: Gender[] = [];

  // Marital Statuses from resolver
  maritalStatuses: MaritalStatus[] = [];

  // Health Insurances from resolver
  healthInsurances: HealthInsurance[] = [];
  readonly OTHER_HEALTH_INSURANCE_ID = 10;

  // Family Relationships from resolver
  familyRelationships: FamilyRelationship[] = [];

  // Income Sources from resolver
  incomeSources: IncomeSource[] = [];

  // Income Levels from resolver
  incomeLevels: IncomeLevel[] = [];

  // Housing Types from resolver
  housingTypes: HousingType[] = [];

  // Academic Levels from resolver
  academicLevels: AcademicLevel[] = [];

  // Countries from CountryService
  countries: CountryConfig[] = [];
  defaultCountryId: number | null = null;

  // Expose enums for template
  SearchCountryField = SearchCountryField;
  CountryISO = CountryISO;
  PhoneNumberFormat = PhoneNumberFormat;

  // Preferred countries from environment
  preferredCountries: CountryISO[] = [];

  // Selected country ISO for phone input default
  selectedCountryISO: CountryISO = CountryISO.Colombia;

  // Breadcrumb configuration
  breadcrumbItems: BreadcrumbItem[] = [
    { label: 'participants.title', active: false },
    { label: 'participants.create', active: true },
  ];

  // Validation messages
  validationMessages: ValidationMessages = {
    personalData: {
      firstName: 'participants.validation.firstNameRequired',
      firstLastName: 'participants.validation.firstLastNameRequired',
      email: 'participants.validation.emailRequired',
      phoneNumber: 'participants.validation.phoneRequired',
      documentNumber: 'participants.validation.documentRequired',
      birthDate: 'participants.validation.birthDateRequired',
      emergencyContactName: 'participants.validation.emergencyContactNameRequired',
      emergencyContactPhone: 'participants.validation.emergencyContactPhoneRequired',
      emergencyContactEmail: 'participants.validation.emergencyContactEmailRequired',
      emergencyContactAddress: 'participants.validation.emergencyContactAddressRequired',
      city: 'participants.validation.cityRequired',
      state: 'participants.validation.stateRequired',
      emergencyContactCity: 'participants.validation.emergencyContactCityRequired',
      emergencyContactRelationship: 'participants.validation.emergencyContactRelationshipRequired',
      goal: 'participants.validation.goalRequired',
      objectives: 'participants.validation.objectivesRequired',
      activities: 'participants.validation.activitiesRequired',
      timeframe: 'participants.validation.timeframeRequired',
      responsiblePerson: 'participants.validation.responsiblePersonRequired',
      evaluationCriteria: 'participants.validation.evaluationCriteriaRequired',
    },
  };

  ngOnInit(): void {
    this.loadDocumentTypesFromResolver();
    this.loadGendersFromResolver();
    this.loadMaritalStatusesFromResolver();
    this.loadHealthInsurancesFromResolver();
    this.loadFamilyRelationshipsFromResolver();
    this.loadIncomeSourcesFromResolver();
    this.loadIncomeLevelsFromResolver();
    this.loadHousingTypesFromResolver();
    this.loadAcademicLevelsFromResolver();
    this.initializePreferredCountries();
    this.initializeForm();
    this.setupFormSubscriptions();
    this.subscribeToCountryChanges();

    // Check if in edit mode
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.participantId = parseInt(id, 10);
      this.breadcrumbItems = [
        { label: 'participants.title', active: false },
        { label: 'participants.edit', active: true },
      ];
      this.loadParticipantData(this.participantId);
    } else {
      this.isLoading = false;
      this.restoreDraft();
      this.setupDraftAutosave();
    }
  }

  /** Recupera lo que se había escrito si el registro quedó a medias (solo al crear) */
  private restoreDraft(): void {
    const draft = this.formDrafts.load<Record<string, unknown>>(CreateParticipantComponent.DRAFT_KEY);
    if (!draft) return;
    this.participantForm.get('personalData')?.patchValue(draft.value, { emitEvent: false });
    this.participantForm.markAsDirty();
    this.draftRestoredAt = draft.savedAt;
  }

  /** Guarda el borrador mientras se escribe; nunca al editar un participante existente */
  private setupDraftAutosave(): void {
    this.participantForm.valueChanges.pipe(debounceTime(800), takeUntil(this.destroy$)).subscribe(() => {
      if (this.participantId || !this.participantForm.dirty) return;
      const data = { ...(this.participantForm.getRawValue().personalData ?? {}) };
      // El control de teléfono entrega un objeto: se guarda solo el número
      data.phoneNumber = this.normalizePhoneValue(data.phoneNumber);
      data.emergencyContactPhone = this.normalizePhoneValue(data.emergencyContactPhone);
      this.formDrafts.save(CreateParticipantComponent.DRAFT_KEY, data);
    });
  }

  /** Descarta el borrador y deja el formulario vacío */
  discardDraft(): void {
    this.formDrafts.clear(CreateParticipantComponent.DRAFT_KEY);
    this.draftRestoredAt = null;
    this.participantForm.reset();
    this.participantForm.get('personalData.countryId')?.setValue(this.defaultCountryId || '');
  }

  /**
   * Initialize preferred countries from localStorage
   */
  private initializePreferredCountries(): void {
    // Get current country from localStorage via CountryService
    const currentCountry = this.countryService.getCurrentCountry();
    this.updatePhoneCountry(currentCountry || 'CO');

    // Load available countries for the select
    this.countries = this.countryService.getAvailableCountries();

    // Set default countryId from the logged-in user's country
    const user = this.tokenStorageService.getUser() as AuthenticatedUser;
    this.defaultCountryId = user?.country?.id ?? null;
  }

  /**
   * Load document types from route resolver
   */
  private loadDocumentTypesFromResolver(): void {
    const resolvedData = this.route.snapshot.data['documentTypes'];
    if (resolvedData && resolvedData.statusCode === 200) {
      this.documentTypes = resolvedData.data;
    } else {
      this.documentTypes = [];
    }
  }

  /**
   * Load genders from route resolver
   */
  private loadGendersFromResolver(): void {
    const resolvedGenders = this.route.snapshot.data['genders'];
    if (resolvedGenders && Array.isArray(resolvedGenders)) {
      this.genders = resolvedGenders;
    } else {
      this.genders = [];
    }
  }

  /**
   * Load marital statuses from route resolver
   */
  private loadMaritalStatusesFromResolver(): void {
    const resolvedData = this.route.snapshot.data['maritalStatuses'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.maritalStatuses = resolvedData;
    } else {
      this.maritalStatuses = [];
    }
  }

  /**
   * Load health insurances from route resolver
   */
  private loadHealthInsurancesFromResolver(): void {
    const resolvedData = this.route.snapshot.data['healthInsurances'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.healthInsurances = resolvedData;
    } else {
      this.healthInsurances = [];
    }
  }

  /**
   * Load family relationships from route resolver
   */
  private loadFamilyRelationshipsFromResolver(): void {
    const resolvedData = this.route.snapshot.data['familyRelationships'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.familyRelationships = resolvedData;
    } else {
      this.familyRelationships = [];
    }
  }

  /**
   * Load income sources from route resolver
   */
  private loadIncomeSourcesFromResolver(): void {
    const resolvedData = this.route.snapshot.data['incomeSources'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.incomeSources = resolvedData;
    } else {
      this.incomeSources = [];
    }
  }

  /**
   * Load income levels from route resolver
   */
  private loadIncomeLevelsFromResolver(): void {
    const resolvedData = this.route.snapshot.data['incomeLevels'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.incomeLevels = resolvedData;
    } else {
      this.incomeLevels = [];
    }
  }

  /**
   * Load housing types from route resolver
   */
  private loadHousingTypesFromResolver(): void {
    const resolvedData = this.route.snapshot.data['housingTypes'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.housingTypes = resolvedData;
    } else {
      this.housingTypes = [];
    }
  }

  /**
   * Load academic levels from route resolver
   */
  private loadAcademicLevelsFromResolver(): void {
    const resolvedData = this.route.snapshot.data['academicLevels'];
    if (resolvedData && Array.isArray(resolvedData)) {
      this.academicLevels = resolvedData;
    } else {
      this.academicLevels = [];
    }
  }

  /**
   * Load participant data for editing
   */
  private loadParticipantData(id: number): void {
    this.isLoading = true;
    this.participantService
      .getParticipantById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const participant: Participant = response.data;

          // Populate personal data with emergency contact (only first one)
          const emergencyContact = participant.emergencyContacts?.[0];

          this.participantForm.get('personalData')?.patchValue({
            mitaNumber: participant.mitaNumber || '',
            firstName: participant.firstName,
            secondName: participant.secondName || '',
            firstLastName: participant.firstLastName,
            secondLastName: participant.secondLastName || '',
            phoneNumber: participant.phoneNumber,
            email: participant.email,
            documentTypeId: participant.documentTypeId,
            documentNumber: participant.documentNumber,
            address: participant.address,
            city: participant.city,
            state: participant.state,
            zipCode: participant.zipCode || '',
            birthDate: participant.birthDate,
            genderId: participant.genderId,
            maritalStatusId: participant.maritalStatusId,
            healthInsuranceId: participant.healthInsuranceId,
            customHealthInsurance: participant.customHealthInsurance || '',
            religiousAffiliation: participant.religiousAffiliation || '',
            referralSource: participant.referralSource || '',
            emergencyContactName: emergencyContact?.emergencyContact?.name || '',
            emergencyContactPhone: emergencyContact?.emergencyContact?.phone || '',
            emergencyContactEmail: emergencyContact?.emergencyContact?.email || '',
            emergencyContactAddress: emergencyContact?.emergencyContact?.address || '',
            emergencyContactCity: emergencyContact?.emergencyContact?.city || '',
            emergencyContactState: emergencyContact?.emergencyContact?.state || '',
            emergencyContactZipCode: emergencyContact?.emergencyContact?.zipCode || '',
            emergencyContactRelationship: emergencyContact?.relationshipId || '',
            countryId: participant.countryId || null,
          });

          this.isLoading = false;
        },
        error: (error) => {
          this.notificationService.showError(this.translocoService.translate('usersUi.participantLoadError'));
          this.isLoading = false;
        },
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Initialize the reactive form with Personal Data (Datos Personales)
   */
  private initializeForm(): void {
    this.participantForm = this.formBuilder.group({
      // Personal Data
      personalData: this.formBuilder.group({
        mitaNumber: ['', [Validators.maxLength(50), Validators.pattern(/^\d*$/)]],
        firstName: ['', [Validators.required, Validators.maxLength(50)]],
        secondName: ['', Validators.maxLength(50)],
        firstLastName: ['', [Validators.required, Validators.maxLength(50)]],
        secondLastName: ['', Validators.maxLength(50)],
        phoneNumber: ['', [Validators.required]],
        email: ['', [Validators.email]],
        documentTypeId: [''],
        documentNumber: [''],
        address: ['', [Validators.required, Validators.maxLength(200)]],
        city: ['', [Validators.required, Validators.maxLength(50)]],
        state: ['', [Validators.required, Validators.maxLength(50)]],
        zipCode: ['', Validators.maxLength(10)],
        birthDate: ['', [Validators.required, this.validateMinimumAge(11)]],
        religiousAffiliation: [''],
        referralSource: [''],
        genderId: ['', Validators.required],
        maritalStatusId: ['', Validators.required],
        healthInsuranceId: ['', Validators.required],
        countryId: [this.defaultCountryId || '', Validators.required],
        customHealthInsurance: [''],
        // Emergency Contact fields
        emergencyContactName: ['', Validators.required],
        emergencyContactPhone: ['', Validators.required],
        emergencyContactEmail: ['', [Validators.email]],
        emergencyContactAddress: [''],
        emergencyContactCity: [''],
        emergencyContactState: [''],
        emergencyContactZipCode: [''],
        emergencyContactRelationship: ['', Validators.required],
      }),
    });

    // Set up conditional validators
    this.setupConditionalValidators();
  }

  /**
   * Setup form subscriptions for real-time validation and updates
   */
  private setupFormSubscriptions(): void {
    // Listen to loading state from service
    this.participantService.loading$.pipe(takeUntil(this.destroy$)).subscribe((loading) => (this.isLoading = loading));
  }

  /**
   * Subscribe to country changes from header selector
   */
  private subscribeToCountryChanges(): void {
    this.countryService.currentCountry$.pipe(takeUntil(this.destroy$)).subscribe((country) => {
      this.updatePhoneCountry(country);
    });
  }

  /**
   * Update phone country based on selected country
   */
  private updatePhoneCountry(country: string): void {
    const upperCode = country.toUpperCase();

    // Map country codes to CountryISO enum
    const countryMap: { [key: string]: CountryISO } = {
      CO: CountryISO.Colombia,
      US: CountryISO.UnitedStates,
      PR: CountryISO.PuertoRico,
    };

    this.selectedCountryISO = countryMap[upperCode] || CountryISO.Colombia;
    this.preferredCountries = [this.selectedCountryISO];
  }

  /**
   * Setup conditional validators for dependent fields
   */
  private setupConditionalValidators(): void {
    // Health Insurance custom field validator
    const healthInsuranceControl = this.participantForm.get('personalData.healthInsuranceId');
    const customHealthInsuranceControl = this.participantForm.get('personalData.customHealthInsurance');

    if (healthInsuranceControl && customHealthInsuranceControl) {
      healthInsuranceControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((value) => {
        if (this.isOtherHealthInsuranceValue(value)) {
          customHealthInsuranceControl.setValidators([Validators.required]);
        } else {
          customHealthInsuranceControl.clearValidators();
        }
        customHealthInsuranceControl.updateValueAndValidity();
      });
    }

    // Follow-up plan next appointment validators
    const scheduleAppointmentControl = this.participantForm.get('followUpPlan.scheduleNextAppointment');
    const nextDateControl = this.participantForm.get('followUpPlan.nextAppointmentDate');
    const nextTimeControl = this.participantForm.get('followUpPlan.nextAppointmentTime');

    if (scheduleAppointmentControl && nextDateControl && nextTimeControl) {
      scheduleAppointmentControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((value) => {
        if (value) {
          nextDateControl.setValidators([Validators.required]);
          nextTimeControl.setValidators([Validators.required]);
        } else {
          nextDateControl.clearValidators();
          nextTimeControl.clearValidators();
        }
        nextDateControl.updateValueAndValidity();
        nextTimeControl.updateValueAndValidity();
      });
    }
  }

  /**
   * Custom validator for minimum age
   */
  private validateMinimumAge(minimumAge: number): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) return null;

      const birthDate = new Date(control.value);
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();

      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }

      return age >= minimumAge ? null : { underAge: { requiredAge: minimumAge, currentAge: age } };
    };
  }

  /**
   * Create an empty progress note form group
   */
  private createEmptyProgressNote(): FormGroup {
    return this.formBuilder.group({
      date: ['', Validators.required],
      time: [''],
      approachType: ['', Validators.required], // CP, E, EC, Ll, TC, V
      process: [''], // S, C, T, D
      summary: ['', Validators.required],
      observations: [''],
      agreements: [''],
    });
  }

  /**
   * Add a new progress note
   */
  addProgressNote(): void {
    this.progressNotes.push(this.createEmptyProgressNote());
  }

  /**
   * Remove a progress note by index
   */
  removeProgressNote(index: number): void {
    this.progressNotes.removeAt(index);

    // Ensure at least one progress note exists
    if (this.progressNotes.length === 0) {
      this.addProgressNote();
    }
  }

  /**
   * Getter for progress notes form array
   */
  get progressNotes(): FormArray {
    return this.participantForm.get('progressNotes') as FormArray;
  }

  /**
   * Check if document number already exists when user leaves the field
   */
  onDocumentNumberBlur(): void {
    if (this.isLookingUpDocument) {
      return;
    }

    const documentControl = this.participantForm.get('personalData.documentNumber');
    if (documentControl && documentControl.value) {
      const documentNumber = String(documentControl.value).trim();

      this.checkDocumentExists(documentNumber);
      if (documentNumber.length >= 6) {
        this.lookupExternalDocument(documentNumber);
      }
    }
  }

  /**
   * Check if email already exists when user leaves the field
   */
  onEmailBlur(): void {
    const emailControl = this.participantForm.get('personalData.email');
    if (emailControl && emailControl.value && emailControl.value.trim() !== '' && emailControl.valid) {
      const email = emailControl.value.trim();

      this.checkEmailExists(email);
    }
  }

  onMitaNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const digitsOnly = input?.value.replace(/\D+/g, '') ?? '';

    if (!input || input.value === digitsOnly) {
      return;
    }

    input.value = digitsOnly;
    this.participantForm.get('personalData.mitaNumber')?.setValue(digitsOnly, { emitEvent: false });
  }

  validateMitaNumber(): void {
    if (this.isLookingUpMita) {
      return;
    }

    const mitaControl = this.participantForm.get('personalData.mitaNumber');
    const mitaNumber = String(mitaControl?.value ?? '').trim();

    if (!mitaNumber) {
      return;
    }

    this.isLookingUpMita = true;
    this.participantService
      .lookupMitaExternal(mitaNumber)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isLookingUpMita = false;

          if (!response) {
            return;
          }

          if (response.ok && response.usuario) {
            this.fillPersonalDataFromExternal(response.usuario);
            mitaControl?.markAsTouched();
            return;
          }

          const status = response._httpStatus;
          if (status === 404) {
            this.notificationService.showWarning(response.msg ?? 'No se encontró ningún usuario con ese número Mita.', {
              title: 'Usuario no encontrado',
              timer: 4000,
            });
          } else if (status === 500) {
            this.notificationService.showWarning(
              'Error en el microservicio al buscar por Mita. Los campos deberán llenarse manualmente.',
              { title: 'Error del servidor externo', timer: 5000 },
            );
          }
        },
        error: () => {
          this.isLookingUpMita = false;
        },
      });
  }

  private lookupExternalDocument(documentNumber: string): void {
    this.isLookingUpDocument = true;
    this.participantService
      .lookupDocumentExternal(documentNumber)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isLookingUpDocument = false;

          if (!response) {
            return;
          }

          if (response.ok && response.usuario) {
            this.fillPersonalDataFromExternal(response.usuario);
            return;
          }

          const status = response._httpStatus;
          if (status === 404) {
            this.notificationService.showWarning(
              response.msg ?? 'No se encontró ningún usuario con ese número de documento.',
              { title: 'Usuario no encontrado', timer: 4000 },
            );
          } else if (status === 500) {
            this.notificationService.showWarning(
              'Error en el microservicio al buscar el documento. Los campos deberán llenarse manualmente.',
              { title: 'Error del servidor externo', timer: 5000 },
            );
          }
        },
        error: () => {
          this.isLookingUpDocument = false;
        },
      });
  }

  /**
   * Check if document number already exists
   */
  private checkDocumentExists(documentNumber: string): void {
    this.participantService
      .checkParticipantExists(documentNumber)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const documentControl = this.participantForm.get('personalData.documentNumber');
          if (documentControl) {
            if (response.data.exists) {
              documentControl.setErrors({ documentExists: true, documentNumber: documentNumber });
              documentControl.markAsTouched();
            } else {
              // Limpiar el error de documentExists si ya no existe
              if (documentControl.hasError('documentExists')) {
                const errors = { ...documentControl.errors };
                delete errors['documentExists'];
                delete errors['documentNumber'];
                documentControl.setErrors(Object.keys(errors).length > 0 ? errors : null);
              }
            }
          }
        },
        error: (error) => {
          let errorMessage = 'No se pudo verificar si el número de documento ya existe. Por favor, intente nuevamente.';

          if (error.error?.message) {
            if (Array.isArray(error.error.message)) {
              errorMessage = error.error.message.join(', ');
            } else {
              errorMessage = error.error.message;
            }
          }

          this.notificationService.showWarning(errorMessage);
        },
      });
  }

  /**
   * Check if email already exists
   */
  private checkEmailExists(email: string): void {
    this.participantService
      .checkEmailExists(email)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const emailControl = this.participantForm.get('personalData.email');
          if (emailControl) {
            if (response.data.exists) {
              emailControl.setErrors({ emailExists: true, email: email });
              emailControl.markAsTouched();
            } else {
              // Limpiar el error de emailExists si ya no existe
              if (emailControl.hasError('emailExists')) {
                const errors = { ...emailControl.errors };
                delete errors['emailExists'];
                delete errors['email'];
                emailControl.setErrors(Object.keys(errors).length > 0 ? errors : null);
              }
            }
          }
        },
        error: (error) => {
          let errorMessage = 'El correo electrónico ya esta registrado, por favor ingrese otro correo electrónico.';

          if (error.error?.message) {
            if (Array.isArray(error.error.message)) {
              errorMessage = error.error.message.join(', ');
            } else {
              errorMessage = error.error.message;
            }
          }

          this.notificationService.showWarning(errorMessage);
        },
      });
  }

  private fillPersonalDataFromExternal(usuario: any): void {
    const personalDataGroup = this.participantForm.get('personalData');
    if (!personalDataGroup) {
      return;
    }

    const patch: Record<string, any> = {};
    const countryName = usuario.paisDireccion || usuario.usuarioCongregacionPais?.pais;
    const genderId = usuario.genero?.id ?? usuario.genero_id;
    const maritalStatusId = usuario.estadoCivil?.id;

    if (usuario.numeroDocumento) patch['documentNumber'] = usuario.numeroDocumento;
    if (usuario.primerNombre) patch['firstName'] = usuario.primerNombre;
    if (usuario.segundoNombre) patch['secondName'] = usuario.segundoNombre;
    if (usuario.primerApellido) patch['firstLastName'] = usuario.primerApellido;
    if (usuario.segundoApellido) patch['secondLastName'] = usuario.segundoApellido;
    if (usuario.email) patch['email'] = String(usuario.email).trim().toLowerCase();
    if (usuario.numeroCelular) patch['phoneNumber'] = usuario.numeroCelular;
    if (usuario.direccion) patch['address'] = usuario.direccion;
    if (usuario.ciudadDireccion) patch['city'] = usuario.ciudadDireccion;
    if (usuario.departamentoDireccion) patch['state'] = usuario.departamentoDireccion;
    if (usuario.codigoPostalDireccion) patch['zipCode'] = usuario.codigoPostalDireccion;
    if (usuario.fechaNacimiento) patch['birthDate'] = usuario.fechaNacimiento;
    if (genderId) patch['genderId'] = genderId;
    if (maritalStatusId) patch['maritalStatusId'] = maritalStatusId;

    if (countryName) {
      const matchedCountry = this.countries.find(
        (country) => country.name.toLowerCase() === String(countryName).toLowerCase(),
      );

      if (matchedCountry?.id) {
        patch['countryId'] = matchedCountry.id;
      }
    }

    personalDataGroup.patchValue(patch);
    Object.keys(patch).forEach((key) => personalDataGroup.get(key)?.markAsDirty());

    const documentNumber = String(personalDataGroup.get('documentNumber')?.value ?? '').trim();
    if (documentNumber) {
      this.checkDocumentExists(documentNumber);
      personalDataGroup.get('documentNumber')?.markAsTouched();
    }

    const email = String(personalDataGroup.get('email')?.value ?? '')
      .trim()
      .toLowerCase();
    const emailControl = personalDataGroup.get('email');
    if (emailControl && email) {
      emailControl.setValue(email, { emitEvent: false });
      if (emailControl.valid) {
        this.checkEmailExists(email);
        emailControl.markAsTouched();
      }
    }
  }

  /**
   * Mark all controls in a form group as touched
   */
  private markFormGroupTouched(formGroup: FormGroup | FormArray): void {
    Object.values(formGroup.controls).forEach((control) => {
      control.markAsTouched();
      if (control instanceof FormGroup || control instanceof FormArray) {
        this.markFormGroupTouched(control);
      }
    });
  }

  /**
   * Get error message for a specific field
   */
  getFieldError(fieldPath: string): string {
    const control = this.participantForm.get(fieldPath);
    if (control && control.errors && control.touched) {
      const errors = control.errors;

      if (errors['required']) return 'participants.validation.required';
      if (errors['emailExists']) return 'participants.validation.emailExists';
      if (errors['email']) return 'participants.validation.invalidEmail';
      if (errors['validatePhoneNumber']) return 'participants.validation.invalidPhoneFormat';
      if (errors['pattern']) {
        if (fieldPath.includes('phoneNumber') || fieldPath.includes('Phone')) {
          return 'participants.validation.invalidPhoneFormat';
        }
        return 'participants.validation.invalidFormat';
      }
      if (errors['maxlength']) return 'participants.validation.maxLength';
      if (errors['underAge']) return 'participants.validation.minimumAge';
      if (errors['documentExists']) return 'participants.validation.documentExists';
    }

    return '';
  }

  /**
   * Get the document number from error state
   */
  getDocumentNumberFromError(): string {
    const control = this.participantForm.get('personalData.documentNumber');
    if (control && control.errors && control.errors['documentNumber']) {
      return control.errors['documentNumber'];
    }
    return '';
  }

  /**
   * Get the email from error state
   */
  getEmailFromError(): string {
    const control = this.participantForm.get('personalData.email');
    if (control && control.errors && control.errors['email']) {
      return control.errors['email'];
    }
    return '';
  }

  /**
   * Check if a field has errors and is touched
   */
  hasFieldError(fieldPath: string): boolean {
    const control = this.participantForm.get(fieldPath);
    return !!(control && control.errors && control.touched);
  }

  /**
   * Submit the form
   */

  onSubmit(): void {
    // Marcar todos los campos como touched para mostrar errores
    this.markFormGroupTouched(this.participantForm);

    // Validar que no haya operación de envío en curso
    if (this.isSubmitting) {
      return;
    }

    // Validar datos personales
    const personalDataGroup = this.participantForm.get('personalData') as FormGroup;
    if (!personalDataGroup || !personalDataGroup.valid) {
      this.validateAndShowErrors(personalDataGroup);
      return;
    }

    // Validar el formulario completo
    if (!this.participantForm.valid) {
      this.notificationService.showWarning(this.translocoService.translate('cases.form.completeRequired'));
      return;
    }

    // Validar campos específicos críticos antes de enviar
    if (!this.validateRequiredFields()) {
      return;
    }

    // Si todas las validaciones pasan, confirmar envío
    this.confirmSubmission();
  }

  /**
   * Valida campos obligatorios específicos y muestra errores detallados
   */
  private validateRequiredFields(): boolean {
    const personalData = this.participantForm.get('personalData');
    if (!personalData) {
      this.notificationService.showError(this.translocoService.translate('usersUi.formStructureError'));
      return false;
    }

    const requiredFields = [
      { field: 'firstName', label: 'Primer nombre' },
      { field: 'firstLastName', label: 'Primer apellido' },
      { field: 'phoneNumber', label: 'Número de teléfono' },
      { field: 'address', label: 'Dirección' },
      { field: 'city', label: 'Ciudad' },
      { field: 'state', label: 'Estado/Provincia' },
      { field: 'birthDate', label: 'Fecha de nacimiento' },
      { field: 'genderId', label: 'Género' },
      { field: 'maritalStatusId', label: 'Estado civil' },
      { field: 'healthInsuranceId', label: 'Seguro médico' },
      { field: 'emergencyContactName', label: 'Nombre del contacto de emergencia' },
      { field: 'emergencyContactPhone', label: 'Teléfono del contacto de emergencia' },
      { field: 'emergencyContactRelationship', label: 'Relación con contacto de emergencia' },
    ];

    const missingFields: string[] = [];

    for (const { field, label } of requiredFields) {
      const control = personalData.get(field);
      if (!control || !control.value || (typeof control.value === 'string' && control.value.trim() === '')) {
        missingFields.push(label);
        control?.markAsTouched();
      }
    }

    // Validación especial para seguro médico personalizado
    const healthInsuranceId = personalData.get('healthInsuranceId')?.value;
    const customHealthInsurance = personalData.get('customHealthInsurance');
    if (
      this.isOtherHealthInsuranceValue(healthInsuranceId) &&
      (!customHealthInsurance?.value || customHealthInsurance.value.trim() === '')
    ) {
      missingFields.push('Especifique el seguro médico');
      customHealthInsurance?.markAsTouched();
    }

    // Validar email si está presente
    const emailControl = personalData.get('email');
    if (emailControl && emailControl.value && emailControl.value.trim() !== '' && emailControl.invalid) {
      this.notificationService.showError(this.translocoService.translate('usersUi.emailInvalid'));
      return false;
    }

    // Validar que no exista documento duplicado
    const documentControl = personalData.get('documentNumber');
    if (documentControl?.hasError('documentExists')) {
      this.notificationService.showError(this.translocoService.translate('usersUi.documentExists'));
      return false;
    }

    // Validar que no exista email duplicado
    if (emailControl?.hasError('emailExists')) {
      this.notificationService.showError(this.translocoService.translate('usersUi.emailExists'));
      return false;
    }

    // Validar edad mínima
    const birthDateControl = personalData.get('birthDate');
    if (birthDateControl?.hasError('underAge')) {
      const error = birthDateControl.errors?.['underAge'];
      this.notificationService.showError(
        `El participante debe tener al menos ${error?.requiredAge} años (edad actual: ${error?.currentAge} años)`,
      );
      return false;
    }

    // Si hay campos faltantes, mostrar error
    if (missingFields.length > 0) {
      const fieldsList = missingFields.join(', ');
      this.notificationService.showError(this.translocoService.translate('usersUi.missingFields', { fields: fieldsList }));
      return false;
    }

    return true;
  }

  /**
   * Valida un FormGroup y muestra errores específicos
   */
  private validateAndShowErrors(formGroup: FormGroup | null): void {
    if (!formGroup) {
      this.notificationService.showError(this.translocoService.translate('usersUi.formValidationError'));
      return;
    }

    const invalidControls: string[] = [];
    Object.keys(formGroup.controls).forEach((key) => {
      const control = formGroup.get(key);
      if (control && control.invalid) {
        invalidControls.push(key);
        control.markAsTouched();
      }
    });

    if (invalidControls.length > 0) {
      this.notificationService.showWarning(this.translocoService.translate('usersUi.personalDataRequired'));
    }
  }

  private normalizePhoneValue(phoneValue: unknown): string {
    if (!phoneValue) {
      return '';
    }

    if (typeof phoneValue === 'string') {
      return phoneValue.trim();
    }

    if (typeof phoneValue === 'object' && 'internationalNumber' in (phoneValue as Record<string, unknown>)) {
      const internationalNumber = (phoneValue as { internationalNumber?: string }).internationalNumber;
      return internationalNumber?.trim() || '';
    }

    return '';
  }

  /**
   * Map form data to API DTO
   */
  private mapFormDataToDto(): CreateParticipantDto {
    const formValue = this.participantForm.value;
    const personalData = formValue.personalData;

    // Get current user ID
    const currentUser = this.tokenStorageService.getUser();
    const registeredById = currentUser?.id || 1;

    // Map emergency contacts
    const emergencyContacts = [
      {
        name: personalData.emergencyContactName,
        phone: this.normalizePhoneValue(personalData.emergencyContactPhone),
        email: personalData.emergencyContactEmail,
        address: personalData.emergencyContactAddress,
        city: personalData.emergencyContactCity,
        state: personalData.emergencyContactState || undefined,
        zipCode: personalData.emergencyContactZipCode || undefined,
        relationshipId: Number(personalData.emergencyContactRelationship),
      },
    ];

    // Build the complete DTO
    const dto = {
      mitaNumber: personalData.mitaNumber?.trim() || undefined,
      firstName: personalData.firstName,
      secondName: personalData.secondName || undefined,
      firstLastName: personalData.firstLastName,
      secondLastName: personalData.secondLastName || undefined,
      phoneNumber: this.normalizePhoneValue(personalData.phoneNumber),
      email: personalData.email && personalData.email.trim() !== '' ? personalData.email : undefined,
      documentTypeId: personalData.documentTypeId ? Number(personalData.documentTypeId) : undefined,
      documentNumber: personalData.documentNumber?.trim() || undefined,
      address: personalData.address,
      city: personalData.city,
      state: personalData.state,
      zipCode: personalData.zipCode,
      birthDate: personalData.birthDate,
      religiousAffiliation: personalData.religiousAffiliation || undefined,
      genderId: Number(personalData.genderId),
      maritalStatusId: Number(personalData.maritalStatusId),
      healthInsuranceId: Number(
        personalData.healthInsuranceId === 'other'
          ? this.OTHER_HEALTH_INSURANCE_ID
          : personalData.healthInsuranceId,
      ),
      customHealthInsurance: personalData.customHealthInsurance || undefined,
      referralSource: personalData.referralSource || undefined,
      countryId: personalData.countryId ? Number(personalData.countryId) : null,
      registeredById,
      emergencyContacts,
    };

    return dto;
  }

  /**
   * Crea el participante al finalizar el paso 3
   */
  private createParticipantAndContinue(): void {
    this.isSubmitting = true;
    const dto = this.mapFormDataToDto();

    this.participantService
      .createParticipant(dto)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.formDrafts.clear(CreateParticipantComponent.DRAFT_KEY);
          this.draftRestoredAt = null;
          this.notificationService.showSuccess(this.translocoService.translate('usersUi.participantCreated'));

          // Guardar el ID del participante creado
          if (response && response.data && response.data.id) {
            this.participantId = Number(response.data.id);
          }

          // Navegar a la lista de participantes
          this.router.navigate(['/participants']);
        },
        error: (error) => {
          this.isSubmitting = false;
        },
      });
  }

  /**
   * Show confirmation dialog before submitting
   */
  private confirmSubmission(): void {
    const messageKey = this.participantId ? 'participants.confirmUpdate' : 'participants.confirmCreate';
    const message = this.translocoService.translate(messageKey);
    this.notificationService.showConfirmation(message).then((result) => {
      if (result.isConfirmed) {
        this.submitForm();
      }
    });
  }

  /**
   * Submit form data to the service
   */
  private submitForm(): void {
    if (this.participantId) {
      this.updateParticipant();
    } else {
      this.createParticipantAndContinue();
    }
  }

  /**
   * Update existing participant
   */
  private updateParticipant(): void {
    if (!this.participantId) return;

    this.isSubmitting = true;
    const personalData = this.participantForm.value.personalData;
    const dto = {
      ...this.mapFormDataToDto(),
      secondName: personalData.secondName?.trim() || null,
      secondLastName: personalData.secondLastName?.trim() || null,
    };

    this.participantService
      .updateParticipant(this.participantId, dto)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.notificationService.showSuccess(this.translocoService.translate('usersUi.participantUpdated'));
          this.router.navigate(['/participants/detail', this.participantId]);
        },
        error: (error) => {
          this.isSubmitting = false;
        },
      });
  }

  /**
   * Reset form to initial state
   */

  resetForm(): void {
    const message = this.translocoService.translate('participants.confirmReset');
    this.notificationService.showConfirmation(message).then((result) => {
      if (result.isConfirmed) {
        this.participantForm.reset();
        this.activeWizardStep = 1;
        this.initializeForm();
      }
    });
  }

  /**
   * Enviar caso al backend usando el participantId y los datos del formulario
   */
  private submitCase(): void {
    if (!this.participantId) {
      this.notificationService.showError(this.translocoService.translate('usersUi.participantNotCreated'));
      return;
    }
    // Construir el payload para el caso
    const casePayload: any = {
      participantId: this.participantId,
      consultationReason: this.participantForm.get('consultationReason.reason')?.value,
      identifiedSituations: this.participantForm.get('identifiedSituations.situations')?.value,
      intervention: this.participantForm.get('intervention.intervention')?.value,
      followUpPlan: this.participantForm.get('followUpPlan.plan')?.value,
      physicalHealthHistory: this.participantForm.get('physicalHealthHistory')?.value,
      mentalHealthHistory: this.participantForm.get('mentalHealthHistory')?.value,
      ponderacion: this.participantForm.get('assessment')?.value,
      interventionPlans: this.participantForm.get('interventionPlan')?.value,
      progressNotes: this.participantForm.get('progressNotes')?.value,
      referrals: this.participantForm.get('referrals.description')?.value,
      closingNote: this.participantForm.get('closingNote')?.value,
    };
    this.isSubmitting = true;
    this.caseService
      .createCase(casePayload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.notificationService.showSuccess(this.translocoService.translate('usersUi.caseCreated'));
          // Puedes navegar o mostrar info aquí
        },
        error: (error) => {
          this.isSubmitting = false;
          this.notificationService.showError(this.translocoService.translate('usersUi.caseCreateError'));
        },
      });
  }

  /**
   * Cancel and navigate back
   */
  cancel(): void {
    if (this.participantForm.dirty) {
      const message = this.translocoService.translate('participants.confirmCancel');
      this.notificationService.showConfirmation(message).then((result) => {
        if (result.isConfirmed) {
          this.router.navigate(['/participants']);
        }
      });
    } else {
      this.router.navigate(['/participants']);
    }
  }

  /**
   * Get progress percentage for current step
   */
  getProgressPercentage(): number {
    return 100; // Single step form
  }

  /**
   * Check if health insurance "other" option is selected
   */
  isHealthInsuranceOther(): boolean {
    return this.isOtherHealthInsuranceValue(
      this.participantForm.get('personalData.healthInsuranceId')?.value,
    );
  }

  private isOtherHealthInsuranceValue(value: unknown): boolean {
    return value === 'other' || Number(value) === this.OTHER_HEALTH_INSURANCE_ID;
  }

  /**
   * Check if schedule next appointment is selected
   */
  isScheduleNextAppointment(): boolean {
    return this.participantForm.get('followUpPlan.scheduleNextAppointment')?.value === true;
  }

  /**
   * Get approach type options for progress notes
   */
  getApproachTypeOptions(): Array<{ value: string; label: string }> {
    return [
      { value: 'CP', label: 'participants.approachType.inPerson' },
      { value: 'E', label: 'participants.approachType.email' },
      { value: 'EC', label: 'participants.approachType.casualEncounter' },
      { value: 'Ll', label: 'participants.approachType.call' },
      { value: 'TC', label: 'participants.approachType.teleconsultation' },
      { value: 'V', label: 'participants.approachType.virtual' },
    ];
  }

  /**
   * Get process options for progress notes
   */
  getProcessOptions(): Array<{ value: string; label: string }> {
    return [
      { value: 'S', label: 'participants.process.followUp' },
      { value: 'C', label: 'participants.process.closure' },
      { value: 'T', label: 'participants.process.transfer' },
      { value: 'D', label: 'participants.process.referral' },
    ];
  }

  /**
   * Get relationship options (updated list)
   */
  getRelationshipOptions(): Array<{ value: string; label: string }> {
    return [
      { value: 'father', label: 'participants.relationship.father' },
      { value: 'mother', label: 'participants.relationship.mother' },
      { value: 'fatherInLaw', label: 'participants.relationship.fatherInLaw' },
      { value: 'motherInLaw', label: 'participants.relationship.motherInLaw' },
      { value: 'son', label: 'participants.relationship.son' },
      { value: 'daughter', label: 'participants.relationship.daughter' },
      { value: 'brother', label: 'participants.relationship.brother' },
      { value: 'sister', label: 'participants.relationship.sister' },
      { value: 'sonInLaw', label: 'participants.relationship.sonInLaw' },
      { value: 'daughterInLaw', label: 'participants.relationship.daughterInLaw' },
      { value: 'grandfather', label: 'participants.relationship.grandfather' },
      { value: 'grandmother', label: 'participants.relationship.grandmother' },
      { value: 'grandson', label: 'participants.relationship.grandson' },
      { value: 'granddaughter', label: 'participants.relationship.granddaughter' },
      { value: 'brotherInLaw', label: 'participants.relationship.brotherInLaw' },
      { value: 'sisterInLaw', label: 'participants.relationship.sisterInLaw' },
      { value: 'uncle', label: 'participants.relationship.uncle' },
      { value: 'aunt', label: 'participants.relationship.aunt' },
      { value: 'nephew', label: 'participants.relationship.nephew' },
      { value: 'niece', label: 'participants.relationship.niece' },
      { value: 'greatGrandfather', label: 'participants.relationship.greatGrandfather' },
      { value: 'greatGrandmother', label: 'participants.relationship.greatGrandmother' },
      { value: 'stepbrother', label: 'participants.relationship.stepbrother' },
      { value: 'stepsister', label: 'participants.relationship.stepsister' },
      { value: 'stepfather', label: 'participants.relationship.stepfather' },
      { value: 'stepmother', label: 'participants.relationship.stepmother' },
      { value: 'friend', label: 'participants.relationship.friend' },
      { value: 'other', label: 'participants.relationship.other' },
    ];
  }

  /**
   * Get income level options
   */
  getIncomeLevelOptions(): Array<{ value: string; label: string }> {
    return [
      { value: 'lessThanOne', label: 'participants.incomeLevel.lessThanOne' },
      { value: 'oneSMLV', label: 'participants.incomeLevel.oneSMLV' },
      { value: 'moreThanOne', label: 'participants.incomeLevel.moreThanOne' },
    ];
  }

  /**
   * Create a new intervention plan item
   */
  createInterventionPlanItem(): FormGroup {
    return this.formBuilder.group({
      goal: ['', Validators.required], // Meta
      objectives: ['', Validators.required], // Objetivos
      activities: ['', Validators.required], // Actividades o técnicas
      timeframe: ['', Validators.required], // Tiempo
      responsiblePerson: ['', Validators.required], // Persona responsable
      evaluationCriteria: ['', Validators.required], // Criterio de evaluación
    });
  }

  /**
   * Get intervention plan FormArray
   */
  get interventionPlanArray(): FormArray {
    return this.participantForm.get('interventionPlan') as FormArray;
  }

  /**
   * Add new intervention plan item
   */
  addInterventionPlanItem(): void {
    this.interventionPlanArray.push(this.createInterventionPlanItem());
  }

  /**
   * Remove intervention plan item at specific index
   */
  removeInterventionPlanItem(index: number): void {
    if (this.interventionPlanArray.length > 1) {
      this.interventionPlanArray.removeAt(index);
    }
  }

  /**
   * Obtener label dinámico para el campo state según el país
   */
  get stateLabel(): string {
    const country = this.countryService.getCurrentCountry();
    return country === 'CO' ? 'Departamento' : 'Estado';
  }

  /**
   * Obtener label dinámico para el campo de seguro médico según el país
   */
  get healthInsuranceLabel(): string {
    return this.countryService.healthInsuranceLabel;
  }
}
