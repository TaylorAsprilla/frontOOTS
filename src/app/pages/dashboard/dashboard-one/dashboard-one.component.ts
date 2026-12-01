import { Component, Injectable, OnInit, inject, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbDatepickerModule, NgbDropdownModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule } from '@ngneat/transloco';
import { NgApexchartsModule } from 'ng-apexcharts';
import { LocalizedDatePipe } from 'src/app/core/pipes/localized-date.pipe';
import { StatisticsCardComponent } from 'src/app/shared/widget/statistics-card/statistics-card.component';
import { NgbCalendar, NgbDateParserFormatter, NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { StatisticsCard1 } from 'src/app/shared/widget/statistics-card/statistics-card.model';
import { ChartOptions } from '../../charts/apex/apex-chart.model';
import { RevenueHistory, UserBalance } from './dashboard-one.model';
import { REVENUEHISTORYDATA, USERBALANCEDATA } from './data';
import { MyAppointment, MyDay, MyStats, MyWorkService, localDay } from 'src/app/core/services/my-work.service';
import { QuickNoteModalComponent } from 'src/app/shared/components/quick-note-modal/quick-note-modal.component';
import { AppointmentModalComponent } from 'src/app/shared/components/appointment-modal/appointment-modal.component';
import { Subject, takeUntil } from 'rxjs';

/**
 * This Service handles how the date is rendered and parsed from keyboard i.e. in the bound input field.
 */
@Injectable()
export class CustomDateParserFormatter extends NgbDateParserFormatter {
  readonly month_list = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];
  readonly DELIMITER = ' ';

  parse(value: string): NgbDateStruct | null {
    if (value) {
      let date = value.split(this.DELIMITER);
      return {
        day: parseInt(date[1], 10),
        month: this.month_list.indexOf(date[0]),
        year: parseInt(date[2], 10),
      };
    }
    return null;
  }

  format(date: NgbDateStruct | null): string {
    return date ? this.month_list[date.month - 1] + this.DELIMITER + date.year : '';
  }
}

@Component({
  selector: 'app-dashboard-one',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NgbDatepickerModule,
    NgbDropdownModule,
    NgApexchartsModule,
    StatisticsCardComponent,
    TranslocoModule,
    LocalizedDatePipe,
  ],
  templateUrl: './dashboard-one.component.html',
  styleUrls: ['./dashboard-one.component.scss'],
  providers: [{ provide: NgbDateParserFormatter, useClass: CustomDateParserFormatter }],
})
export class DashboardOneComponent implements OnInit, OnDestroy {
  private readonly myWork = inject(MyWorkService);
  private readonly modalService = inject(NgbModal);
  private readonly calendar = inject(NgbCalendar);
  private readonly destroy$ = new Subject<void>();

  statisticsCardData: StatisticsCard1[] = [];
  salesAnalyticsChart!: Partial<ChartOptions>;
  casesByStatusChart!: Partial<ChartOptions>;
  caseStatusSummary: Array<{ label: string; count: number; percentage: number; color: string }> = [];
  userBalanceData: UserBalance[] = [];
  revenueHistoryData: RevenueHistory[] = [];
  totalParticipants: number = 0;
  totalCases: number = 0;
  openCases: number = 0;
  closedCases: number = 0;
  pendingFollowUps: number = 0;
  recentCases: any[] = [];
  casesByMonth: { [key: string]: number } = {};
  closedCasesByMonth: { [key: string]: number } = {};
  currentYear: number = new Date().getFullYear();
  isFiltered: boolean = false;

  date!: NgbDateStruct;

  /** Mi día: citas, casos inactivos e informes de transferencia por elaborar */
  myDay: MyDay | null = null;
  myDayLoading = false;
  myDayError = false;
  /** Calendario de "Mi día": un cuadro por día, de hoy en adelante */
  myDayWeek: { date: string; isToday: boolean; appointments: MyAppointment[] }[] = [];
  /** Citas con fecha anterior a hoy en casos abiertos */
  overdueAppointments: MyAppointment[] = [];

