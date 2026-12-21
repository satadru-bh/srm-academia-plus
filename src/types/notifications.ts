import { StudentUserResponse } from '../api/types';

export type NotificationType = 'marks' | 'attendance';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  courseCode: string;
  courseTitle: string;
  // Specific evaluation/test component name (e.g. "ft-ii", "llj-i")
  componentName?: string;
  score?: number;
  maxScore?: number;
  previousScore?: number;
  // For attendance:
  hoursConducted?: number;
  hoursPresent?: number;
  attendancePercent?: number;
  previousPercent?: number;
  changeType?: 'increase' | 'decrease' | 'warning';
  message: string;
  timestamp: string;
  createdAt?: number;
  dedupeKey?: string;
  read: boolean;
}

export interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  activeToast: AppNotification | null;
  addNotification: (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;
  dismissToast: () => void;
  processSnapshotUpdate?: (snapshot: StudentUserResponse, source: 'login' | 'revalidate' | 'refresh') => void;
  desktopSupported?: boolean;
  desktopPermission?: NotificationPermission | 'unsupported';
  desktopNotificationsEnabled?: boolean;
  requestDesktopNotifications?: () => Promise<NotificationPermission | 'unsupported'>;
  setDesktopNotificationsEnabled?: (enabled: boolean) => void;
}
