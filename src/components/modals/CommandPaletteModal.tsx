import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useSession, THEME_LIST, THEME_DETAILS } from '../../context/SessionContext';
import { formatCourseTitle, getGradingScheme } from '../../api/grades';
import { calculateAttendanceMargin } from '../../api/margin';
import { getAllSubjects, getCatalogueStats, findNotesForCourse } from '../../api/notes';
import { FACULTY_DIRECTORY } from '../../data/facultyDirectory';
import { matchStudentFaculty } from '../../utils/facultyMatcher';
import { Keycap } from '../common/Keycap';
import {
  Search,
  LayoutGrid,
  CheckCircle,
  CalendarDays,
  Award,
  CalendarRange,
  Calendar,
  User,
  Users,
  RefreshCw,
  Calculator,
  Layers,
  ArrowRight,
  BookOpen,
  LogOut,
  Copy,
  FileText,
  Palette,
  X
} from 'lucide-react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const MORPH_EASE = [0.22, 1, 0.36, 1] as const;
const MORPH_EXIT_EASE = [0.32, 0, 0.67, 0] as const;

export interface MorphRect {
  top: number;
  left: number;
  width: number;
  height: number;
  borderRadius: number;
}

export interface SearchMorphTargets {
  origin: MorphRect;
  target: MorphRect;
}

/**
 * Pure geometry solver that maps the header search bar rect into the expanded
 * command sheet on both mobile and desktop viewports.
 */
export function computeSearchMorphTargets(
  anchor: Pick<DOMRect, 'top' | 'left' | 'width' | 'height'> | null,
  viewportWidth: number,
  viewportHeight: number
): SearchMorphTargets {
  const isMobile = viewportWidth < 640;

  const target: MorphRect = isMobile
    ? {
        top: Math.max(10, Math.min(anchor ? Math.round(anchor.top) : 12, 14)),
        left: 12,
        width: Math.max(240, viewportWidth - 24),
        height: Math.max(260, Math.min(viewportHeight - 36, Math.round(viewportHeight * 0.72))),
        borderRadius: 22,
      }
    : (() => {
        const width = Math.min(640, Math.max(320, viewportWidth - 48));
        const left = Math.round((viewportWidth - width) / 2);
        const top = anchor
          ? Math.max(12, Math.min(Math.round(anchor.top), 28))
          : Math.max(48, Math.round(viewportHeight * 0.08));
        const height = Math.max(280, Math.min(520, viewportHeight - top - 32));
        return { top, left, width, height, borderRadius: 22 };
      })();

  const origin: MorphRect = anchor && anchor.width > 0 && anchor.height > 0
    ? {
        top: Math.round(anchor.top),
        left: Math.round(anchor.left),
        width: Math.round(anchor.width),
        height: Math.round(anchor.height),
        borderRadius: 12,
      }
    : {
        top: target.top,
        left: target.left + Math.round((target.width - Math.min(280, target.width)) / 2),
        width: Math.min(280, target.width),
        height: 44,
        borderRadius: 16,
      };

  return { origin, target };
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  onOpenGpaPredictor?: () => void;
  onOpenAttendancePredictor?: () => void;
}

export type PaletteCategory =
  | 'recent'
  | 'themes'
  | 'quick actions'
  | 'views'
  | 'faculty'
  | 'study material'
  | 'attendance'
  | 'internal marks'
  | 'repository';

interface PaletteItem {
  id: string;
  category: PaletteCategory;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeStyle?: 'safe' | 'danger' | 'default';
  keywords?: string[];
  action: () => void;
}

const SELECTED_ROW_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-accent-text)',
};

const SELECTED_ICON_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--color-accent-sub)',
  color: 'var(--color-accent-text)',
};

const SELECTED_TEXT_STYLE: React.CSSProperties = {
  color: 'var(--color-accent-text)',
};

interface PaletteRowProps {
  item: PaletteItem;
  idx: number;
  isSelected: boolean;
  isFirstOfCategory: boolean;
  onExecute: (item: PaletteItem) => void;
  onHover: (idx: number) => void;
}

