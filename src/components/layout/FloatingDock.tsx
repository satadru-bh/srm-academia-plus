import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useSession, THEME_DETAILS, type ThemeMode } from '../../context/SessionContext';
import { GlidingTabGroup, GlidingTabItem } from '../common/motion/GlidingTabPill';
import { useAnchoredPopover } from '../../hooks/useAnchoredPopover';
import { ThemeMenuContent } from './ThemeMenuPopover';
import {
  LayoutGrid,
  CheckCircle2,
  GraduationCap,
  CalendarDays,
  CalendarRange,
  Calendar,
  User,
  RefreshCw,
  Check,
  Ellipsis,
  BookOpen,
  Users
} from 'lucide-react';

interface FloatingDockProps {
  activeTab: 'overview' | 'attendance' | 'timetable' | 'marks' | 'calendar' | 'exam-timetable' | 'notes' | 'faculty';
  setActiveTab: (tab: 'overview' | 'attendance' | 'timetable' | 'marks' | 'calendar' | 'exam-timetable' | 'notes' | 'faculty') => void;
}

const LUXURY_EASE = [0.22, 1, 0.36, 1] as const;

const popoverVariants: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.24,
      ease: LUXURY_EASE,
      staggerChildren: 0.025,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.97,
    transition: { duration: 0.16, ease: 'easeIn' },
  },
};

const mobilePopoverVariants: Variants = {
  hidden: { opacity: 0, y: 10, x: '-50%', scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    x: '-50%',
    scale: 1,
    transition: {
      duration: 0.24,
      ease: LUXURY_EASE,
      staggerChildren: 0.025,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    y: 10,
    x: '-50%',
    scale: 0.97,
    transition: { duration: 0.16, ease: 'easeIn' },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.2,
      ease: LUXURY_EASE,
    },
  },
};

