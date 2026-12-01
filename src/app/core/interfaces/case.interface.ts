/**
 * Case interfaces for OOTS Colombia application
 * Defines the structure for participant cases
 */

import { ProcessType } from 'src/app/pages/configuration/process-types/process-type.interface';

export enum CaseStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  CLOSED = 'closed',
}

export enum CaseType {
  ACTIVE_CASE = 'active_case',
  BRIEF_CONSULTATION = 'brief_consultation',
}

export enum ApproachType {
  IN_PERSON = 'CP',
  EMAIL = 'E',
  CASUAL_ENCOUNTER = 'EC',
  CALL = 'Ll',
  TELECONSULTATION = 'TC',
  VIRTUAL = 'V',
}

/**
 * Main Case interface
 */
export interface Case {
  id?: number;
  participantId: number;
  caseNumber?: string;
  caseType?: CaseType;
  status: CaseStatus;
  openingDate: string;
  closingDate?: string;
  assignedProfessionalId?: number;
  consultationReason: ConsultationReason;
  identifiedSituations: IdentifiedSituations;
  intervention: Intervention;
  followUpPlan: FollowUpPlan;
  physicalHealthHistory: PhysicalHealthHistory;
  mentalHealthHistory: MentalHealthHistory;
  assessment: Assessment;
  interventionPlan: InterventionPlan;
  progressNotes: ProgressNote[];
  progressNotesCount?: number | null;
  referrals: Referral[];
  closingNote?: ClosingNote;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Consultation Reason
 */
export interface ConsultationReason {
  reason: string;
  referredBy?: string;
  observations?: string;
}

/**
 * Identified Situations
 */
export interface IdentifiedSituations {
  situations: string[];
  description: string;
  urgencyLevel?: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Intervention
 */
export interface Intervention {
  type: string;
  description: string;
  startDate: string;
  objectives: string[];
  methodology?: string;
}

/**
 * Follow-up Plan
 */
export interface FollowUpPlan {
  scheduleNextAppointment: boolean;
  nextAppointmentDate?: string;
  nextAppointmentTime?: string;
  frequency?: string;
  duration?: string;
  goals: string[];
  observations?: string;
}

/**
 * Physical Health History
 */
export interface PhysicalHealthHistory {
  hasChronicDiseases: boolean;
  chronicDiseases?: string[];
  takingMedications: boolean;
  medications?: Medication[];
  hasAllergies: boolean;
  allergies?: string[];
  hasDisabilities: boolean;
  disabilities?: string[];
  recentSurgeries?: string;
  currentTreatments?: string;
  observations?: string;
}

export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  prescribedBy?: string;
}

/**
 * Mental Health History
 */
export interface MentalHealthHistory {
  hasPreviousTreatment: boolean;
  previousTreatmentDetails?: string;
  hasPsychiatricDiagnosis: boolean;
  psychiatricDiagnoses?: string[];
  takingPsychiatricMedication: boolean;
  psychiatricMedications?: Medication[];
  hasSubstanceUse: boolean;
  substances?: SubstanceUse[];
  hasSuicidalThoughts: boolean;
  suicidalThoughtsDetails?: string;
  hasViolenceHistory: boolean;
  violenceDetails?: string;
  familyMentalHealthHistory?: string;
  observations?: string;
}

export interface SubstanceUse {
  substance: string;
  frequency: string;
  duration: string;
  lastUse?: string;
}

/**
 * Assessment (Ponderación)
 */
export interface Assessment {
  cognitiveFunction: AssessmentItem;
  emotionalState: AssessmentItem;
  socialFunctioning: AssessmentItem;
  familyDynamics: AssessmentItem;
  copingSkills: AssessmentItem;
  riskFactors: RiskFactors;
  protectiveFactors: string[];
  clinicalImpression: string;
  diagnosticHypothesis?: string[];
}

export interface AssessmentItem {
  rating: number; // 1-5 scale
  observations: string;
}

export interface RiskFactors {
  suicideRisk: 'low' | 'medium' | 'high' | 'none';
  violenceRisk: 'low' | 'medium' | 'high' | 'none';
  selfHarmRisk: 'low' | 'medium' | 'high' | 'none';
  otherRisks?: string[];
}

/**
 * Intervention Plan
 */
export interface InterventionPlan {
  objectives: Objective[];
  strategies: Strategy[];
  techniques: string[];
  expectedDuration: string;
  evaluationCriteria: string[];
  contingencyPlan?: string;
}

export interface Objective {
  description: string;
  type: 'short_term' | 'medium_term' | 'long_term';
  indicators: string[];
  targetDate?: string;
}

export interface Strategy {
  name: string;
  description: string;
  frequency: string;
  responsibleParty: string;
}

/**
 * Progress Note
 */
export interface ProgressNote {
  id?: number;
  date: string;
  approachType: ApproachType;
  processType: ProcessType; // Process type name from catalog
  duration: number; // in minutes
  summary: string;
  activities: string[];
  participantResponse: string;
  achievements: string[];
  difficulties?: string[];
  adjustments?: string;
  nextSteps: string[];
  professionalObservations: string;
  createdById?: number;
  createdAt?: string;
}

/**
 * Referral (Referido)
 */
export interface Referral {
  id?: number;
  date: string;
  referredTo: string;
  institution: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  reason: string;
  urgency: 'low' | 'medium' | 'high';
  documentsSent: string[];
  followUpRequired: boolean;
  status: 'pending' | 'completed' | 'cancelled';
  outcome?: string;
  createdAt?: string;
}

/**
 * Closing Note
 */
export interface ClosingNote {
  closureDate: string;
  closureReason: string;
  achievements: string;
  recommendations: string;
  observations?: string;
  followUpSuggestions?: string;
}

/**
 * DTO for creating a new case
 */
export interface CreateCaseDto {
  participantId: number;
  caseType?: CaseType;
  familyMembers?: FamilyMemberDto[];
  bioPsychosocialHistory?: BioPsychosocialHistoryDto;
  consultationReason: string;
  identifiedSituations: number[];
  intervention: string;
  followUpPlan: FollowUpPlanDto[];
  physicalHealthHistory: PhysicalHealthHistoryDto[];
  mentalHealthHistory: MentalHealthHistoryDto[];
  family_health_history: FamilyHealthHistoryDto[];
  weighing: WeighingDto;
  interventionPlans: InterventionPlanDto[];
  progressNotes: ProgressNoteDto[];
  referrals: string;
  closingNote?: ClosingNoteDto;
}

export interface FamilyMemberDto {
  name: string;
  age?: number | null;
  birthDate?: string | null;
  occupation?: string | null;
  familyRelationshipId?: number | null;
  academicLevelId?: number | null;
}

export interface BioPsychosocialHistoryDto {
  academicLevelId?: number | null;
  completedGrade: string;
  institution: string;
  profession: string;
  incomeSourceId?: number | null;
  incomeLevelId?: number | null;
  occupationalHistory: string;
  housingTypeId?: number | null;
  housing: string;
}

export interface FollowUpPlanDto {
  processCompleted: boolean;
  coordinatedService?: string | null;
  referred: boolean;
  referralDetails?: string | null;
  orientationAppointment: boolean;
  appointmentDate?: string | null;
  appointmentTime?: string | null;
  otherDetails?: string | null;
}

export interface PhysicalHealthHistoryDto {
  currentConditions: string;
  medications: string | null;
  observations: string;
}

export interface MentalHealthHistoryDto {
  currentConditions: string;
  medications: string | null;
  observations: string;
}

export interface FamilyHealthHistoryDto {
  history_type: 'physical' | 'mental';
  familyHistoryFather: string | null;
  familyHistoryMother: string | null;
}

export interface WeighingDto {
  reasonConsultation: string;
  identifiedSituation: string;
  favorableConditions: string;
  conditionsNotFavorable: string;
  helpProcess: string;
}

export interface InterventionPlanDto {
  goal: string;
  objectives: string;
  activities: string;
  timeline: string;
  responsible: string;
  evaluationCriteria: string;
}

export interface ProgressNoteDto {
  /** Id de una nota ya guardada: el backend la conserva sin cambios */
  id?: number;
  startDate: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  attended: boolean;
  absenceReason?: string;
  approachTypeId?: number;
  processTypeId?: number;
  summary?: string;
  observations?: string;
  agreements?: string;
}

export interface ClosingNoteDto {
  closingDate: string;
  reason: string;
  achievements: string;
  recommendations: string;
  observations?: string;
}

/**
 * DTO for creating a new case (Legacy - mantener para compatibilidad)
 */
export interface CreateCaseDtoLegacy {
  participantId: number;
  consultationReason: ConsultationReason;
  identifiedSituations: IdentifiedSituations;
  intervention: Intervention;
  followUpPlan: FollowUpPlan;
  physicalHealthHistory: PhysicalHealthHistory;
  mentalHealthHistory: MentalHealthHistory;
  assessment: Assessment;
  interventionPlan: InterventionPlan;
  progressNotes?: ProgressNote[];
  referrals?: Referral[];
}

/**
 * API Responses
 */
export interface CaseResponse {
  success: boolean;
  data: Case;
  message?: string;
}

export interface CaseListResponse {
  data: Case[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  success?: boolean;
  message?: string;
}

/**
 * Response for cases by user
 */
export interface CasesByCountryResponse extends Omit<CasesByUserResponse, 'userId'> {
  countryId: number;
}

export interface CasesByUserResponse {
  userId: number;
  total: number;
  cases: Array<{
    id: number;
    createdById?: number | null;
    createdBy?: {
      id: number;
      firstName?: string | null;
      secondName?: string | null;
      firstLastName?: string | null;
      secondLastName?: string | null;
      email?: string | null;
      username?: string | null;
      status?: string | null;
      roleId?: number | null;
    } | null;
    referrals?: string | null;
    closingNote?: string | null;
    caseNumber: string;
    status: string;
    consultationReason: string;
    intervention: string;
    createdAt: string;
    updatedAt: string;
    closedAt?: string | null;
    progressNotes?: unknown[] | null;
    progressNotesCount?: number | null;
    participant: {
      id: number;
      fullName: string;
      documentNumber: string;
      email?: string | null;
      phoneNumber?: string | null;
      city?: string | null;
      state?: string | null;
      countryId?: number | null;
      country?: { id: number; name: string; code?: string; flagUrl?: string } | null;
    };
  }>;
}

/** Paso 1: solicitud de transferencia (destino y motivo) */
export interface TransferCaseDto {
  toProfessionalId: number;
  /** Motivo de la transferencia */
  reason: string;
}

/**
 * Paso 2: informe de transferencia (formulario 27) que elabora el profesional que
 * tiene el caso. Todos los campos son obligatorios. El caso solo cambia de
 * profesional cuando un supervisor aprueba el informe.
 */
export interface SubmitTransferReportDto {
  /** Resumen de la labor realizada */
  workSummary: string;
  /** Ponderación */
  assessment: string;
  achievements: string;
  recommendations: string;
}

export type TransferStatus = 'AWAITING_REPORT' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface TransferPerson {
  id: number;
  firstName?: string;
  firstLastName?: string;
}

/**
 * A single case transfer report / history entry
 */
export interface CaseTransfer {
  id: number;
  caseId: number;
  fromUserId?: number | null;
  fromUser?: TransferPerson | null;
  toUserId: number;
  toUser?: TransferPerson | null;
  reason: string;
  workSummary?: string | null;
  assessment?: string | null;
  achievements?: string | null;
  recommendations?: string | null;
  status: TransferStatus;
  transferredById?: number | null;
  transferredBy?: TransferPerson | null;
  reportedById?: number | null;
  reportedBy?: TransferPerson | null;
  reportedAt?: string | null;
  reviewedById?: number | null;
  reviewedBy?: TransferPerson | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  /** true si quien solicitó/elaboró también aprobó (ADMIN_COUNTRY responsable del caso) */
  selfApproved?: boolean;
  createdAt?: string;
  /** Solo en la lista de pendientes */
  case?: { id: number; caseNumber?: string; participant?: { firstName?: string; firstLastName?: string } };
}

export interface CaseTransferListResponse {
  data: CaseTransfer[];
  statusCode?: number;
  message?: string;
}