const PaletteRow = React.memo<PaletteRowProps>(
  ({ item, idx, isSelected, isFirstOfCategory, onExecute, onHover }) => {
    const Icon = item.icon;
    return (
      <React.Fragment>
        {isFirstOfCategory && (
          <div className="px-3 pt-3 pb-1 text-[10px] font-bold lowercase text-[#71717A] dark:text-[#A1A1AA] tracking-wider uppercase">
            <span>{item.category === 'recent' ? 'recent actions' : item.category}</span>
          </div>
        )}

        <div
          data-index={idx}
          data-selected={isSelected}
          onClick={() => onExecute(item)}
          onPointerEnter={() => onHover(idx)}
          style={isSelected ? SELECTED_ROW_STYLE : undefined}
          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer select-none ${
            isSelected
              ? 'font-semibold'
              : 'text-[#111111] dark:text-[#FAFAFA]'
          }`}
        >
          <div className="flex items-center space-x-3 min-w-0">
            <div
              style={isSelected ? SELECTED_ICON_STYLE : undefined}
              className={`p-1.5 rounded-lg shrink-0 ${
                isSelected
                  ? 'palette-icon-box font-semibold'
                  : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold lowercase truncate">
                {item.title}
              </div>
              {item.subtitle && (
                <div
                  style={isSelected ? SELECTED_TEXT_STYLE : undefined}
                  className={`text-[11px] truncate mt-0.5 ${
                    isSelected ? 'opacity-85' : 'text-[#71717A] dark:text-[#A1A1AA]'
                  }`}
                >
                  {item.subtitle}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0 ml-3">
            {item.badge && (
              <span
                style={isSelected ? SELECTED_ICON_STYLE : undefined}
                className={`text-[10px] px-2 py-0.5 rounded-full ${
                  isSelected
                    ? 'palette-badge font-semibold'
                    : item.badgeStyle === 'safe'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : item.badgeStyle === 'danger'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA]'
                }`}
              >
                {item.badge}
              </span>
            )}
            <span
              style={isSelected ? SELECTED_TEXT_STYLE : undefined}
              className={`text-[10px] lowercase ${
                isSelected ? 'opacity-90' : 'text-[#71717A] dark:text-[#52525B]'
              }`}
            >
              {item.category === 'recent' ? 'recent' : item.category}
            </span>
            <ArrowRight
              style={isSelected ? SELECTED_TEXT_STYLE : undefined}
              className={`w-3.5 h-3.5 ${
                isSelected ? 'translate-x-0.5 opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        </div>
      </React.Fragment>
    );
  }
);
PaletteRow.displayName = 'PaletteRow';

const RECENT_ACTIONS_KEY = 'cw_recent_palette_actions_v2';

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  anchorRef,
  onOpenGpaPredictor,
  onOpenAttendancePredictor
}) => {
  const {
    user,
    setActiveTab,
    openNotesSubject,
    openCourseAttendance,
    openCourseMarks,
    theme,
    setTheme,
    refreshData,
    isSyncing,
    logout
  } = useSession();

  const shouldReduceMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [morphTargets, setMorphTargets] = useState<SearchMorphTargets | null>(null);
  const [recentActionIds, setRecentActionIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_ACTIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sheetWrapperRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const lastInteractionRef = useRef<'pointer' | 'keyboard'>('pointer');
  const selectedIndexRef = useRef(0);
  selectedIndexRef.current = selectedIndex;

  const handleRowHover = useCallback((idx: number) => {
    lastInteractionRef.current = 'pointer';
    if (selectedIndexRef.current !== idx) {
      selectedIndexRef.current = idx;
      setSelectedIndex(idx);
    }
  }, []);

  // Measure synchronously when opened so frame 0 starts at exact search bar coords (no jump)
  const computeCurrentMorph = useCallback((): SearchMorphTargets => {
    if (typeof window === 'undefined') {
      return computeSearchMorphTargets(null, 1280, 800);
    }
    const anchorEl = anchorRef?.current ?? null;
    const anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
    const vv = window.visualViewport;
    const vw = vv ? vv.width : window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;
    return computeSearchMorphTargets(anchorRect, vw, vh);
  }, [anchorRef]);

  const wasOpenRef = useRef(false);
  const activeMorphRef = useRef<SearchMorphTargets>(computeSearchMorphTargets(null, 1280, 800));
  const lastViewportWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 1280);
  if (isOpen && !wasOpenRef.current) {
    activeMorphRef.current = computeCurrentMorph();
    lastViewportWidthRef.current =
      typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1280;
  }
  wasOpenRef.current = isOpen;

  const measureMorph = useCallback(() => {
    const next = computeCurrentMorph();
    activeMorphRef.current = next;
    setMorphTargets(next);
  }, [computeCurrentMorph]);

  // Track resizes and mobile virtual keyboard viewport changes while open
  // without re-rendering the entire modal on every keyboard frame.
  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return;
    measureMorph();

    let rafId: number | null = null;
    const handleViewportChange = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const vv = window.visualViewport;
        const vw = vv ? vv.width : window.innerWidth;
        const vh = vv ? vv.height : window.innerHeight;
        // Width change (e.g. orientation change) requires a full geometry update.
        if (Math.abs(vw - lastViewportWidthRef.current) > 2) {
          lastViewportWidthRef.current = vw;
          measureMorph();
          return;
        }
        // Height-only change (mobile virtual keyboard sliding) updates maxHeight
        // directly on the wrapper DOM node to prevent mid-animation React thrash.
        const wrapper = sheetWrapperRef.current;
        if (wrapper) {
          const isMobile = vw < 640;
          const top = activeMorphRef.current.target.top;
          const nextMaxHeight = isMobile
            ? Math.max(220, Math.min(vh - top - 16, Math.round(vh * 0.86)))
            : Math.max(280, Math.min(520, vh - top - 32));
          wrapper.style.maxHeight = `${nextMaxHeight}px`;
          if (sheetRef.current) {
            sheetRef.current.style.maxHeight = `${nextMaxHeight}px`;
          }
        }
      });
    };

    window.addEventListener('resize', handleViewportChange);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleViewportChange);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleViewportChange);
      vv?.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen, measureMorph]);

  // Sync recent action IDs from localStorage on open
  useEffect(() => {
    if (isOpen) {
      try {
        const raw = window.localStorage.getItem(RECENT_ACTIONS_KEY);
        if (raw) setRecentActionIds(JSON.parse(raw));
      } catch {}
      setSearchQuery('');
      setSelectedIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Record an executed action to recent history (up to 5 actions)
  const recordAction = useCallback((itemId: string) => {
    try {
      const originalId = itemId.startsWith('recent-') ? itemId.replace('recent-', '') : itemId;
      const raw = window.localStorage.getItem(RECENT_ACTIONS_KEY);
      const prev: string[] = raw ? JSON.parse(raw) : [];
      const updated = [originalId, ...prev.filter((id) => id !== originalId)].slice(0, 5);
      window.localStorage.setItem(RECENT_ACTIONS_KEY, JSON.stringify(updated));
      setRecentActionIds(updated);
    } catch {}
  }, []);

  const handleExecute = useCallback((item: PaletteItem) => {
    recordAction(item.id);
    item.action();
  }, [recordAction]);

  const resolvedFaculty = useMemo(() => matchStudentFaculty(FACULTY_DIRECTORY, user), [user]);

  // Construct all comprehensive palette items
  const allItems: PaletteItem[] = useMemo(() => {
    const items: PaletteItem[] = [];

    // 1. Color Themes (Creative masterpiece palettes)
    THEME_LIST.forEach((t) => {
      const details = THEME_DETAILS[t];
      const isCurrent = theme === t;
      items.push({
        id: `theme-${t}`,
        category: 'themes',
        title: `theme: ${details.name}`,
        subtitle: `${details.desc}${isCurrent ? ' • (currently active)' : ''}`,
        icon: Palette,
        badge: isCurrent ? 'active' : 'theme',
        badgeStyle: isCurrent ? 'safe' : 'default',
        keywords: [
          'theme',
          'themes',
          'color',
          'mode',
          'appearance',
          details.name,
          details.desc,
          t
        ],
        action: () => {
          setTheme(t);
          onClose();
        }
      });
    });

    // 2. High-Frequency Quick Actions
    items.push(
      {
        id: 'action-gpa',
        category: 'quick actions',
        title: 'open gpa predictor',
        subtitle: `simulate end-semester score requirements out of ${getGradingScheme(user?.profile).endSemOutOf}`,
        icon: Calculator,
        badge: 'simulate',
        keywords: ['gpa predictor', 'calculator', 'simulate', 'target', 'end sem', 'calculate'],
        action: () => {
          onClose();
          if (onOpenGpaPredictor) {
            onOpenGpaPredictor();
          } else {
            setActiveTab('marks');
          }
        }
      },
      {
        id: 'action-forecast',
        category: 'quick actions',
        title: 'forecast attendance margin',
        subtitle: 'simulate attending or skipping upcoming lectures',
        icon: Layers,
        badge: 'simulate',
        keywords: ['attendance predictor', 'forecast', 'simulate', 'margin', 'bunk calculator'],
        action: () => {
          onClose();
          if (onOpenAttendancePredictor) {
            onOpenAttendancePredictor();
          } else {
            setActiveTab('attendance');
          }
        }
      },
      {
        id: 'action-sync',
        category: 'quick actions',
        title: 'sync student data',
        subtitle: isSyncing ? 'syncing in progress...' : 'fetch latest live attendance & marks from srm',
        icon: RefreshCw,
        badge: 'live sync',
        keywords: ['sync', 'refresh', 'fetch', 'reload', 'update'],
        action: () => {
          refreshData();
          onClose();
        }
      },
      {
        id: 'action-browse-pyqs',
        category: 'quick actions',
        title: 'browse past question papers (pyqs)',
        subtitle: 'search 285+ university question papers across all subjects',
        icon: FileText,
        badge: 'pyqs',
        keywords: ['pyqs', 'question papers', 'past papers', 'exam papers', 'previous years', 'archives'],
        action: () => {
          setActiveTab('notes');
          onClose();
        }
      },
      {
        id: 'action-view-hallticket',
        category: 'quick actions',
        title: 'view exam timetable & hall ticket',
        subtitle: 'end-semester examination dates, session slots & courses',
        icon: CalendarRange,
        badge: 'exams',
        keywords: ['hall ticket', 'exams', 'exam timetable', 'end sem', 'dates'],
        action: () => {
          setActiveTab('exam-timetable');
          onClose();
        }
      },
      {
        id: 'action-academic-calendar',
        category: 'quick actions',
        title: 'view academic calendar & declared holidays',
        subtitle: 'official university semester schedule, day orders & upcoming milestones',
        icon: Calendar,
        badge: 'calendar',
        keywords: ['academic calendar', 'holidays', 'day order', 'vacation', 'milestones'],
        action: () => {
          setActiveTab('calendar');
          onClose();
        }
      },
      {
        id: 'action-copy-netid',
        category: 'quick actions',
        title: 'copy official email (netid)',
        subtitle: `${user?.profile.email || `${user?.profile.regNo?.toLowerCase()}@srmist.edu.in`} • copy to clipboard`,
        icon: Copy,
        badge: 'netid',
        keywords: ['copy email', 'copy netid', 'email', 'netid', 'clipboard'],
        action: () => {
          const email = user?.profile.email || `${user?.profile.regNo?.toLowerCase()}@srmist.edu.in`;
          navigator.clipboard?.writeText(email);
          onClose();
        }
      },
      {
        id: 'action-copy-regno',
        category: 'quick actions',
        title: 'copy registration number',
        subtitle: `${user?.profile.regNo || ''} • copy to clipboard`,
        icon: Copy,
        badge: 'reg no',
        keywords: ['copy regno', 'registration number', 'reg no', 'clipboard'],
        action: () => {
          if (user?.profile.regNo) {
            navigator.clipboard?.writeText(user.profile.regNo);
          }
          onClose();
        }
      },
      {
        id: 'action-advisor',
        category: 'quick actions',
        title: 'view faculty advisor & classroom venue',
        subtitle: 'student profile, classroom & academic advisor information',
        icon: User,
        badge: 'profile',
        keywords: ['advisor', 'faculty advisor', 'contact', 'venue', 'tp 706', 'profile'],
        action: () => {
          setActiveTab('profile');
          onClose();
        }
      },
      {
        id: 'action-faculty-finder',
        category: 'quick actions',
        title: 'find faculty & staff cabins',
        subtitle: 'search 50+ professors, advisors and hods across tech park & university bldg',
        icon: Users,
        badge: 'directory',
        keywords: ['faculty', 'finder', 'cabin', 'professor', 'advisor', 'phone', 'email', 'contact', 'tp', 'ub', 'directory'],
        action: () => {
          setActiveTab('faculty');
          onClose();
        }
      },
      {
        id: 'action-signout',
        category: 'quick actions',
        title: 'sign out of academia plus',
        subtitle: `disconnect session for ${user?.profile.regNo || 'current student'} and clear session cache`,
        icon: LogOut,
        badge: 'account',
        keywords: ['sign out', 'logout', 'disconnect', 'exit', 'leave', 'clear session', 'log off'],
        action: () => {
          logout();
          onClose();
        }
      }
    );

    // 3. Primary Navigation Views
    items.push(
      {
        id: 'view-overview',
        category: 'views',
        title: 'at a glance',
        subtitle: 'daily dashboard, today classes & attendance margin',
        icon: LayoutGrid,
        keywords: ['home', 'dashboard', 'overview', 'glance', 'summary'],
        action: () => {
          setActiveTab('overview');
          onClose();
        }
      },
      {
        id: 'view-faculty',
        category: 'views',
        title: 'faculty finder',
        subtitle: 'locate cabins, emails & phone contacts for professors and advisors in tp & ub',
        icon: Users,
        keywords: ['faculty', 'finder', 'professor', 'teacher', 'cabin', 'advisor', 'beena', 'thenmozhi', 'vidhya', 'directory'],
        action: () => {
          setActiveTab('faculty');
          onClose();
        }
      },
      {
        id: 'view-attendance',
        category: 'views',
        title: 'attendance dashboard',
        subtitle: '75% margin intelligence, conducted & absent hours',
        icon: CheckCircle,
        keywords: ['attendance', 'margin', 'bunk', 'skip', 'classes', 'hours'],
        action: () => {
          setActiveTab('attendance');
          onClose();
        }
      },
      {
        id: 'view-timetable',
        category: 'views',
        title: 'timetable schedule',
        subtitle: '5-day academic cycle schedule & batch periods',
        icon: CalendarDays,
        keywords: ['timetable', 'schedule', 'periods', 'routine', 'classes', 'batch', 'export'],
        action: () => {
          setActiveTab('timetable');
          onClose();
        }
      },
      {
        id: 'view-marks',
        category: 'views',
        title: 'internal marks & grades',
        subtitle: 'internal assessments, trend histogram & end-sem targets',
        icon: Award,
        keywords: ['marks', 'grades', 'internals', 'scores', 'gpa', 'tests', 'evaluations'],
        action: () => {
          setActiveTab('marks');
          onClose();
        }
      },
      {
        id: 'view-notes',
        category: 'views',
        title: 'notes & past papers repository',
        subtitle: (() => {
          const st = getCatalogueStats();
          return `unit-wise notes, pyqs & syllabus across ${st.totalSubjects} subjects (${st.reg26Subjects} reg 2026)`;
        })(),
        icon: BookOpen,
        keywords: ['notes', 'pyq', 'exam', 'paper', 'ppt', 'slides', 'syllabus', 'study', 'resources'],
        action: () => {
          setActiveTab('notes');
          onClose();
        }
      },
      {
        id: 'view-exam-timetable',
        category: 'views',
        title: 'exam timetable',
        subtitle: 'end-semester exam dates, session slots & hall ticket',
        icon: CalendarRange,
        keywords: ['exams', 'exam timetable', 'end sem', 'dates', 'tests', 'hall ticket'],
        action: () => {
          setActiveTab('exam-timetable');
          onClose();
        }
      },
      {
        id: 'view-calendar',
        category: 'views',
        title: 'academic calendar',
        subtitle: 'day orders, declared holidays & academic milestones',
        icon: Calendar,
        keywords: ['calendar', 'holidays', 'day order', 'events', 'milestones'],
        action: () => {
          setActiveTab('calendar');
          onClose();
        }
      },
      {
        id: 'view-profile',
        category: 'views',
        title: 'profile & srm credentials',
        subtitle: 'official NetID, student details & faculty advisor',
        icon: User,
        keywords: ['profile', 'netid', 'email', 'advisor', 'registration', 'user', 'account'],
        action: () => {
          setActiveTab('profile');
          onClose();
        }
      }
    );

    // 4. Enrolled Student Courses: Study Material, Attendance, Marks
    if (user && Array.isArray(user.attendance)) {
      user.attendance.forEach((c) => {
        const cleanTitle = formatCourseTitle(c.courseTitle);
        const marginInfo = calculateAttendanceMargin(c.hoursConducted, c.hoursPresent);
        const marginDisplay = marginInfo.status === 'danger'
          ? `${marginInfo.required} needed`
          : marginInfo.margin > 0
          ? `+${marginInfo.margin} margin`
          : '0 margin';

        const matchingNotes = findNotesForCourse(c.courseCode, c.courseTitle);

        // a) Study Material Action
        items.push({
          id: `enrolled-notes-${c.courseCode}`,
          category: 'study material',
          title: cleanTitle,
          subtitle: `${c.courseCode} • ${matchingNotes ? `${matchingNotes.counts.total} verified files (notes, pyqs)` : 'lecture slides & syllabus'}`,
          icon: BookOpen,
          badge: 'open material',
          keywords: [
            c.courseCode.toLowerCase(),
            c.courseTitle.toLowerCase(),
            cleanTitle.toLowerCase(),
            'notes',
            'material',
            'slides',
            'pyqs',
            'syllabus',
            'study'
          ],
          action: () => {
            if (matchingNotes) {
              openNotesSubject(matchingNotes.id);
            } else {
              openNotesSubject(c.courseCode);
            }
            onClose();
          }
        });

        // b) Attendance Action
        items.push({
          id: `enrolled-attendance-${c.courseCode}`,
          category: 'attendance',
          title: `${cleanTitle} attendance`,
          subtitle: `${c.courseCode} • ${c.attendancePercent}% (${marginDisplay})${c.slot ? ` • slot ${c.slot}` : ''}`,
          icon: CheckCircle,
          badge: `${c.attendancePercent}%`,
          badgeStyle: c.attendancePercent >= 75 ? 'safe' : 'danger',
          keywords: [
            c.courseCode.toLowerCase(),
            cleanTitle.toLowerCase(),
            'attendance',
            'margin',
            'bunk',
            'skip',
            c.slot ? c.slot.toLowerCase() : '',
            c.facultyName?.toLowerCase() || ''
          ],
          action: () => {
            openCourseAttendance(c.courseCode);
            onClose();
          }
        });

        // c) Internal Marks Action
        items.push({
          id: `enrolled-marks-${c.courseCode}`,
          category: 'internal marks',
          title: `${cleanTitle} internal marks`,
          subtitle: `${c.courseCode} • internal test assessments & end-sem targets`,
          icon: Award,
          badge: 'view tests',
          keywords: [
            c.courseCode.toLowerCase(),
            cleanTitle.toLowerCase(),
            'marks',
            'tests',
            'internals',
            'grades',
            'evaluations'
          ],
          action: () => {
            openCourseMarks(c.courseCode);
            onClose();
          }
        });
      });
    }

    // 5. Complete University Notes Repository
    getAllSubjects().forEach((s) => {
      const isAlreadyInEnrolled = user?.attendance.some(
        (c) => c.courseCode.toLowerCase() === s.id.toLowerCase() || 
               (s.courseCode && c.courseCode.toLowerCase() === s.courseCode.toLowerCase()) ||
               formatCourseTitle(c.courseTitle).toLowerCase() === s.name.toLowerCase()
      );

      if (!isAlreadyInEnrolled) {
        items.push({
          id: `repo-notes-${s.id}`,
          category: 'repository',
          title: s.name.toLowerCase(),
          subtitle: `${s.courseCode ? `${s.courseCode} • ` : ''}${s.counts.notes} notes • ${s.counts.papers} pyqs ${s.semester ? `• sem ${s.semester}` : ''}`,
          icon: BookOpen,
          badge: s.regulation === '2026' ? '2026 reg' : (s.semester ? `sem ${s.semester}` : 'open material'),
          keywords: [
            'notes',
            'pyq',
            'slides',
            'paper',
            'syllabus',
            'study',
            ...(s.regulation === '2026' ? ['2026', 'regulation', 'reg26'] : []),
            ...(s.isElective ? ['elective', 'electives'] : []),
            ...(s.courseCode ? [s.courseCode.toLowerCase()] : []),
            s.id.toLowerCase(),
            s.name.toLowerCase()
          ],
          action: () => {
            openNotesSubject(s.id);
            onClose();
          }
        });
      }
    });

    // 6. Enrolled Faculty & Advisors (High-Priority Shortcuts)
    resolvedFaculty.filter((f) => f.isMyFaculty).forEach((f) => {
      const isAdvisor = f.roleBadge === 'Faculty Advisor' || f.roleBadge === 'Academic Advisor';
      const isTeacher = !isAdvisor;
      const courseKeywords = (f.coursesTaught || []).flatMap((c) => [c.code.toLowerCase(), c.title.toLowerCase()]);
      const subtitleParts = [
        f.cabin,
        f.designation ? f.designation.toLowerCase() : '',
        f.department ? `(${f.department})` : '',
        f.email
      ].filter(Boolean).join(' • ');

      items.push({
        id: `faculty-${f.id}`,
        category: 'faculty',
        title: f.name.toLowerCase(),
        subtitle: subtitleParts,
        icon: Users,
        badge: isAdvisor ? 'advisor' : isTeacher ? 'teacher' : 'faculty',
        badgeStyle: 'safe',
        keywords: [
          'faculty',
          'professor',
          'teacher',
          'directory',
          f.name.toLowerCase(),
          f.empId ? f.empId.toLowerCase() : '',
          f.cabin ? f.cabin.toLowerCase() : '',
          f.department ? f.department.toLowerCase() : '',
          f.email ? f.email.toLowerCase() : '',
          ...courseKeywords,
          ...(f.phone ? [f.phone] : [])
        ].filter(Boolean),
        action: () => {
          setActiveTab('faculty');
          onClose();
        }
      });
    });

    return items;
  }, [
    user,
    setActiveTab,
    openNotesSubject,
    openCourseAttendance,
    openCourseMarks,
    theme,
    setTheme,
    onClose,
    onOpenGpaPredictor,
    onOpenAttendancePredictor,
    isSyncing,
    refreshData,
    logout
  ]);

  // Filter items matching query, or show ALL options by default with recent actions at top
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    if (!q) {
      // 1. Build Recent Actions Section
      const recentItems: PaletteItem[] = [];
      recentActionIds.forEach((id) => {
        const match = allItems.find((item) => item.id === id);
        if (match) {
          recentItems.push({
            ...match,
            id: `recent-${match.id}`,
            category: 'recent',
            subtitle: `${match.subtitle || ''} (recent)`
          });
        }
      });

      // Keep initial palette fast by showing only the first 12 repository items (Regulation 2026 first)
      let repoShown = 0;
      const initialItems = allItems.filter((item) => {
        if (item.category !== 'repository') return true;
        if (repoShown >= 12) return false;
        repoShown++;
        return true;
      });

      return [...recentItems, ...initialItems];
    }

    // Filter core actions
    const coreMatches = allItems.filter((item) => {
      const matchTitle = item.title.toLowerCase().includes(q);
      const matchSub = item.subtitle ? item.subtitle.toLowerCase().includes(q) : false;
      const matchCategory = item.category.toLowerCase().includes(q);
      const matchKeywords = item.keywords ? item.keywords.some((k) => k.includes(q)) : false;
      return matchTitle || matchSub || matchCategory || matchKeywords;
    });

    // Dynamically search full faculty directory when user searches
    const facultyMatches: PaletteItem[] = [];
    if (q.length >= 2) {
      for (const f of resolvedFaculty) {
        if (facultyMatches.length >= 15) break;
        if (f.isMyFaculty) continue; // Already in coreMatches

        const nameMatch = f.name.toLowerCase().includes(q);
        const deptMatch = f.department ? f.department.toLowerCase().includes(q) : false;
        const desigMatch = f.designation ? f.designation.toLowerCase().includes(q) : false;
        const cabinMatch = f.cabin ? f.cabin.toLowerCase().includes(q) : false;
        const emailMatch = f.email ? f.email.toLowerCase().includes(q) : false;
        const empIdMatch = f.empId ? f.empId.toLowerCase().includes(q) : false;

        if (nameMatch || deptMatch || desigMatch || cabinMatch || emailMatch || empIdMatch) {
          const subtitleParts = [
            f.cabin,
            f.designation ? f.designation.toLowerCase() : '',
            f.department ? `(${f.department})` : '',
            f.email
          ].filter(Boolean).join(' • ');

          facultyMatches.push({
            id: `faculty-${f.id}`,
            category: 'faculty',
            title: f.name.toLowerCase(),
            subtitle: subtitleParts,
            icon: Users,
            badge: f.roleBadge === 'Faculty Advisor' ? 'advisor' : 'faculty',
            badgeStyle: f.roleBadge ? 'safe' : 'default',
            action: () => {
              setActiveTab('faculty');
              onClose();
            }
          });
        }
      }
    }

    // Cap to top 40 results to guarantee instantaneous 120 FPS rendering
    return [...coreMatches, ...facultyMatches].slice(0, 40);
  }, [allItems, searchQuery, recentActionIds, setActiveTab, onClose]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        lastInteractionRef.current = 'keyboard';
        setSelectedIndex((prev) => (filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        lastInteractionRef.current = 'keyboard';
        setSelectedIndex((prev) =>
          filteredItems.length > 0 ? (prev - 1 + filteredItems.length) % filteredItems.length : 0
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          handleExecute(filteredItems[selectedIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, onClose, handleExecute]);

  // Reset selected index when search changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  // Auto-scroll to selected element ONLY during keyboard navigation (never fight mouse hover)
  useEffect(() => {
    if (lastInteractionRef.current !== 'keyboard') return;
    if (listRef.current) {
      const selectedEl = listRef.current.querySelector(`[data-index="${selectedIndex}"]`);
      if (selectedEl) {
        selectedEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  const activeMorph = morphTargets ?? activeMorphRef.current;
  const isMobileViewport = lastViewportWidthRef.current < 640;
  const dx = activeMorph.origin.left - activeMorph.target.left;
  const dy = activeMorph.origin.top - activeMorph.target.top;
  const originCenterX = activeMorph.origin.left + activeMorph.origin.width / 2;
  const mobileOriginX = Math.max(
    12,
    Math.min(88, Math.round(((originCenterX - activeMorph.target.left) / activeMorph.target.width) * 100))
  );
  const rightClip = Math.max(0, activeMorph.target.width - activeMorph.origin.width);
  const bottomClip = Math.max(0, activeMorph.target.height - activeMorph.origin.height);
  const initialClip = `inset(0px ${rightClip}px ${bottomClip}px 0px round ${activeMorph.origin.borderRadius}px)`;
  const openClip = `inset(0px 0px 0px 0px round ${activeMorph.target.borderRadius}px)`;

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div
          key="command-palette-layer"
          className="fixed inset-0 z-[99999] overscroll-contain"
        >
          {/* Single lightweight backdrop (avoid expensive animated blur over mobile GPUs) */}
          <motion.div
            key="command-palette-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: isMobileViewport ? 0.18 : 0.2, ease: MORPH_EASE }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 sm:bg-black/40 dark:bg-black/72 dark:sm:bg-black/65 sm:backdrop-blur-sm z-[99999] overscroll-contain"
          />

          {/* Positioning wrapper at fixed target coords (zero layout animation during morph) */}
          <div
            ref={sheetWrapperRef}
            style={{
              top: activeMorph.target.top,
              left: activeMorph.target.left,
              width: activeMorph.target.width,
              maxHeight: activeMorph.target.height,
            }}
            className="fixed z-[100000] pointer-events-none flex flex-col"
          >
            {/* Desktop non-clipped shadow layer (mobile uses inline shadow so it moves in lockstep with transform) */}
            {!isMobileViewport && (
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, x: dx, y: dy, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }}
                transition={{ duration: 0.28, ease: MORPH_EASE }}
                style={{ borderRadius: activeMorph.target.borderRadius }}
                className="absolute inset-0 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.28),0_8px_24px_-8px_rgba(0,0,0,0.12)] dark:shadow-[0_28px_76px_-12px_rgba(0,0,0,0.82),0_0_0_1px_rgba(255,255,255,0.06)]"
              />
            )}

            {/* Mobile: pure GPU transform + opacity expansion from search trigger (zero clip-path repaint).
                Desktop: full clip-path + translate morph from the search pill. */}
            <motion.div
              ref={sheetRef}
              key="command-palette-sheet"
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : isMobileViewport
                    ? {
                        opacity: 0,
                        y: Math.max(-8, Math.min(8, dy)),
                        scale: 0.92,
                      }
                    : {
                        opacity: 1,
                        x: dx,
                        y: dy,
                        clipPath: initialClip,
                      }
              }
              animate={
                shouldReduceMotion
                  ? { opacity: 1, transition: { duration: 0.14 } }
                  : isMobileViewport
                    ? {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: { duration: 0.22, ease: MORPH_EASE },
                      }
                    : {
                        opacity: 1,
                        x: 0,
                        y: 0,
                        clipPath: openClip,
                        transition: { duration: 0.28, ease: MORPH_EASE },
                        transitionEnd: { clipPath: 'none' },
                      }
              }
              exit={
                shouldReduceMotion
                  ? { opacity: 0, transition: { duration: 0.1 } }
                  : isMobileViewport
                    ? {
                        opacity: 0,
                        y: -4,
                        scale: 0.94,
                        transition: { duration: 0.15, ease: MORPH_EXIT_EASE },
                      }
                    : {
                        opacity: 0,
                        y: -8,
                        scale: 0.985,
                        transition: { duration: 0.15, ease: MORPH_EXIT_EASE },
                      }
              }
              style={{
                borderRadius: activeMorph.target.borderRadius,
                maxHeight: activeMorph.target.height,
                transformOrigin: isMobileViewport ? `${mobileOriginX}% 0%` : 'top center',
                willChange: isMobileViewport ? 'transform, opacity' : 'transform, clip-path, opacity',
              }}
              className={`pointer-events-auto relative bg-white dark:bg-[#141417] border border-black/[0.08] dark:border-white/[0.12] flex flex-col overflow-hidden ${
                isMobileViewport
                  ? 'shadow-[0_20px_50px_-12px_rgba(0,0,0,0.34)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.86),0_0_0_1px_rgba(255,255,255,0.06)]'
                  : ''
              }`}
            >
              {/* Search Input Bar */}
              <div className="h-12 px-3.5 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center space-x-2.5 shrink-0 bg-black/[0.015] dark:bg-white/[0.015]">
                <Search className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA] shrink-0" strokeWidth={1.85} />
                <input
                  ref={inputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="search subjects, study material, attendance, marks, actions, themes..."
                  className="w-full bg-transparent text-sm text-[#111111] dark:text-[#FAFAFA] placeholder-[#71717A] dark:placeholder-[#52525B] focus:outline-none lowercase font-sans"
                />
                <button
                  type="button"
                  onClick={onClose}
                  className="sm:hidden p-1.5 rounded-lg text-[#71717A] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  aria-label="close search"
                >
                  <X className="w-4 h-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="hidden sm:inline-flex items-center cursor-pointer shrink-0"
                  title="Press Esc to close"
                >
                  <Keycap size="xs">esc</Keycap>
                </button>
              </div>

              {/* Results List & Footer gracefully fade in as sheet opens */}
              <motion.div
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: shouldReduceMotion
                    ? { duration: 0.1 }
                    : { duration: 0.18, delay: 0.05, ease: MORPH_EASE },
                }}
                exit={{ opacity: 0, transition: { duration: 0.08 } }}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {/* Results List with lightweight bottom fade overlay (avoids nested mask-image GPU stalls on mobile) */}
                <div className="relative flex-1 min-h-0 flex flex-col">
                  <div
                    ref={listRef}
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pt-2 pb-6 space-y-0.5"
                  >
              {filteredItems.length === 0 ? (
                <div className="p-12 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                  no results found for "{searchQuery}"
                </div>
              ) : (
                filteredItems.map((item, idx) => (
                  <PaletteRow
                    key={item.id}
                    item={item}
                    idx={idx}
                    isSelected={selectedIndex === idx}
                    isFirstOfCategory={idx === 0 || filteredItems[idx - 1].category !== item.category}
                    onExecute={handleExecute}
                    onHover={handleRowHover}
                  />
                ))
              )}
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-0 h-5 bg-gradient-to-t from-white dark:from-[#141417] to-transparent"
                  />
                </div>

            {/* Footer Navigation Hints (cleanly grounded, never crowded on mobile) */}
            <div className="shrink-0 px-4 py-2.5 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-[10px] text-[#71717A] dark:text-[#A1A1AA] bg-white dark:bg-[#141417]">
              <div className="hidden sm:flex items-center space-x-3.5">
                <span className="flex items-center space-x-1">
                  <Keycap size="xs">↑</Keycap>
                  <Keycap size="xs">↓</Keycap>
                  <span className="pl-0.5">navigate</span>
                </span>
                <span className="flex items-center space-x-1">
                  <Keycap size="xs">↵</Keycap>
                  <span className="pl-0.5">select</span>
                </span>
                <span className="flex items-center space-x-1">
                  <Keycap size="xs">esc</Keycap>
                  <span className="pl-0.5">close</span>
                </span>
              </div>
              <span className="lowercase sm:ml-auto">
                {filteredItems.length} {filteredItems.length === 1 ? 'option' : 'options'}
              </span>
            </div>
            </motion.div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
