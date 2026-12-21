import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useNotifications } from '../../context/NotificationContext';
import { useSession } from '../../context/SessionContext';
import { Bell, ArrowUpRight, X } from 'lucide-react';
import { SpringPress } from '../common/motion/SpringPress';
import { formatCourseTitle } from '../../api/grades';
import { formatRelativeTime } from '../../utils/notificationDiff';
import { useAnchoredPopover } from '../../hooks/useAnchoredPopover';

export const NotificationBell: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    removeNotification,
    clearAll,
    desktopSupported,
    desktopPermission,
    desktopNotificationsEnabled,
    requestDesktopNotifications,
    setDesktopNotificationsEnabled,
  } = useNotifications();
  const { openCourseAttendance, openCourseMarks } = useSession();

  const popoverPosition = useAnchoredPopover({
    isOpen,
    triggerRef: containerRef,
    popoverRef,
    preferredSide: 'bottom',
    align: 'end',
    offset: 10,
    margin: 12,
    estimatedWidth: 384,
    estimatedHeight: 320,
  });

  // Keep relative timestamps accurate while popover is open
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const interval = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Close when clicking outside (aware of portaled popover) or pressing Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target) ?? false;
      const inPopover = popoverRef.current?.contains(target) ?? false;
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleItemClick = (notif: typeof notifications[0]) => {
    markAsRead(notif.id);
    if (notif.type === 'marks') {
      openCourseMarks(notif.courseCode);
    } else {
      openCourseAttendance(notif.courseCode);
    }
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      {/* Bell Trigger Button */}
      <SpringPress
        onClick={() => setIsOpen((prev) => !prev)}
        scaleHover={1.05}
        scaleTap={0.94}
        className={`relative p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center border ${
          isOpen
            ? 'bg-black/10 dark:bg-white/10 border-black/15 dark:border-white/15 text-[#111111] dark:text-[#FAFAFA]'
            : 'bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 border-black/[0.04] dark:border-white/[0.04] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
        }`}
        title="View notifications & updates"
        aria-label="View notifications"
        aria-expanded={isOpen}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#121214]" />
        )}
      </SpringPress>

      {/* Viewport-aware Floating Notification Drawer Popover: 100% solid opaque, portaled */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                key="mobile-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                onClick={() => setIsOpen(false)}
                className="fixed inset-0 bg-black/20 z-40 sm:hidden"
              />
            )}
            {isOpen && popoverPosition && (
              <motion.div
                ref={popoverRef}
                key="notification-popover"
                initial={{ opacity: 0, y: popoverPosition.side === 'top' ? 8 : -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: popoverPosition.side === 'top' ? 8 : -8,
                  scale: 0.96,
                  transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] }
                }}
                transition={{ type: 'spring', damping: 25, stiffness: 360 }}
                style={{
                  left: popoverPosition.left,
                  top: popoverPosition.top,
                  bottom: popoverPosition.bottom,
                  maxHeight: popoverPosition.maxHeight,
                  maxWidth: popoverPosition.maxWidth,
                  transformOrigin: popoverPosition.transformOrigin,
                }}
                className="fixed w-[calc(100vw-24px)] sm:w-96 flex flex-col rounded-2xl bg-white dark:bg-[#18181B] border border-black/10 dark:border-white/10 shadow-2xl p-4 z-50 text-[#111111] dark:text-[#FAFAFA]"
              >
            {/* Popover Header (NO pills) */}
            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center space-x-2">
                <h3 className="text-xs font-bold lowercase tracking-tight">
                  updates & notifications
                </h3>
                {unreadCount > 0 && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 lowercase font-medium">
                    ({unreadCount} new)
                  </span>
                )}
              </div>
              <div className="flex items-center space-x-2">
                {desktopSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      if (desktopPermission === 'granted') {
                        setDesktopNotificationsEnabled?.(!desktopNotificationsEnabled);
                      } else {
                        requestDesktopNotifications?.();
                      }
                    }}
                    className={`hover:underline transition-colors cursor-pointer text-[11px] lowercase ${
                      desktopPermission === 'granted' && desktopNotificationsEnabled
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    {desktopPermission === 'denied'
                      ? 'alerts blocked'
                      : desktopPermission === 'granted' && desktopNotificationsEnabled
                        ? 'alerts on'
                        : 'enable alerts'}
                  </button>
                )}
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="hover:underline text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer text-[11px] lowercase"
                  >
                    read all
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    aria-label="Clear all notifications"
                    className="hover:underline text-[#71717A] dark:text-[#A1A1AA] hover:text-rose-500 transition-colors cursor-pointer text-[11px] lowercase"
                  >
                    clear all
                  </button>
                )}
              </div>
            </div>

            {/* Notification Items List */}
            <div className="divide-y divide-black/[0.04] dark:divide-white/[0.04] flex-1 min-h-0 max-h-80 overflow-y-auto my-1">
              {notifications.length === 0 ? (
                /* Empty state: NO circular bell badge icon */
                <div className="py-8 text-center space-y-1">
                  <div className="text-xs font-medium lowercase text-[#111111] dark:text-[#FAFAFA]">
                    all caught up
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    no new marks or attendance updates
                  </div>
                </div>
              ) : (
                notifications.map((notif) => {
                  return (
                    <div
                      key={notif.id}
                      onClick={() => handleItemClick(notif)}
                      className={`py-3 px-2 rounded-xl transition-colors cursor-pointer group ${
                        notif.read
                          ? 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03] opacity-75'
                          : 'bg-black/[0.02] dark:bg-white/[0.03] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {/* Course Code, Component Name, Timestamp & Dismiss Button */}
                      <div className="flex items-center space-x-1.5 text-xs mb-1">
                        <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">
                          {notif.courseCode}
                        </span>
                        {notif.componentName && (
                          <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase font-medium truncate">
                            • {notif.componentName}
                          </span>
                        )}
                        <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] ml-auto tabular-nums shrink-0">
                          {formatRelativeTime(notif.createdAt, notif.timestamp, nowMs)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeNotification(notif.id);
                          }}
                          aria-label={`Dismiss ${notif.courseCode} notification`}
                          title="Dismiss"
                          className="p-0.5 rounded-md text-[#71717A] dark:text-[#A1A1AA] hover:text-rose-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="text-xs font-semibold lowercase truncate text-[#111111] dark:text-[#FAFAFA]">
                        {formatCourseTitle(notif.courseTitle)}
                      </div>

                      <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] mt-0.5 lowercase line-clamp-2">
                        {notif.message}
                      </div>

                      <div className="flex items-center space-x-1 text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                        <span>{notif.type === 'marks' ? 'view marks' : 'view attendance'}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
