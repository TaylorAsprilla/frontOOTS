import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslocoModule } from '@ngneat/transloco';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { PersonRef, TransferTimeline } from '../../../core/interfaces/transfer-history.interface';

/** Línea de tiempo cronológica de asignaciones de un caso o participante (solo lectura) */
@Component({
  selector: 'app-transfer-timeline',
  standalone: true,
  imports: [CommonModule, TranslocoModule, LocalizedDatePipe],
  styles: [
    `
      .tl {
        list-style: none;
        margin: 0;
        padding: 0 0 0 18px;
        border-left: 2px solid rgba(0, 0, 0, 0.12);
      }
      .tl > li {
        position: relative;
        padding: 0 0 18px 16px;
      }
      .tl > li::before {
        content: '';
        position: absolute;
        left: -26px;
        top: 4px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--bs-secondary, #6c757d);
        border: 2px solid #fff;
      }
      .tl > li.move-approved::before {
        background: var(--bs-success, #1abc9c);
      }
      .tl > li.move-pending::before {
        background: var(--bs-warning, #f7b84b);
      }
      .tl > li.move-rejected::before {
        background: var(--bs-danger, #f1556c);
      }
      .tl > li.initial::before {
        background: var(--bs-primary, #2f3e5c);
      }
    `,
  ],
  template: `
    @if (!timeline || timeline.events.length === 0) {
      <p class="text-muted mb-0">{{ 'transferHistory.timeline.empty' | transloco }}</p>
    } @else {
      <ol class="tl" data-testid="timeline">
        @for (event of timeline.events; track $index) {
          @if (event.kind === 'INITIAL') {
            <li class="initial">
              <div class="fw-semibold">{{ 'transferHistory.timeline.initial' | transloco }}</div>
              <small class="text-muted">{{ event.at | localizedDate: 'short' }}</small>
              <div>
                {{ 'transferHistory.timeline.case' | transloco }} {{ event.caseNumber || event.caseId }} ·
                {{ 'transferHistory.timeline.responsible' | transloco }}: {{ person(event.responsible) }}
              </div>
            </li>
          } @else {
            <li [class]="moveClass(event.status)">
              <div class="fw-semibold">
                {{ person(event.previousResponsible) }} → {{ person(event.newResponsible) }}
                <span class="badge ms-1" [ngClass]="badge(event.status)">
                  {{ 'transferHistory.status.' + event.status | transloco }}
                </span>
              </div>
              <small class="text-muted">{{ event.at | localizedDate: 'short' }}</small>
              @if (timeline.entityType === 'PARTICIPANT') {
                <div>{{ 'transferHistory.timeline.case' | transloco }} {{ event.caseNumber || event.caseId }}</div>
              }
              <div>{{ 'transferHistory.timeline.requestedBy' | transloco }}: {{ person(event.requestedBy) }}</div>
              @if (event.approvedBy) {
                <div>{{ 'transferHistory.timeline.approvedBy' | transloco }}: {{ person(event.approvedBy) }}</div>
              }
              @if (event.reason) {
                <div class="text-muted" style="white-space: pre-wrap">{{ event.reason }}</div>
              }
            </li>
          }
        }
      </ol>
    }
  `,
})
export class TransferTimelineComponent {
  @Input() timeline: TransferTimeline | null = null;

  person(p: PersonRef | null | undefined): string {
    return p?.name || '—';
  }

  moveClass(status: string): string {
    if (status === 'APPROVED') return 'move-approved';
    if (status === 'REJECTED') return 'move-rejected';
    return 'move-pending';
  }

  badge(status: string): string {
    if (status === 'APPROVED') return 'bg-success';
    if (status === 'REJECTED') return 'bg-danger';
    return 'bg-warning text-dark';
  }
}
