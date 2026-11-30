export type NotificationCategory = 'CASE' | 'TRANSFER' | 'DOCUMENT' | 'DISCUSSION' | 'SUPERVISION';

export type NotificationReadFilter = 'all' | 'unread' | 'read';

export interface AppNotification {
  id: number;
  type: NotificationCategory | string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: number | null;
  /** Ruta interna de Angular; el destino vuelve a validar los permisos */
  actionUrl?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: AppNotification[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface NotificationQuery {
  page?: number;
  limit?: number;
  status?: NotificationReadFilter;
  type?: NotificationCategory | '';
  from?: string;
  to?: string;
}

export const NOTIFICATION_CATEGORIES: NotificationCategory[] = ['CASE', 'TRANSFER', 'DOCUMENT', 'DISCUSSION', 'SUPERVISION'];

/** Ícono (Material Design Icons) y color de Bootstrap por categoría */
export const NOTIFICATION_STYLE: Record<string, { icon: string; color: string }> = {
  CASE: { icon: 'mdi mdi-folder-account', color: 'primary' },
  TRANSFER: { icon: 'mdi mdi-swap-horizontal', color: 'warning' },
  DOCUMENT: { icon: 'mdi mdi-file-document-outline', color: 'info' },
  DISCUSSION: { icon: 'mdi mdi-forum-outline', color: 'success' },
  SUPERVISION: { icon: 'mdi mdi-clipboard-check-outline', color: 'secondary' },
};
