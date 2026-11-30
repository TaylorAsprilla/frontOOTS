import { Component, OnDestroy, OnInit, computed, effect, inject, untracked } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslocoModule } from '@ngneat/transloco';
import { AppNotification, NOTIFICATION_STYLE } from '../../../core/interfaces/notification.interface';
import { NotificationCenterService, isInternalUrl } from '../../../core/services/notification-center.service';
import { formatRelativeTime } from '../../../core/utils/relative-time';

/** Campana del encabezado: contador de no leídas y panel con las más recientes */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [NgbDropdownModule, RouterModule, TranslocoModule],
  styles: [
    `
      .bell-panel {
        width: 380px;
        max-width: calc(100vw - 16px);
      }
      .bell-list {
        max-height: 380px;
        overflow-y: auto;
      }
      .bell-item {
        display: flex;
        gap: 12px;
        width: 100%;
        padding: 10px 16px;
        border: 0;
        border-bottom: 1px solid rgba(0, 0, 0, 0.06);
        background: transparent;
        text-align: left;
        cursor: pointer;
      }
      .bell-item:hover {
        background: rgba(0, 0, 0, 0.04);
      }
      .bell-item.unread {
        background: rgba(47, 62, 92, 0.07);
      }
      .bell-icon {
        flex: 0 0 36px;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 18px;
      }
      .bell-title {
        font-size: 0.85rem;
        line-height: 1.25;
      }
      .bell-msg {
        font-size: 0.78rem;
        line-height: 1.3;
        white-space: normal;
        color: #6c757d;
      }
      .bell-dot {
        flex: 0 0 8px;
        width: 8px;
        height: 8px;
        margin-top: 6px;
        border-radius: 50%;
        background: var(--bs-primary, #2f3e5c);
      }
      @media (max-width: 575.98px) {
        .bell-panel {
          position: fixed !important;
          top: 70px !important;
          left: 8px !important;
          right: 8px !important;
          width: auto;
          transform: none !important;
        }
      }
    `,
  ],
  template: `
    <div ngbDropdown class="d-inline-block" placement="bottom-end" (openChange)="onToggle($event)" #drop="ngbDropdown">
      <a
        ngbDropdownToggle
        class="nav-link waves-effect waves-light position-relative"
        href="javascript:void(0)"
        role="button"
        [attr.aria-label]="'notificationCenter.title' | transloco"
        id="notificationBell"
      >
        <i class="fe-bell noti-icon"></i>
        @if (center.unreadCount() > 0) {
          <span class="badge bg-danger rounded-pill noti-icon-badge" data-testid="bell-badge">{{ badge() }}</span>
        }
      </a>

      <div ngbDropdownMenu class="dropdown-menu-end dropdown-lg p-0 bell-panel" aria-labelledby="notificationBell">
        <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
          <div>
            <h6 class="m-0">{{ 'notificationCenter.title' | transloco }}</h6>
            <small class="text-muted" data-testid="bell-unread-label">
              {{ 'notificationCenter.unreadCount' | transloco: { count: center.unreadCount() } }}
            </small>
          </div>
          @if (center.unreadCount() > 0) {
            <button type="button" class="btn btn-link btn-sm p-0" (click)="markAll()" data-testid="bell-mark-all">
              {{ 'notificationCenter.markAllRead' | transloco }}
            </button>
          }
        </div>

        <div class="bell-list">
          @if (center.loadingRecent() && center.recent().length === 0) {
            <div class="text-center text-muted py-4" data-testid="bell-loading">
              <span class="spinner-border spinner-border-sm me-2"></span>{{ 'notificationCenter.loading' | transloco }}
            </div>
          } @else if (center.connectionError() && center.recent().length === 0) {
            <div class="text-center py-4 px-3" data-testid="bell-error">
              <p class="text-muted mb-2">{{ 'notificationCenter.error' | transloco }}</p>
              <button type="button" class="btn btn-sm btn-outline-primary" (click)="center.loadRecent()">
                {{ 'notificationCenter.retry' | transloco }}
              </button>
            </div>
          } @else if (center.recent().length === 0) {
            <div class="text-center text-muted py-4" data-testid="bell-empty">
              <i class="mdi mdi-bell-check-outline fs-2 d-block"></i>
              {{ 'notificationCenter.empty' | transloco }}
            </div>
          } @else {
            @for (item of center.recent(); track item.id) {
              <button type="button" class="bell-item" [class.unread]="!item.isRead" (click)="open(item, drop)" data-testid="bell-item">
                <span class="bell-icon bg-{{ style(item).color }}"><i [class]="style(item).icon"></i></span>
                <span class="flex-grow-1">
                  <span class="d-block bell-title" [class.fw-bold]="!item.isRead">{{ item.title }}</span>
                  <span class="d-block bell-msg">{{ item.message }}</span>
                  <small class="text-muted">{{ relative(item.createdAt) }}</small>
                </span>
                @if (!item.isRead) {
                  <span class="bell-dot" [attr.aria-label]="'notificationCenter.unread' | transloco"></span>
                }
              </button>
            }
          }
        </div>

        <a
          [routerLink]="['/notifications']"
          class="dropdown-item text-center text-primary py-2"
          (click)="drop.close()"
          data-testid="bell-view-all"
        >
          {{ 'notificationCenter.viewAll' | transloco }} <i class="fe-arrow-right"></i>
        </a>
      </div>
    </div>
  `,
})
export class NotificationBellComponent implements OnInit, OnDestroy {
  readonly center = inject(NotificationCenterService);
  private readonly router = inject(Router);
  private panelOpen = false;

  readonly badge = computed(() => (this.center.unreadCount() > 99 ? '99+' : String(this.center.unreadCount())));

  constructor() {
    // Si llega algo nuevo mientras el panel está abierto, se refresca la lista
    effect(() => {
      this.center.arrivals();
      if (untracked(() => this.panelOpen)) untracked(() => this.center.loadRecent());
    });
  }

  ngOnInit(): void {
    this.center.start();
  }

  ngOnDestroy(): void {
    this.center.stop();
  }

  onToggle(open: boolean): void {
    this.panelOpen = open;
    if (open) this.center.loadRecent();
  }

  style(item: AppNotification): { icon: string; color: string } {
    return NOTIFICATION_STYLE[item.type] ?? { icon: 'mdi mdi-bell-outline', color: 'secondary' };
  }

  relative(date: string): string {
    return formatRelativeTime(date);
  }

  markAll(): void {
    this.center.markAllAsRead().subscribe();
  }

  /** Marca como leída y abre el registro; el destino vuelve a validar los permisos del usuario */
  open(item: AppNotification, drop: { close: () => void }): void {
    if (!item.isRead) this.center.markAsRead(item.id).subscribe();
    drop.close();
    if (isInternalUrl(item.actionUrl)) void this.router.navigateByUrl(item.actionUrl);
  }
}
