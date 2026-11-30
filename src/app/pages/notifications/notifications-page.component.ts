import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoModule } from '@ngneat/transloco';
import {
  AppNotification,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_STYLE,
  NotificationCategory,
  NotificationPage,
  NotificationReadFilter,
} from '../../core/interfaces/notification.interface';
import { NotificationCenterService, isInternalUrl } from '../../core/services/notification-center.service';
import { formatRelativeTime } from '../../core/utils/relative-time';

const PAGE_SIZE = 15;

/** Historial de notificaciones: filtros por estado, categoría y fecha, con paginación en el servidor */
@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [FormsModule, TranslocoModule],
  templateUrl: './notifications-page.component.html',
})
export class NotificationsPageComponent implements OnInit {
  readonly center = inject(NotificationCenterService);
  private readonly router = inject(Router);

  readonly categories = NOTIFICATION_CATEGORIES;
  readonly statuses: NotificationReadFilter[] = ['all', 'unread', 'read'];

  status: NotificationReadFilter = 'all';
  type: NotificationCategory | '' = '';
  from = '';
  to = '';

  readonly page = signal<NotificationPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  currentPage = 1;

  ngOnInit(): void {
    this.load(1);
  }

  load(pageNumber: number): void {
    this.currentPage = pageNumber;
    this.loading.set(true);
    this.error.set(false);
    this.center
      .list({
        page: pageNumber,
        limit: PAGE_SIZE,
        status: this.status,
        type: this.type,
        // Rango por días completos (hora local)
        from: this.from ? new Date(`${this.from}T00:00:00`).toISOString() : undefined,
        to: this.to ? new Date(`${this.to}T23:59:59`).toISOString() : undefined,
      })
      .subscribe({
        next: (result) => {
          this.page.set(result);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }

  applyFilters(): void {
    this.load(1);
  }

  setStatus(status: NotificationReadFilter): void {
    this.status = status;
    this.load(1);
  }

  clearFilters(): void {
    this.status = 'all';
    this.type = '';
    this.from = '';
    this.to = '';
    this.load(1);
  }

  style(item: AppNotification): { icon: string; color: string } {
    return NOTIFICATION_STYLE[item.type] ?? { icon: 'mdi mdi-bell-outline', color: 'secondary' };
  }

  relative(date: string): string {
    return formatRelativeTime(date);
  }

  markRead(item: AppNotification): void {
    this.center.markAsRead(item.id).subscribe(() => this.load(this.currentPage));
  }

  markAll(): void {
    this.center.markAllAsRead().subscribe(() => this.load(1));
  }

  hide(item: AppNotification): void {
    this.center.dismiss(item.id).subscribe(() => {
      const remaining = (this.page()?.items.length ?? 1) - 1;
      this.load(remaining === 0 && this.currentPage > 1 ? this.currentPage - 1 : this.currentPage);
    });
  }

  open(item: AppNotification): void {
    if (!item.isRead) this.center.markAsRead(item.id).subscribe();
    if (isInternalUrl(item.actionUrl)) void this.router.navigateByUrl(item.actionUrl);
  }
}
