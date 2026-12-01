import { Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventClickArg, EventInput, EventSourceFuncArg } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { Subject, takeUntil } from 'rxjs';

import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { MyAppointment, MyWorkService, localDay } from '../../../core/services/my-work.service';
import { AppointmentModalComponent } from '../../../shared/components/appointment-modal/appointment-modal.component';

/** Colores de las citas: los mismos de "Mi día" */
export const APPOINTMENT_COLORS = { overdue: '#64748b', today: '#f7b84b', upcoming: '#4fc6e1' } as const;

/** Días hacia atrás y hacia adelante de la lista "Próximas citas" */
const LIST_PAST_DAYS = 30;
const LIST_NEXT_DAYS = 30;

type Level = 'overdue' | 'today' | 'upcoming';

/**
 * Agenda: citas de seguimiento de los casos abiertos del usuario. Las citas
 * se agendan aquí mismo (o desde "Mis casos" y "Mi día") y quedan guardadas
 * en el plan de seguimiento del caso.
 */
@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [CommonModule, RouterModule, FullCalendarModule, TranslocoModule, LocalizedDatePipe],
  styles: [
    `
      .agenda-badge-overdue {
        background: #64748b;
        color: #fff;
      }
      .agenda-item {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
        padding: 0.5rem 0.6rem;
        border: 0;
        border-left: 4px solid #4fc6e1;
        border-radius: 0.4rem;
        background: rgba(79, 198, 225, 0.12);
        text-align: left;
        color: inherit;
        cursor: pointer;
      }
      .agenda-item + .agenda-item {
        margin-top: 0.4rem;
      }
      .agenda-item.is-today {
        border-left-color: #f7b84b;
        background: rgba(247, 184, 75, 0.2);
      }
      .agenda-item.is-overdue {
        border-left-color: #64748b;
        background: rgba(100, 116, 139, 0.12);
      }
      .agenda-item-date {
        flex: 0 0 4.6rem;
        font-size: 0.78rem;
        font-weight: 700;
        line-height: 1.2;
      }
      .agenda-item-name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ],
  template: `
    <div class="container-fluid py-3">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div>
          <h4 class="mb-1"><i class="mdi mdi-calendar-month-outline me-2"></i>{{ 'agenda.title' | transloco }}</h4>
          <p class="text-muted mb-0">{{ 'agenda.description' | transloco }}</p>
        </div>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <span class="badge agenda-badge-overdue">{{ 'myDay.level.overdue' | transloco }}</span>
          <span class="badge bg-warning text-dark">{{ 'myDay.level.today' | transloco }}</span>
          <span class="badge bg-info text-white">{{ 'myDay.level.upcoming' | transloco }}</span>
          <button type="button" class="btn btn-primary ms-1" (click)="schedule()" data-testid="agenda-schedule">
            <i class="mdi mdi-calendar-plus me-1"></i>{{ 'appointment.title' | transloco }}
          </button>
        </div>
      </div>

      @if (loadError) {
        <div class="alert alert-warning" data-testid="agenda-error">{{ 'agenda.error' | transloco }}</div>
      }

      <div class="row g-3">
        <div class="col-xl-8">
          <div class="card mb-0">
            <div class="card-body">
              <full-calendar #calendar [options]="calendarOptions"></full-calendar>
            </div>
          </div>
        </div>

        <!-- Próximas citas: lista corta para ver de un vistazo lo que viene -->
        <div class="col-xl-4">
          <div class="card mb-0">
            <div class="card-body">
              <h5 class="header-title mb-3">{{ 'agenda.upcomingTitle' | transloco }}</h5>
              @if (listLoading) {
                <div class="text-center py-3"><span class="spinner-border spinner-border-sm"></span></div>
              } @else if (upcoming.length === 0) {
                <div class="text-center text-muted py-3" data-testid="agenda-empty">
                  <i class="mdi mdi-calendar-blank-outline fs-1 d-block"></i>
                  <p class="mb-2">{{ 'agenda.empty' | transloco }}</p>
                  <p class="small mb-3">{{ 'agenda.emptyHint' | transloco }}</p>
                  <button type="button" class="btn btn-sm btn-outline-primary" (click)="schedule()">
                    <i class="mdi mdi-calendar-plus me-1"></i>{{ 'appointment.title' | transloco }}
                  </button>
                </div>
              } @else {
                @for (item of upcoming; track item.id) {
                  <button
                    type="button"
                    class="agenda-item"
                    [class.is-today]="level(item) === 'today'"
                    [class.is-overdue]="level(item) === 'overdue'"
                    (click)="edit(item)"
                    data-testid="agenda-item"
                  >
                    <span class="agenda-item-date">
                      {{ asLocalDate(item.date) | localizedDate }}
                      @if (item.time) {
                        <span class="d-block fw-normal">{{ item.time }}</span>
                      }
                    </span>
                    <span class="agenda-item-name">
                      <strong>{{ item.participant.name }}</strong>
                      <small class="d-block text-muted">{{ item.caseNumber || '#' + item.caseId }} · {{ 'myDay.level.' + level(item) | transloco }}</small>
                    </span>
                    <i class="mdi mdi-pencil-outline text-muted"></i>
                  </button>
                }
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AgendaComponent implements OnInit, OnDestroy {
  private readonly myWork = inject(MyWorkService);
  private readonly modalService = inject(NgbModal);
  private readonly transloco = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  @ViewChild('calendar') calendar?: FullCalendarComponent;

  loadError = false;
  listLoading = false;
  /** Vencidas (más antigua primero), hoy y las siguientes */
  upcoming: MyAppointment[] = [];

  readonly calendarOptions: CalendarOptions = {
    plugins: [dayGridPlugin, listPlugin],
    // En pantallas pequeñas la lista se lee mejor que la cuadrícula
    initialView: typeof window !== 'undefined' && window.innerWidth < 768 ? 'listMonth' : 'dayGridMonth',
    headerToolbar: { left: 'prev,next today', center: 'title', right: 'dayGridMonth,listMonth' },
    locale: this.transloco.getActiveLang().startsWith('en') ? 'en' : esLocale,
    height: 'auto',
    dayMaxEvents: 3,
    displayEventTime: true,
    eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
    events: (info, success, failure) => this.loadEvents(info, success, failure),
    eventClick: (arg) => this.onEventClick(arg),
  };

  ngOnInit(): void {
    this.loadUpcoming();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Pide solo las citas del rango visible del calendario */
  loadEvents(info: Pick<EventSourceFuncArg, 'start' | 'end'>, success: (events: EventInput[]) => void, failure: (error: Error) => void): void {
    // `end` es exclusivo en FullCalendar
    const last = new Date(info.end.getTime() - 86_400_000);
    this.myWork
      .appointments(localDay(info.start), localDay(last))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (appointments) => {
          this.loadError = false;
          success(appointments.map((a) => this.toEvent(a)));
        },
        error: (error) => {
          this.loadError = true;
          failure(error instanceof Error ? error : new Error('No se pudo cargar la agenda'));
        },
      });
  }

  /** Lista lateral: citas vencidas recientes, de hoy y de los próximos días */
  loadUpcoming(): void {
    this.listLoading = true;
    const today = new Date();
    const shift = (days: number) => localDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + days));
    this.myWork
      .appointments(shift(-LIST_PAST_DAYS), shift(LIST_NEXT_DAYS))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (appointments) => {
          this.upcoming = appointments;
          this.listLoading = false;
        },
        error: () => {
          this.upcoming = [];
          this.listLoading = false;
          this.loadError = true;
        },
      });
  }

  level(appointment: Pick<MyAppointment, 'date'>): Level {
    const today = localDay();
    return appointment.date < today ? 'overdue' : appointment.date === today ? 'today' : 'upcoming';
  }

  /** Fecha YYYY-MM-DD como fecha local (evita el desfase de un día por zona horaria) */
  asLocalDate(day: string): Date {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  toEvent(appointment: MyAppointment): EventInput {
    const level = this.level(appointment);
    const color = APPOINTMENT_COLORS[level];
    return {
      id: String(appointment.id),
      title: `${appointment.participant.name} · ${appointment.caseNumber || '#' + appointment.caseId}`,
      start: appointment.time ? `${appointment.date}T${appointment.time}` : appointment.date,
      allDay: !appointment.time,
      backgroundColor: color,
      borderColor: color,
      textColor: level === 'today' ? '#343a40' : '#ffffff',
      extendedProps: { appointment },
    };
  }

  /** Agendar una cita nueva: se elige el caso en la ventana */
  schedule(): void {
    this.openModal();
  }

  /** Cambiar o quitar una cita existente (desde ahí también se abre el caso) */
  edit(appointment: MyAppointment): void {
    this.openModal(appointment);
  }

  onEventClick(arg: Pick<EventClickArg, 'event'>): void {
    const appointment = arg.event.extendedProps['appointment'] as MyAppointment | undefined;
    if (appointment) this.edit(appointment);
  }

  private openModal(appointment?: MyAppointment): void {
    const ref = this.modalService.open(AppointmentModalComponent, { backdrop: 'static' });
    if (appointment) {
      ref.componentInstance.caseId = appointment.caseId;
      ref.componentInstance.caseLabel = `${appointment.participant.name} · ${appointment.caseNumber || '#' + appointment.caseId}`;
      ref.componentInstance.date = appointment.date;
      ref.componentInstance.time = appointment.time;
    }
    ref.result.then(
      (changed) => {
        if (changed) this.refresh();
      },
      () => undefined,
    );
  }

  /** Tras agendar o cambiar una cita: se vuelve a pedir el calendario y la lista */
  refresh(): void {
    this.calendar?.getApi?.()?.refetchEvents();
    this.loadUpcoming();
  }
}
