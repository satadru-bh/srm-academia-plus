import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppNotification, NotificationContextType } from '../types/notifications';
import { StudentUserResponse } from '../api/types';
import { useSession } from './SessionContext';
import { diffStudentSnapshots } from '../utils/notificationDiff';

const LEGACY_STORAGE_KEYS = ['srm_notifications_v1', 'srm_notifications_v2'];
const NOTIF_STORAGE_PREFIX = 'srm_notifications_v3:';
const BASELINE_STORAGE_PREFIX = 'srm_notif_baseline_v1:';
const DESKTOP_NOTIF_PREF_KEY = 'srm_desktop_notif_enabled_v1';
const MAX_NOTIFICATIONS = 50;

const getDesktopPermission = (): NotificationPermission | 'unsupported' => {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
};

const readDesktopPref = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DESKTOP_NOTIF_PREF_KEY) === 'true';
  } catch {
    return false;
  }
};

const syncAppBadge = (count: number): void => {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (count?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
    } else if (count === 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // ignore unsupported badge implementations
  }
};

const dispatchOsNotification = (notif: AppNotification, extraCount: number): void => {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const title = extraCount > 0
      ? `${notif.courseCode} (+${extraCount} more) • academia+`
      : `${notif.courseCode} • ${notif.title}`;
    new Notification(title, {
      body: notif.message,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: notif.dedupeKey || notif.id,
    });
  } catch {
    // ignore browser restrictions (e.g., mobile contexts requiring SW registration)
  }
};

const getUserKey = (user: StudentUserResponse | null): string => {
  const id = user?.profile?.regNo || user?.profile?.email || '';
  return id.trim().toLowerCase() || 'anonymous';
};

const readStoredNotifications = (storageKey: string): AppNotification[] => {
  if (typeof window === 'undefined') return [];
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === null) return [];
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is AppNotification =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          !item.id.startsWith('seed-notif-')
      );
    }
  } catch {
    // ignore corrupted storage
  }
  return [];
};

const writeStoredNotifications = (storageKey: string, items: AppNotification[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
};

const readBaselineSnapshot = (baselineKey: string): StudentUserResponse | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(baselineKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.attendance) && Array.isArray(parsed.marks)) {
      return parsed as StudentUserResponse;
    }
  } catch {
    // ignore corrupted baseline
  }
  return null;
};

