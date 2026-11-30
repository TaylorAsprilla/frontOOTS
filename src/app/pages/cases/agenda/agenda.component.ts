import { Component, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventClickArg, EventInput, EventSourceFuncArg } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import { TranslocoModule, TranslocoService } from '@ngneat/transloco';
import { Subject, takeUntil } from 'rxjs';

import { MyAppointment, MyWorkService, localDay } from '../../../core/services/my-work.service';

/**
 * Agenda: citas de seguimiento de los casos abiertos del usuario (las mismas
 * que se registran en el plan de seguimiento del caso). Solo lectura; al
 * elegir una cita se abre su caso.
 */
@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [CommonModule, RouterModule, FullCalendarModule, TranslocoModule],
  template: `
    <div class="container-fluid py-3">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div>
          <h4 class="mb-1"><i class="mdi mdi-calendar-month-outline me-2"></i>{{ 'agenda.title' | transloco }}</h4>
          <p class="text-muted mb-0">{{ 'agenda.description' | transloco }}</p>
        </div>
        <div class="small">
          <span class="badge bg-danger text-white me-1">{{ 'myDay.level.overdue' | transloco }}</span>
          <span class="badge bg-warning text-dark me-1">{{ 'myDay.level.today' | transloco }}</span>
          <span class="badge bg-info text-white">{{ 'myDay.level.upcoming' | transloco }}</span>
        </div>
      </div>

      @if (loadError) {
        <div class="alert alert-warning" data-testid="agenda-error">{{ 'agenda.error' | transloco }}</div>
      }

      <div class="card">
        <div class="card-body">
          <full-calendar [options]="calendarOptions"></full-calendar>
        </div>
      </div>
    </div>
  `,
})
export class AgendaComponent implements OnDestroy {
  private readonly myWork = inject(MyWorkService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();

  loadError = false;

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
    eventClick: (arg) => this.openCase(arg),
  };

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Pide solo las citas del rango visible */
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

  toEvent(appointment: MyAppointment): EventInput {
    const today = localDay();
    const color = appointment.date < today ? '#f1556c' : appointment.date === today ? '#f7b84b' : '#4fc6e1';
    return {
      id: String(appointment.id),
      title: `${appointment.participant.name} · ${appointment.caseNumber || '#' + appointment.caseId}`,
      start: appointment.time ? `${appointment.date}T${appointment.time}` : appointment.date,
      allDay: !appointment.time,
      backgroundColor: color,
      borderColor: color,
      textColor: appointment.date === today ? '#343a40' : '#ffffff',
      extendedProps: { caseId: appointment.caseId },
    };
  }

  openCase(arg: Pick<EventClickArg, 'event'>): void {
    const caseId = arg.event.extendedProps['caseId'];
    if (caseId) void this.router.navigate(['/cases/detail', caseId]);
  }
}