  ngOnInit(): void {
    this.date = this.calendar.getToday();
    this.initChart();
    this.updateCasesByStatusChart(); // Initialize with zeros
    this._fetchUserBalanceData();
    this._fetchRevenueHistoryData();
    this.loadDashboardData();
    this.loadMyDay();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Carga las cifras del panel. El servidor las calcula (sin traer los
   * listados) y decide el alcance: mis casos o, para ADMIN_COUNTRY, su país.
   */
  loadDashboardData(filter: { year?: number; month?: number } = {}): void {
    this.myWork
      .stats(filter)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (stats) => this.applyServerStats(stats),
        error: () => {
          // Sin datos: se muestran las tarjetas en cero
          this._updateStatisticsCards();
        },
      });
  }

  private applyServerStats(stats: MyStats): void {
    this.totalParticipants = stats.totalParticipants;
    this.totalCases = stats.totalCases;
    this.openCases = stats.openCases;
    this.closedCases = stats.closedCases;
    this.pendingFollowUps = stats.pendingFollowUps;
    this.recentCases = stats.recentCases;

    const year = new Date().getFullYear();
    this.casesByMonth = {};
    this.closedCasesByMonth = {};
    for (let month = 1; month <= 12; month++) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      this.casesByMonth[key] = 0;
      this.closedCasesByMonth[key] = 0;
    }
    for (const row of stats.byMonth) {
      if (!(row.month in this.casesByMonth)) continue;
      this.casesByMonth[row.month] = row.created;
      this.closedCasesByMonth[row.month] = row.closed;
    }

    this._updateStatisticsCards();
  }

  /** Limita las cifras a lo creado en el mes elegido en el calendario */
  applyDateFilter(): void {
    if (!this.date) return;
    this.isFiltered = true;
    this.loadDashboardData({ year: this.date.year, month: this.date.month });
  }

  /** Quita el filtro de mes */
  resetDateFilter(): void {
    this.date = this.calendar.getToday();
    this.isFiltered = false;
    this.loadDashboardData();
  }

  loadMyDay(): void {
    this.myDayLoading = true;
    this.myDayError = false;
    this.myWork
      .day()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (day) => {
          this.myDay = day;
          this.buildMyDayWeek(day);
          this.myDayLoading = false;
        },
        error: () => {
          this.myDay = null;
          this.myDayWeek = [];
          this.overdueAppointments = [];
          this.myDayLoading = false;
          this.myDayError = true;
        },
      });
  }

  /** Reparte las citas en un cuadro por día (hoy y los días siguientes) y separa las vencidas */
  private buildMyDayWeek(day: MyDay): void {
    const start = this.asLocalDate(day.today);
    this.myDayWeek = Array.from({ length: day.upcomingDays }, (_, index) => {
      const date = localDay(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
      return {
        date,
        isToday: index === 0,
        appointments: day.appointments.filter((a) => a.date === date),
      };
    });
    this.overdueAppointments = day.appointments.filter((a) => a.overdue);
  }

  /** 'overdue' | 'today' | 'upcoming' según la fecha local de la cita */
  appointmentLevel(appointment: MyAppointment): 'overdue' | 'today' | 'upcoming' {
    if (appointment.overdue) return 'overdue';
    return appointment.date === this.myDay?.today ? 'today' : 'upcoming';
  }

  /** Fecha YYYY-MM-DD como fecha local (evita el desfase de un día por zona horaria) */
  asLocalDate(day: string): Date {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  get myDayIsEmpty(): boolean {
    const day = this.myDay;
    return !!day && day.appointments.length === 0 && day.inactiveCases.length === 0 && day.pendingTransferReports === 0;
  }

  /** Etiqueta de una cita en el calendario: hora (si tiene) y participante */
  appointmentLabel(appointment: MyAppointment): string {
    return `${appointment.participant.name} · ${appointment.caseNumber || '#' + appointment.caseId}`;
  }

  /** Agendar una cita (o cambiar la de una cita ya mostrada) desde "Mi día" */
  openAppointment(item?: MyAppointment): void {
    const ref = this.modalService.open(AppointmentModalComponent, { backdrop: 'static' });
    if (item) {
      ref.componentInstance.caseId = item.caseId;
      ref.componentInstance.caseLabel = this.appointmentLabel(item);
      ref.componentInstance.date = item.date;
      ref.componentInstance.time = item.time;
    }
    ref.result.then(
      (changed) => {
        if (changed) {
          this.loadMyDay();
          this.loadDashboardData();
        }
      },
      () => undefined,
    );
  }

  /** Nota de progreso rápida desde "Mi día" */
  openQuickNote(item: { caseId: number; caseNumber: string | null; participant: { name: string } }): void {
    const ref = this.modalService.open(QuickNoteModalComponent, { size: 'lg', backdrop: 'static' });
    ref.componentInstance.caseId = item.caseId;
    ref.componentInstance.caseLabel = `${item.caseNumber || '#' + item.caseId} · ${item.participant.name}`;
    ref.result.then(
      (saved) => {
        if (saved) this.loadMyDay();
      },
      () => undefined,
    );
  }

  /**
   * Update all statistics cards with real data
   */
  _updateStatisticsCards(): void {
    // Create/Update statistics cards with real data from APIs
    this.statisticsCardData = [
      {
        id: 1,
        variant: 'primary',
        description: 'dashboard.stats.participants',
        icon: 'fe-heart',
        stats: this.totalParticipants,
        options: {
          prefix: '',
          duration: 2,
        },
      },
      {
        id: 2,
        variant: 'success',
        description: 'dashboard.stats.openCases',
        icon: 'fe-user',
        stats: this.openCases,
        options: {
          duration: 2,
        },
      },
      {
        id: 3,
        variant: 'info',
        description: 'dashboard.stats.closedCases',
        icon: 'fe-bar-chart-line',
        stats: this.closedCases,
        options: {
          duration: 2,
        },
      },
      {
        id: 4,
        variant: 'warning',
        description: 'dashboard.stats.followUps',
        icon: 'fe-eye',
        stats: this.pendingFollowUps,
        options: {
          duration: 2,
        },
      },
    ];

    // Update sales analytics chart
    this.updateSalesAnalyticsChart();

    // Update cases-by-status donut chart
    this.updateCasesByStatusChart();
  }

  /**
   * Update sales analytics chart with real data
   */
  updateSalesAnalyticsChart(): void {
    const currentYear = new Date().getFullYear();
    const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
    const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    // Prepare data for chart
    const totalCasesData: number[] = [];
    const closedCasesData: number[] = [];

    months.forEach((month) => {
      const key = `${currentYear}-${month}`;
      totalCasesData.push(this.casesByMonth[key] || 0);
      closedCasesData.push(this.closedCasesByMonth[key] || 0);
    });

    // Update chart series
    this.salesAnalyticsChart.series = [
      {
        name: 'Total de Casos',
        type: 'column',
        data: totalCasesData,
      },
      {
        name: 'Casos Cerrados',
        type: 'line',
        data: closedCasesData,
      },
    ];

    // Labels remain the same (already set in initialization)
    this.salesAnalyticsChart.labels = monthNames;
  }

  get averageCasesPerParticipant(): number | null {
    return this.totalParticipants > 0 ? this.totalCases / this.totalParticipants : null;
  }

  /**
   * Load participants count for the current user
   * @deprecated Use loadDashboardData instead
   */
  loadParticipantsCount(): void {
    this.loadDashboardData();
  }

  /**
   * Update participants statistics card with real data
   * @deprecated Use _updateStatisticsCards instead
   */
  _updateParticipantsCard(): void {
    const participantsCard = this.statisticsCardData.find((card) => card.id === 1);
    if (participantsCard) {
      participantsCard.stats = this.totalParticipants;
    }
  }

  /**
   * Get status badge class for cases
   */
  getCaseStatusClass(status: string): string {
    switch (status) {
      case 'in_progress':
      case 'active':
      case 'open':
        return 'badge bg-soft-warning text-warning';
      case 'closed':
        return 'badge bg-soft-success text-success';
      case 'transferred':
        return 'badge bg-soft-info text-info';
      case 'suspended':
        return 'badge bg-soft-danger text-danger';
      default:
        return 'badge bg-soft-secondary text-secondary';
    }
  }

  /**
   * Get status label in Spanish
   */
  getCaseStatusLabel(status: string): string {
    switch (status) {
      case 'in_progress':
        return 'En Progreso';
      case 'active':
        return 'Activo';
      case 'open':
        return 'Abierto';
      case 'closed':
        return 'Cerrado';
      case 'transferred':
        return 'Transferido';
      case 'suspended':
        return 'Suspendido';
      default:
        return 'Desconocido';
    }
  }

  /**
   * Update cases-by-status donut chart with real data
   */
  updateCasesByStatusChart(): void {
    const openCount = this.openCases;
    const closedCount = this.closedCases;
    const otherCount = this.totalCases - openCount - closedCount;

    this.caseStatusSummary = [
      { label: 'dashboard.charts.openInProgress', count: openCount, color: '#1abc9c' },
      { label: 'dashboard.charts.closedCases', count: closedCount, color: '#4a81d4' },
      { label: 'dashboard.charts.otherCases', count: Math.max(otherCount, 0), color: '#f7b731' },
    ].map((item) => ({
      ...item,
      percentage: this.totalCases > 0 ? Math.round(item.count / this.totalCases * 100) : 0,
    }));

    this.casesByStatusChart = {
      series: [openCount, closedCount, otherCount > 0 ? otherCount : 0],
      chart: {
        height: 280,
        type: 'donut',
      },
      labels: ['Abiertos / En Progreso', 'Cerrados', 'Otros'],
      colors: ['#1abc9c', '#4a81d4', '#f7b731'],
      legend: {
        show: false,
      },
      dataLabels: {
        enabled: true,
        formatter: (val: number) => `${Math.round(val)}%`,
        dropShadow: { enabled: false },
      },
      plotOptions: {
        pie: {
          donut: {
            size: '72%',
          },
        },
      },
      responsive: [
        {
          breakpoint: 600,
          options: {
            chart: { height: 280 },
            legend: { show: false },
          },
        },
      ],
    };
  }

  /**
   * initialize charts
   */
  initChart(): void {
    this.salesAnalyticsChart = {
      series: [
        {
          name: 'Total de Casos',
          type: 'column',
          data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        },
        {
          name: 'Casos Cerrados',
          type: 'line',
          data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        },
      ],
      chart: {
        height: 378,
        type: 'line',
        offsetY: 10,
        toolbar: {
          show: false,
        },
      },
      stroke: {
        width: [2, 3],
      },
      plotOptions: {
        bar: {
          columnWidth: '50%',
        },
      },
      colors: ['#1abc9c', '#4a81d4'],
      dataLabels: {
        enabled: true,
        enabledOnSeries: [1],
      },
      labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
      xaxis: {
        type: 'category',
      },
      legend: {
        offsetY: 7,
      },
      grid: {
        padding: {
          bottom: 20,
        },
      },
      fill: {
        type: 'gradient',
        gradient: {
          shade: 'light',
          type: 'horizontal',
          shadeIntensity: 0.25,
          gradientToColors: undefined,
          inverseColors: true,
          opacityFrom: 0.75,
          opacityTo: 0.75,
          stops: [0, 0, 0],
        },
      },
      yaxis: [
        {
          title: {
            text: 'Total de Casos',
          },
        },
        {
          opposite: true,
          title: {
            text: 'Casos Cerrados',
          },
        },
      ],
    };
  }

  /**
   * fetch users balance data
   */
  _fetchUserBalanceData(): void {
    this.userBalanceData = USERBALANCEDATA;
  }

  _fetchRevenueHistoryData(): void {
    this.revenueHistoryData = REVENUEHISTORYDATA;
  }
}
