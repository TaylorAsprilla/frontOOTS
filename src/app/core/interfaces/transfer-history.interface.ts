export type TransferHistoryStatus = 'AWAITING_REPORT' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type TransferEntityType = 'CASE' | 'PARTICIPANT';

/** Solo id y nombre: el backend no envía más datos personales de los necesarios */
export interface PersonRef {
  id: number;
  name: string;
}

export interface TransferHistoryItem {
  id: number;
  /** Hoy solo se transfieren casos; el participante se mueve con su caso */
  type: 'CASE';
  status: TransferHistoryStatus;
  /** Instante real del movimiento (aprobación; en registros antiguos, su fecha) */
  at: string;
  requestedAt: string;
  reviewedAt: string | null;
  caseId: number;
  caseNumber: string | null;
  participant: { id: number; name: string };
  country: { id: number; name: string | null } | null;
  /** null = dato no registrado (transferencias anteriores al registro completo) */
  previousResponsible: PersonRef | null;
  newResponsible: PersonRef | null;
  requestedBy: PersonRef | null;
  approvedBy: PersonRef | null;
  reason: string | null;
}

export interface TransferHistoryPage {
  items: TransferHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  updatedAt: string;
}

export interface TransferHistorySummary {
  total: number;
  participantsAffected: number;
  casesTransferred: number;
  period: { from: string; to: string; count: number };
  byStatus: Partial<Record<TransferHistoryStatus, number>>;
  updatedAt: string;
}

export interface TransferHistoryDetail extends TransferHistoryItem {
  report: {
    workSummary: string | null;
    assessment: string | null;
    achievements: string | null;
    recommendations: string | null;
    reportedAt: string | null;
    reviewNote: string | null;
    selfApproved?: boolean;
    requestedByRole?: string | null;
    fromCountryId?: number | null;
    toCountryId?: number | null;
    fromCountryName?: string | null;
    toCountryName?: string | null;
  };
  timeline: TransferTimeline;
}

export interface TimelineInitialEvent {
  kind: 'INITIAL';
  at: string;
  caseId: number;
  caseNumber: string | null;
  responsible: PersonRef | null;
}

export type TimelineTransferEvent = { kind: 'TRANSFER' } & TransferHistoryItem;
export type TransferTimelineEvent = TimelineInitialEvent | TimelineTransferEvent;

export interface TransferTimeline {
  entityType: TransferEntityType;
  entityId: number;
  events: TransferTimelineEvent[];
}

export interface TransferPeople {
  previousResponsible: PersonRef[];
  newResponsible: PersonRef[];
  requestedBy: PersonRef[];
}

export interface TransferHistoryQuery {
  page?: number;
  limit?: number;
  status?: TransferHistoryStatus | 'ALL';
  from?: string;
  to?: string;
  transferredById?: number | null;
  fromUserId?: number | null;
  toUserId?: number | null;
  countryId?: number | null;
  participantId?: number | null;
  search?: string;
  order?: 'ASC' | 'DESC';
}