const writeBaselineSnapshot = (baselineKey: string, snapshot: StudentUserResponse): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(baselineKey, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, attendanceTargetPercent, syncEvent } = useSession();
  const userKey = getUserKey(user);
  const storageKey = `${NOTIF_STORAGE_PREFIX}${userKey}`;
  const processedVersionRef = useRef<number>(0);

  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    readStoredNotifications(storageKey)
  );
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  const [desktopPermission, setDesktopPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getDesktopPermission()
  );
  const [desktopNotificationsEnabled, setDesktopNotificationsEnabledState] = useState<boolean>(() =>
    readDesktopPref()
  );
  const desktopSupported = desktopPermission !== 'unsupported';

  const setDesktopNotificationsEnabled = useCallback((enabled: boolean) => {
    setDesktopNotificationsEnabledState(enabled);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DESKTOP_NOTIF_PREF_KEY, String(enabled));
      } catch {
        // ignore
      }
    }
  }, []);

  const requestDesktopNotifications = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setDesktopPermission('unsupported');
      return 'unsupported';
    }
    try {
      const permission = await Notification.requestPermission();
      setDesktopPermission(permission);
      if (permission === 'granted') {
        setDesktopNotificationsEnabled(true);
      } else {
        setDesktopNotificationsEnabled(false);
      }
      return permission;
    } catch {
      return getDesktopPermission();
    }
  }, [setDesktopNotificationsEnabled]);

  // Purge legacy fake/seed storage keys once
  useEffect(() => {
    if (typeof window === 'undefined') return;
    LEGACY_STORAGE_KEYS.forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
  }, []);

  // Re-hydrate notifications cleanly when active user changes
  const activeStorageKeyRef = useRef<string>(storageKey);
  useEffect(() => {
    if (activeStorageKeyRef.current !== storageKey) {
      activeStorageKeyRef.current = storageKey;
      setNotifications(readStoredNotifications(storageKey));
      setActiveToast(null);
      processedVersionRef.current = 0;
    }
  }, [storageKey]);

  // Persist every change (including empty arrays) so clearing stays cleared on refresh
  useEffect(() => {
    writeStoredNotifications(storageKey, notifications);
  }, [notifications, storageKey]);

  // Auto-dismiss active toast after 6.5s
  useEffect(() => {
    if (!activeToast) return;
    const timer = setTimeout(() => {
      setActiveToast(null);
    }, 6500);
    return () => clearTimeout(timer);
  }, [activeToast]);

  const addNotification = useCallback(
    (payload: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
      const now = Date.now();
      const newNotif: AppNotification = {
        ...payload,
        id: `notif-${now}-${Math.random().toString(36).substring(2, 7)}`,
        timestamp: 'just now',
        createdAt: payload.createdAt ?? now,
        read: false,
      };

      setNotifications((prev) => [newNotif, ...prev].slice(0, MAX_NOTIFICATIONS));
      setActiveToast(newNotif);
    },
    []
  );

  const processSnapshotUpdate = useCallback(
    (snapshot: StudentUserResponse, source: 'login' | 'revalidate' | 'refresh') => {
      const key = getUserKey(snapshot);
      if (key === 'anonymous') return;

      const userNotifKey = `${NOTIF_STORAGE_PREFIX}${key}`;
      const userBaselineKey = `${BASELINE_STORAGE_PREFIX}${key}`;

      // Fresh login establishes baseline silently without spamming historical records
      if (source === 'login') {
        writeBaselineSnapshot(userBaselineKey, snapshot);
        return;
      }

      const baseline = readBaselineSnapshot(userBaselineKey);
      if (!baseline) {
        writeBaselineSnapshot(userBaselineKey, snapshot);
        return;
      }

      const drafts = diffStudentSnapshots(baseline, snapshot, attendanceTargetPercent);
      writeBaselineSnapshot(userBaselineKey, snapshot);

      if (drafts.length === 0) return;

      const now = Date.now();
      const existing = readStoredNotifications(userNotifKey);
      const existingDedupeKeys = new Set(
        existing.map((n) => n.dedupeKey).filter((k): k is string => Boolean(k))
      );

      const newItems: AppNotification[] = [];
      for (const draft of drafts) {
        if (draft.dedupeKey && existingDedupeKeys.has(draft.dedupeKey)) {
          continue;
        }
        newItems.push({
          ...draft,
          id: `notif-${now}-${Math.random().toString(36).substring(2, 7)}`,
          timestamp: 'just now',
          createdAt: now,
          read: false,
        });
      }

      if (newItems.length === 0) return;

      setNotifications((prev) => {
        const seen = new Set(
          prev.map((n) => n.dedupeKey).filter((k): k is string => Boolean(k))
        );
        const filtered = newItems.filter((n) => !n.dedupeKey || !seen.has(n.dedupeKey));
        if (filtered.length === 0) return prev;
        return [...filtered, ...prev].slice(0, MAX_NOTIFICATIONS);
      });
      setActiveToast(newItems[0]);

      if (desktopNotificationsEnabled && getDesktopPermission() === 'granted') {
        dispatchOsNotification(newItems[0], Math.max(0, newItems.length - 1));
      }
    },
    [attendanceTargetPercent, desktopNotificationsEnabled]
  );

  // React to live server sync events from SessionContext
  useEffect(() => {
    if (!syncEvent || syncEvent.version === processedVersionRef.current) return;
    processedVersionRef.current = syncEvent.version;
    processSnapshotUpdate(syncEvent.snapshot, syncEvent.source);
  }, [syncEvent, processSnapshotUpdate]);

  const markAsRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    setActiveToast((curr) => (curr?.id === id ? null : curr));
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
    setActiveToast(null);
    writeStoredNotifications(storageKey, []);
  }, [storageKey]);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    syncAppBadge(unreadCount);
  }, [unreadCount]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        activeToast,
        addNotification,
        markAsRead,
        markAllAsRead,
        removeNotification,
        clearAll,
        dismissToast,
        processSnapshotUpdate,
        desktopSupported,
        desktopPermission,
        desktopNotificationsEnabled,
        requestDesktopNotifications,
        setDesktopNotificationsEnabled,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
