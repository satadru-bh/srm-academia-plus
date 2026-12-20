import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useSession, THEME_DETAILS } from '../../context/SessionContext';
import { GlidingTabGroup, GlidingTabItem } from '../common/motion/GlidingTabPill';
import { useAnchoredPopover } from '../../hooks/useAnchoredPopover';
import {
  LayoutGrid,
  CheckCircle,
  Award,
  CalendarDays,
  CalendarRange,
  Calendar,
  User,
  RefreshCw,
  MoreHorizontal,
  BookOpen,
  Users
} from 'lucide-react';

interface FloatingDockProps {
  activeTab: 'overview' | 'attendance' | 'timetable' | 'marks' | 'calendar' | 'exam-timetable' | 'profile' | 'notes' | 'faculty';
  setActiveTab: (tab: 'overview' | 'attendance' | 'timetable' | 'marks' | 'calendar' | 'exam-timetable' | 'profile' | 'notes' | 'faculty') => void;
}

const popoverVariants: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1],
      staggerChildren: 0.04,
      delayChildren: 0.03,
    },
  },
  exit: {
    opacity: 0,
    y: 10,
    scale: 0.96,
    transition: { duration: 0.15 },
  },
};

const mobilePopoverVariants: Variants = {
  hidden: { opacity: 0, y: 12, x: '-50%', scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    x: '-50%',
    scale: 1,
    transition: {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1],
      staggerChildren: 0.04,
      delayChildren: 0.03,
    },
  },
  exit: {
    opacity: 0,
    y: 12,
    x: '-50%',
    scale: 0.95,
    transition: { duration: 0.15 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 400,
      damping: 25,
    },
  },
};