export const FloatingDock: React.FC<FloatingDockProps> = ({ activeTab, setActiveTab }) => {
  const { theme, setTheme, cycleTheme, isSyncing, refreshData, setIsAccountManagerOpen } = useSession();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const prevSyncingRef = useRef(isSyncing);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const themeButtonRef = useRef<HTMLButtonElement>(null);
  const themePopoverRef = useRef<HTMLDivElement>(null);

  // Show brief tactile confirmation when sync finishes
  useEffect(() => {
    if (prevSyncingRef.current && !isSyncing) {
      setJustSynced(true);
      const t = window.setTimeout(() => setJustSynced(false), 1400);
      prevSyncingRef.current = isSyncing;
      return () => window.clearTimeout(t);
    }
    prevSyncingRef.current = isSyncing;
  }, [isSyncing]);

  const desktopPopoverPosition = useAnchoredPopover({
    isOpen: isMenuOpen && !isMobile,
    triggerRef: moreButtonRef,
    popoverRef,
    preferredSide: 'top',
    align: 'center',
    offset: 14,
    margin: 16,
    estimatedWidth: 320,
    estimatedHeight: 400,
  });

  const desktopThemePopoverPosition = useAnchoredPopover({
    isOpen: isThemeMenuOpen && !isMobile,
    triggerRef: themeButtonRef,
    popoverRef: themePopoverRef,
    preferredSide: 'top',
    align: 'end',
    offset: 14,
    margin: 16,
    estimatedWidth: 312,
    estimatedHeight: 440,
  });

  const setViewTransitionOrigin = (el?: HTMLElement | null) => {
    if (typeof document === 'undefined' || !el) return;
    const rect = el.getBoundingClientRect();
    document.documentElement.style.setProperty('--vt-x', `${Math.round(rect.left + rect.width / 2)}px`);
    document.documentElement.style.setProperty('--vt-y', `${Math.round(rect.top + rect.height / 2)}px`);
  };

  const handleSelectTheme = (nextTheme: ThemeMode, originEl?: HTMLElement | null) => {
    setViewTransitionOrigin(originEl ?? themeButtonRef.current);
    setTheme(nextTheme);
  };

  const handleCycleTheme = (originEl?: HTMLElement | null) => {
    setViewTransitionOrigin(originEl ?? themeButtonRef.current);
    cycleTheme();
  };

  // Responsive mobile viewport listener
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close menus on outside click/touch or Escape (aware of portaled popovers)
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      const inDock = menuRef.current?.contains(target) ?? false;
      const inPopover = popoverRef.current?.contains(target) ?? false;
      const inThemePopover = themePopoverRef.current?.contains(target) ?? false;
      if (!inDock && !inPopover && !inThemePopover) {
        setIsMenuOpen(false);
        setIsThemeMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
        setIsThemeMenuOpen(false);
      }
    };
    if (isMenuOpen || isThemeMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, isThemeMenuOpen]);

  // Primary 4 everyday tabs in the dock (distinct, crisp silhouettes at small sizes)
  const primaryTabs = [
    { id: 'overview' as const, label: 'at a glance', icon: LayoutGrid },
    { id: 'attendance' as const, label: 'attendance', icon: CheckCircle2 },
    { id: 'timetable' as const, label: 'timetable', icon: CalendarDays },
    { id: 'marks' as const, label: 'marks', icon: GraduationCap },
  ];

  // Secondary items in the "more" menu
  const secondaryTabs = [
    { id: 'notes' as const, label: 'notes & pyqs', desc: 'unit-wise notes, slide decks & previous papers', icon: BookOpen },
    { id: 'faculty' as const, label: 'faculty finder', desc: 'cabins, contacts & advisors in tp & ub', icon: Users },
    { id: 'exam-timetable' as const, label: 'exam timetable', desc: 'end semester dates, backlogs & seats', icon: CalendarRange },
    { id: 'calendar' as const, label: 'academic calendar', desc: '2026-27 even day orders, holidays & milestones', icon: Calendar },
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
              whileTap={{ scale: 0.985 }}
              transition={{ duration: 0.14, ease: LUXURY_EASE }}
              aria-current={isSelected ? 'true' : undefined}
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
                <Icon className="w-[17px] h-[17px]" strokeWidth={isSelected ? 2 : 1.65} />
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

      <div className="mt-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
        <motion.button
          variants={itemVariants}
          whileTap={{ scale: 0.985 }}
          transition={{ duration: 0.14, ease: LUXURY_EASE }}
          onClick={() => {
            setIsMenuOpen(false);
            setIsAccountManagerOpen(true);
          }}
          className="w-full flex items-center space-x-3 p-2.5 rounded-2xl text-left transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 text-[#111111] dark:text-[#FAFAFA]"
        >
          <div className="p-2 rounded-xl bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA]">
            <User className="w-[17px] h-[17px]" strokeWidth={1.65} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold lowercase">
              account manager
            </div>
            <div className="text-[10px] truncate text-[#71717A] dark:text-[#A1A1AA]">
              switch saved accounts or sign out
            </div>
          </div>
        </motion.button>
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

      {/* Mobile Theme Menu Popover */}
      {isMobile && (
        <AnimatePresence>
          {isThemeMenuOpen && (
            <motion.div
              ref={themePopoverRef}
              role="menu"
              aria-label="theme selector"
              variants={mobilePopoverVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="fixed bottom-20 left-1/2 -translate-x-1/2 w-[calc(100vw-32px)] max-w-[calc(100vw-32px)] max-h-[calc(100dvh-112px)] overflow-y-auto bento-card p-3 shadow-2xl border border-black/10 dark:border-white/10 backdrop-blur-xl z-50 pointer-events-auto"
            >
              <ThemeMenuContent
                activeTheme={theme}
                onSelectTheme={handleSelectTheme}
                onCycleTheme={handleCycleTheme}
              />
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
          pillClassName="rounded-full bg-[var(--color-bento-sub)] dark:bg-[#202025] border border-black/[0.08] dark:border-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        >
          {primaryTabs.map((item) => {
            const isActive = dockActiveKey === item.id;
            const Icon = item.icon;

            return (
              <GlidingTabItem key={item.id} tabKey={item.id}>
                <motion.button
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? 'true' : undefined}
                  aria-label={item.label}
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsMenuOpen(false);
                    setIsThemeMenuOpen(false);
                  }}
                  whileTap={{ scale: 0.965 }}
                  transition={{ duration: 0.14, ease: LUXURY_EASE }}
                  className="relative h-9 px-3.5 sm:px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`relative z-10 inline-flex items-center justify-center gap-2 text-xs leading-none transition-colors duration-200 ${
                      isActive
                        ? 'text-[#09090B] dark:text-[#FAFAFA] font-semibold'
                        : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                    }`}
                  >
                    <Icon
                      className="w-[18px] h-[18px] sm:w-[16px] sm:h-[16px] shrink-0 transition-colors duration-200"
                      strokeWidth={isActive ? 2.15 : 1.65}
                    />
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
              onClick={() => {
                setIsThemeMenuOpen(false);
                setIsMenuOpen(prev => !prev);
              }}
              whileTap={{ scale: 0.965 }}
              transition={{ duration: 0.14, ease: LUXURY_EASE }}
              title="more views & options"
              aria-label="more options"
              className={`relative h-9 px-3.5 sm:px-4 rounded-full text-xs inline-flex items-center justify-center gap-2 leading-none cursor-pointer transition-colors duration-200 ${
                isSecondaryActive || isMenuOpen
                  ? 'text-[#09090B] dark:text-[#FAFAFA] font-semibold'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
              }`}
            >
              <Ellipsis
                className="w-[18px] h-[18px] sm:w-[16px] sm:h-[16px] shrink-0 transition-colors duration-200"
                strokeWidth={isSecondaryActive || isMenuOpen ? 2.15 : 1.65}
              />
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
        <div className="flex items-center space-x-0.5 pr-1">
          <motion.button
            onClick={refreshData}
            disabled={isSyncing}
            whileTap={isSyncing ? undefined : { scale: 0.94 }}
            transition={{ duration: 0.14, ease: LUXURY_EASE }}
            title="sync live student data"
            aria-label="sync live student data"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors duration-200 disabled:opacity-50 cursor-pointer"
          >
            <AnimatePresence mode="wait" initial={false}>
              {justSynced && !isSyncing ? (
                <motion.span
                  key="synced"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.16, ease: LUXURY_EASE }}
                  className="inline-flex items-center justify-center text-emerald-600 dark:text-emerald-400"
                >
                  <Check className="w-[15px] h-[15px]" strokeWidth={2.2} />
                </motion.span>
              ) : (
                <motion.span
                  key="sync"
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.85, opacity: 0 }}
                  transition={{ duration: 0.14, ease: LUXURY_EASE }}
                  className="inline-flex items-center justify-center"
                >
                  <RefreshCw className={`w-[15px] h-[15px] ${isSyncing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

          {/* Theme Menu Button */}
          <motion.button
            ref={themeButtonRef}
            onClick={() => {
              setIsMenuOpen(false);
              setIsThemeMenuOpen(prev => !prev);
            }}
            whileTap={{ scale: 0.94 }}
            transition={{ duration: 0.14, ease: LUXURY_EASE }}
            title={`theme: ${activeThemeInfo.name} • click to open theme menu`}
            aria-label="open theme menu"
            aria-haspopup="menu"
            aria-expanded={isThemeMenuOpen}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors duration-200 cursor-pointer ${
              isThemeMenuOpen
                ? 'bg-black/10 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA]'
                : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <motion.span
              key={theme}
              initial={{ scale: 0.72, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.22, ease: LUXURY_EASE }}
              className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/25 shadow-sm block transition-colors duration-300"
              style={{ backgroundColor: activeThemeInfo.accent }}
            />
          </motion.button>

          {/* Desktop Theme Menu Popover */}
          {!isMobile &&
            typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {isThemeMenuOpen && desktopThemePopoverPosition && (
                  <motion.div
                    ref={themePopoverRef}
                    role="menu"
                    aria-label="theme selector"
                    variants={popoverVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    style={{
                      left: desktopThemePopoverPosition.left,
                      top: desktopThemePopoverPosition.top,
                      bottom: desktopThemePopoverPosition.bottom,
                      maxHeight: desktopThemePopoverPosition.maxHeight,
                      maxWidth: desktopThemePopoverPosition.maxWidth,
                      transformOrigin: desktopThemePopoverPosition.transformOrigin,
                    }}
                    className="fixed w-[312px] overflow-y-auto bento-card p-3 shadow-2xl border border-black/10 dark:border-white/10 backdrop-blur-xl z-50 pointer-events-auto"
                  >
                    <ThemeMenuContent
                      activeTheme={theme}
                      onSelectTheme={handleSelectTheme}
                      onCycleTheme={handleCycleTheme}
                    />
                  </motion.div>
                )}
              </AnimatePresence>,
              document.body
            )}
        </div>
      </nav>
    </div>
  );
};