export const FloatingDock: React.FC<FloatingDockProps> = ({ activeTab, setActiveTab }) => {
  const { theme, cycleTheme, isSyncing, refreshData } = useSession();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const desktopPopoverPosition = useAnchoredPopover({
    isOpen: isMenuOpen && !isMobile,
    triggerRef: moreButtonRef,
    popoverRef,
    preferredSide: 'top',
    align: 'center',
    offset: 14,
    margin: 16,
    estimatedWidth: 320,
    estimatedHeight: 340,
  });

  // Responsive mobile viewport listener
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close menu on outside click/touch or Escape (aware of portaled popover)
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      const inDock = menuRef.current?.contains(target) ?? false;
      const inPopover = popoverRef.current?.contains(target) ?? false;
      if (!inDock && !inPopover) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  // Primary 4 everyday tabs in the dock
  const primaryTabs = [
    { id: 'overview' as const, label: 'at a glance', icon: LayoutGrid },
    { id: 'attendance' as const, label: 'attendance', icon: CheckCircle },
    { id: 'timetable' as const, label: 'timetable', icon: CalendarDays },
    { id: 'marks' as const, label: 'marks', icon: Award },
  ];

  // Secondary items in the "more" menu
  const secondaryTabs = [
    { id: 'notes' as const, label: 'notes & pyqs', desc: 'unit-wise notes, slide decks & previous papers', icon: BookOpen },
    { id: 'faculty' as const, label: 'faculty finder', desc: 'cabins, contacts & advisors in tp & ub', icon: Users },
    { id: 'exam-timetable' as const, label: 'exam timetable', desc: 'semester 3 end semester dates & hall ticket', icon: CalendarRange },
    { id: 'calendar' as const, label: 'academic calendar', desc: '2026 day orders, holidays & milestones', icon: Calendar },
    { id: 'profile' as const, label: 'profile & portals', desc: 'academia & student portal authentication', icon: User },
  ];

  const isSecondaryActive = secondaryTabs.some(t => t.id === activeTab);
  const dockActiveKey = isSecondaryActive || isMenuOpen ? 'more' : activeTab;
  const activeThemeInfo = THEME_DETAILS[theme] || THEME_DETAILS['light'];

  const renderMenuContent = () => (
    <>
      <div className="px-3 py-1.5 text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase tracking-tight">
        more workspace views
      </div>

      <div className="space-y-1 mt-1">
        {secondaryTabs.map((item) => {
          const Icon = item.icon;
          const isSelected = activeTab === item.id;

          return (
            <motion.button
              key={item.id}
              variants={itemVariants}
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setActiveTab(item.id);
                setIsMenuOpen(false);
              }}
              style={
                isSelected
                  ? {
                      backgroundColor: 'var(--color-accent)',
                      color: 'var(--color-accent-text)'
                    }
                  : undefined
              }
              className={`w-full flex items-center space-x-3 p-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'dock-item-selected font-bold'
                  : 'hover:bg-black/5 dark:hover:bg-white/5 text-[#111111] dark:text-[#FAFAFA]'
              }`}
            >
              <div
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--color-accent-sub)',
                        color: 'var(--color-accent-text)'
                      }
                    : undefined
                }
                className={`p-2 rounded-xl ${
                  isSelected
                    ? 'palette-icon-box font-semibold'
                    : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold lowercase">
                  {item.label}
                </div>
                <div
                  style={isSelected ? { color: 'var(--color-accent-text)' } : undefined}
                  className={`text-[10px] truncate ${
                    isSelected ? 'opacity-85' : 'text-[#71717A] dark:text-[#A1A1AA]'
                  }`}
                >
                  {item.desc}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </>
  );

  return (
    <div ref={menuRef} className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 select-none">
      {/* Mobile Popover Menu: Centered in the horizontal center of the mobile screen */}
      {isMobile && (
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              ref={popoverRef}
              variants={mobilePopoverVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="fixed bottom-20 left-1/2 -translate-x-1/2 w-[calc(100vw-32px)] max-w-[calc(100vw-32px)] max-h-[calc(100dvh-112px)] overflow-y-auto bento-card p-3 shadow-2xl border border-black/10 dark:border-white/10 backdrop-blur-xl z-50 pointer-events-auto"
            >
              {renderMenuContent()}
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Main Glass Capsule Dock */}
      <nav className="flex items-center p-1.5 rounded-full glass-dock max-w-[95vw] shadow-2xl">
        <GlidingTabGroup
          activeKey={dockActiveKey}
          role="tablist"
          ariaLabel="Main navigation"
          className="flex items-center space-x-1"
          pillClassName="rounded-full bg-[var(--color-bento-sub)] dark:bg-[#202025] border border-black/10 dark:border-white/10 shadow-sm"
        >
          {primaryTabs.map((item) => {
            const isActive = dockActiveKey === item.id;
            const Icon = item.icon;

            return (
              <GlidingTabItem key={item.id} tabKey={item.id}>
                <motion.button
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsMenuOpen(false);
                  }}
                  whileTap={{ scale: 0.95 }}
                  className="relative h-9 px-3 sm:px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center overflow-hidden cursor-pointer"
                >
                  <span
                    className={`relative z-10 inline-flex items-center justify-center gap-2 text-xs font-semibold leading-none transition-colors ${
                      isActive
                        ? 'text-[#09090B] dark:text-[#FAFAFA]'
                        : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    <motion.span
                      className="inline-flex items-center justify-center shrink-0"
                      whileHover={{ y: -2, scale: 1.05 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                    >
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    </motion.span>
                    <span className="hidden sm:inline lowercase tracking-tight">{item.label}</span>
                  </span>
                </motion.button>
              </GlidingTabItem>
            );
          })}

          {/* More Menu Pill Button (popover is portaled outside GlidingTabGroup so it never distorts pill geometry) */}
          <GlidingTabItem tabKey="more">
            <motion.button
              ref={moreButtonRef}
              role="tab"
              aria-selected={isSecondaryActive || isMenuOpen}
              aria-expanded={isMenuOpen}
              onClick={() => setIsMenuOpen(prev => !prev)}
              whileTap={{ scale: 0.95 }}
              title="more views & options"
              aria-label="more options"
              className={`relative h-9 px-3 sm:px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 leading-none cursor-pointer transition-colors ${
                isSecondaryActive || isMenuOpen
                  ? 'text-[#09090B] dark:text-[#FAFAFA]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              <motion.span
                className="inline-flex items-center justify-center shrink-0"
                whileHover={{ y: -2, scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 450, damping: 20 }}
              >
                <MoreHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              </motion.span>
              <span className="hidden sm:inline lowercase tracking-tight">more</span>
            </motion.button>
          </GlidingTabItem>
        </GlidingTabGroup>

        {/* Desktop Popover: Portaled outside GlidingTabGroup and clamped to viewport edges */}
        {!isMobile &&
          typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {isMenuOpen && desktopPopoverPosition && (
                <motion.div
                  ref={popoverRef}
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  style={{
                    left: desktopPopoverPosition.left,
                    top: desktopPopoverPosition.top,
                    bottom: desktopPopoverPosition.bottom,
                    maxHeight: desktopPopoverPosition.maxHeight,
                    maxWidth: desktopPopoverPosition.maxWidth,
                    transformOrigin: desktopPopoverPosition.transformOrigin,
                  }}
                  className="fixed w-80 overflow-y-auto bento-card p-3 shadow-2xl border border-black/10 dark:border-white/10 backdrop-blur-xl z-50 pointer-events-auto"
                >
                  {renderMenuContent()}
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        <div className="h-4 w-px bg-black/10 dark:bg-white/10 mx-2 shrink-0" />

        {/* Sync and Theme Quick Controls */}
        <div className="flex items-center space-x-1 pr-1">
          <motion.button
            onClick={refreshData}
            disabled={isSyncing}
            whileHover={isSyncing ? undefined : { scale: 1.15 }}
            whileTap={isSyncing ? undefined : { scale: 0.88 }}
            transition={{ type: 'spring', stiffness: 450, damping: 20 }}
            title="sync live student data"
            aria-label="sync live student data"
            className="p-2 rounded-full text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          </motion.button>

          {/* Theme Quick Cycle Button */}
          <motion.button
            onClick={cycleTheme}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.88 }}
            transition={{ type: 'spring', stiffness: 450, damping: 20 }}
            title={`current theme: ${activeThemeInfo.name} • click to cycle`}
            aria-label="cycle theme"
            className="p-2 rounded-full text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-center justify-center cursor-pointer"
          >
            <motion.span
              className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/20 shadow-sm block"
              style={{ backgroundColor: activeThemeInfo.accent }}
              layout
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            />
          </motion.button>
        </div>
      </nav>
    </div>
  );
};
