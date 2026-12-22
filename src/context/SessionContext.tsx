import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { ExamTimetableItem, StudentUserResponse, TimetableResponse } from '../api/types';
import { apiClient } from '../api/client';
import { defaultCache } from '../api/cache';
import { getDayOrderForDate } from '../data/academicCalendar';
import { stripEmployeeId } from '../utils/facultyMatcher';
import {
  loadExamSyncMeta,
  loadStoredExams,
  saveStoredExams,
} from '../utils/examSchedule';
import {
  SavedAccount,
  buildSavedAccount,
  deriveNetIdFromUser,
  loadSavedAccounts,
  upsertSavedAccount,
  removeSavedAccount,
} from '../utils/accountManager';

export type ThemeGroup = 'dark' | 'light' | 'editorial' | 'tactile';

export type ThemeMode =
  | 'oled'
  | 'batman'
  | 'slate'
  | 'espresso'
  | 'nordic'
  | 'forest-ink'
  | 'midnight-plum'
  | 'barbie'
  | 'tropicana'
  | 'matcha'
  | 'blue-ice'
  | 'banana'
  | 'lavender'
  | 'oat-milk'
  | 'sage-clay'
  | 'sakura'
  | 'light'
  | 'editorial-brutalist'
  | 'swiss-grid'
  | 'dark-zine'
  | 'broadsheet'
  | 'blueprint'
  | 'graph-paper'
  | 'risograph'
  | 'amber-crt'
  | 'e-ink';

export const THEME_LIST: ThemeMode[] = [
  'oled',
  'batman',
  'slate',
  'espresso',
  'nordic',
  'forest-ink',
  'midnight-plum',
  'barbie',
  'tropicana',
  'matcha',
  'blue-ice',
  'banana',
  'lavender',
  'oat-milk',
  'sage-clay',
  'sakura',
  'light',
  'editorial-brutalist',
  'swiss-grid',
  'dark-zine',
  'broadsheet',
  'blueprint',
  'graph-paper',
  'risograph',
  'amber-crt',
  'e-ink'
];

export const DARK_THEMES: ThemeMode[] = [
  'oled',
  'batman',
  'slate',
  'espresso',
  'nordic',
  'forest-ink',
  'midnight-plum',
  'dark-zine',
  'blueprint',
  'amber-crt'
];

export const applyThemeToDOM = (newTheme: ThemeMode) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  THEME_LIST.forEach((t) => {
    root.classList.remove(`theme-${t}`);
  });
  ['obsidian', 'midnight', 'emerald', 'sunset', 'amber', 'glacier', 'violet'].forEach((t) => {
    root.classList.remove(`theme-${t}`);
  });

  if (DARK_THEMES.includes(newTheme)) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.classList.add(`theme-${newTheme}`);
  if (THEME_DETAILS[newTheme]) {
    root.setAttribute?.('data-theme-group', THEME_DETAILS[newTheme].group);
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme && THEME_DETAILS[newTheme]) {
    metaTheme.setAttribute('content', THEME_DETAILS[newTheme].previewBg);
  }
};

export interface ThemeInfo {
  id: ThemeMode;
  name: string;
  desc: string;
  accent: string;
  previewBg: string;
  isDark: boolean;
  group: ThemeGroup;
}

export const THEME_DETAILS: Record<ThemeMode, ThemeInfo> = {
  oled: { id: 'oled', name: 'oled black', desc: 'darkness, imprisoning me', accent: '#FFFFFF', previewBg: '#000000', isDark: true, group: 'dark' },
  batman: { id: 'batman', name: 'batman', desc: 'i\'m batman', accent: '#71717A', previewBg: '#000000', isDark: true, group: 'dark' },
  slate: { id: 'slate', name: 'slate dark', desc: 'classic gray dark mode', accent: '#E4E4E7', previewBg: '#121214', isDark: true, group: 'dark' },
  espresso: { id: 'espresso', name: 'espresso', desc: 'dark roast & warm crema', accent: '#D4A373', previewBg: '#140F0C', isDark: true, group: 'dark' },
  nordic: { id: 'nordic', name: 'nordic night', desc: 'arctic slate & glacier', accent: '#38BDF8', previewBg: '#0D1422', isDark: true, group: 'dark' },
  'forest-ink': { id: 'forest-ink', name: 'forest ink', desc: 'deep pine & moss', accent: '#9AC495', previewBg: '#0B130F', isDark: true, group: 'dark' },
  'midnight-plum': { id: 'midnight-plum', name: 'midnight plum', desc: 'velvet aubergine & rose', accent: '#E08DA6', previewBg: '#130C16', isDark: true, group: 'dark' },
  barbie: { id: 'barbie', name: 'barbie', desc: 'i\'m a barbie girl', accent: '#EC4899', previewBg: '#FCE7F3', isDark: false, group: 'light' },
  tropicana: { id: 'tropicana', name: 'tropicana', desc: 'light orange theme', accent: '#F97316', previewBg: '#FFEDD5', isDark: false, group: 'light' },
  matcha: { id: 'matcha', name: 'matcha', desc: 'not performative at all', accent: '#16A34A', previewBg: '#DCFCE7', isDark: false, group: 'light' },
  'blue-ice': { id: 'blue-ice', name: 'blue ice', desc: 'light blue theme', accent: '#0EA5E9', previewBg: '#E0F2FE', isDark: false, group: 'light' },
  banana: { id: 'banana', name: 'banana oo-na-na', desc: 'half of  my heart is in banana', accent: '#EAB308', previewBg: '#FEF9C3', isDark: false, group: 'light' },
  lavender: { id: 'lavender', name: 'lavender haze', desc: 'soft lilac daydream', accent: '#7C3AED', previewBg: '#F3E8FF', isDark: false, group: 'light' },
  'oat-milk': { id: 'oat-milk', name: 'oat milk', desc: 'warm cream & caramel', accent: '#B25634', previewBg: '#F2ECE2', isDark: false, group: 'light' },
  'sage-clay': { id: 'sage-clay', name: 'sage & clay', desc: 'eucalyptus & terracotta', accent: '#B05E3E', previewBg: '#E6EBE3', isDark: false, group: 'light' },
  sakura: { id: 'sakura', name: 'sakura paper', desc: 'muted blush & mulberry', accent: '#BE4B6E', previewBg: '#F7ECEF', isDark: false, group: 'light' },
  light: { id: 'light', name: 'minimal light', desc: 'apple monochrome daylight', accent: '#111111', previewBg: '#FAFAFA', isDark: false, group: 'light' },
  'editorial-brutalist': { id: 'editorial-brutalist', name: 'brutalist', desc: 'bold ink outlines & cobalt', accent: '#2563EB', previewBg: '#F4F1EA', isDark: false, group: 'editorial' },
  'swiss-grid': { id: 'swiss-grid', name: 'swiss grid', desc: 'flat poster rules & orange', accent: '#D93200', previewBg: '#F6F5F0', isDark: false, group: 'editorial' },
  'dark-zine': { id: 'dark-zine', name: 'dark zine', desc: 'matte charcoal & acid lime', accent: '#CCFF00', previewBg: '#0E0E0E', isDark: true, group: 'editorial' },
  broadsheet: { id: 'broadsheet', name: 'broadsheet', desc: 'newsprint rules & oxblood', accent: '#7F1D1D', previewBg: '#F8F4EC', isDark: false, group: 'editorial' },
  blueprint: { id: 'blueprint', name: 'blueprint', desc: 'drafting blue & grid lines', accent: '#38BDF8', previewBg: '#0A2463', isDark: true, group: 'tactile' },
  'graph-paper': { id: 'graph-paper', name: 'graph paper', desc: 'dot grid & fountain ink', accent: '#1D4ED8', previewBg: '#FAF8F2', isDark: false, group: 'tactile' },
  risograph: { id: 'risograph', name: 'risograph', desc: 'indigo ink & fluorescent pink', accent: '#C82274', previewBg: '#FAF6EE', isDark: false, group: 'tactile' },
  'amber-crt': { id: 'amber-crt', name: 'amber crt', desc: 'warm phosphor & subtle scan', accent: '#F59E0B', previewBg: '#0C0A08', isDark: true, group: 'tactile' },
  'e-ink': { id: 'e-ink', name: 'e-ink', desc: 'matte paper & pure ink', accent: '#181818', previewBg: '#ECEAE4', isDark: false, group: 'tactile' }
};

export interface CurrentTimeState {
  hours: number;
  minutes: number;
  formattedTime: string;
}

export interface LiveSyncEvent {
  version: number;
  source: 'login' | 'revalidate' | 'refresh';
  snapshot: StudentUserResponse;
}

export type AppTab = 'overview' | 'attendance' | 'timetable' | 'marks' | 'calendar' | 'exam-timetable' | 'notes' | 'faculty';

export interface NavRequest {
  tab: AppTab;
  seq: number;
  skipSectionScroll?: boolean;
}

interface SessionContextType {
  user: StudentUserResponse | null;
  timetable: TimetableResponse | null;
  examTimetable: ExamTimetableItem[];
  examLastCheckedAt: number | null;
  examSyncSource: 'campusweb' | 'manual' | 'import' | 'default' | null;
  isSyncingExams: boolean;
  examSyncError: string | null;
  examNeedsStudentPortalAuth: boolean;
  syncExamTimetable: (forceRefresh?: boolean, targetUser?: StudentUserResponse | null) => Promise<{ success: boolean; message?: string }>;
  saveExamScheduleLocal: (exams: ExamTimetableItem[], source?: 'campusweb' | 'manual' | 'import' | 'default') => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  setActiveTabFromScroll: (tab: AppTab) => void;
  navRequest: NavRequest | null;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  cycleTheme: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  isLoading: boolean;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncEvent?: LiveSyncEvent | null;
  error: string | null;
  isAcademiaActive: boolean;
  isStudentPortalActive: boolean;
  login: (netId: string, pass: string) => Promise<{ success: boolean; message?: string }>;
  loginStudentPortal: (pass: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
  savedAccounts: SavedAccount[];
  switchAccount: (netId: string) => Promise<{ success: boolean; message?: string }>;
  removeAccount: (netId: string) => void;
  addAccountLogin: (netId: string, pass: string) => Promise<{ success: boolean; message?: string }>;
  isAccountManagerOpen: boolean;
  setIsAccountManagerOpen: (open: boolean) => void;
  refreshData: () => Promise<void>;
  currentDayOrder: number;
  isHoliday: boolean;
  holidayName?: string;
  todayDateStr: string;
  simulatedDate: string | null;
  setSimulatedDate: (d: string | null) => void;
  simulatedTime: string | null;
  setSimulatedTime: (t: string | null) => void;
  resetSimulation: () => void;
  isSimulated: boolean;
  currentTime: CurrentTimeState;
  inspectedNotesSubjectId: string | null;
  setInspectedNotesSubjectId: (id: string | null) => void;
  openNotesSubject: (subjectIdOrCode: string) => void;
  facultySearchQuery: string | null;
  setFacultySearchQuery: (query: string | null) => void;
  openFaculty: (facultyName: string) => void;
  focusedCourseCode: string | null;
  setFocusedCourseCode: (code: string | null) => void;
  openCourseAttendance: (courseCode: string) => void;
  openCourseMarks: (courseCode: string) => void;
  attendanceTargetPercent: number;
  setAttendanceTargetPercent: (target: number) => void;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Synchronous instant rehydration from persistent storage (strictly dynamic per user)
  const [user, setUser] = useState<StudentUserResponse | null>(() => {
    try {
      const cached = defaultCache.get<StudentUserResponse>('user_snapshot');
      return cached.data || null;
    } catch {
      return null;
    }
  });

  const [timetable, setTimetable] = useState<TimetableResponse | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        // Clear poisoned legacy cache keys from localStorage
        ['timetable_1', 'timetable_2', 'timetable_v2_1', 'timetable_v2_2', 'timetable_v3_1', 'timetable_v3_2'].forEach((k) => {
          try {
            window.localStorage.removeItem(`srm_academia_${k}`);
          } catch { }
        });
      }
      const cached = defaultCache.get<TimetableResponse>('timetable_v4_2') || defaultCache.get<TimetableResponse>('timetable_v4_1');
      if (
        cached &&
        cached.data &&
        cached.data.days &&
        cached.data.days[1] &&
        cached.data.days[1].length === 12 &&
        Object.values(cached.data.days).some((slots) => slots.some((s) => s.courseCode && s.courseCode !== '-'))
      ) {
        return cached.data;
      }
      return null;
    } catch {
      return null;
    }
  });

  const [isStudentPortalActive, setIsStudentPortalActive] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return Boolean(window.localStorage.getItem('srm_sp_session'));
    }
    return false;
  });

  const getStudentScopeId = (u: StudentUserResponse | null | undefined): string | null => {
    if (!u) return null;
    if (u.profile?.regNo) return u.profile.regNo;
    if (u.profile?.email) return u.profile.email.split('@')[0];
    return null;
  };

  const [examTimetable, setExamTimetable] = useState<ExamTimetableItem[]>(() => {
    try {
      const cachedUser = defaultCache.get<StudentUserResponse>('user_snapshot')?.data;
      return loadStoredExams(getStudentScopeId(cachedUser));
    } catch {
      return [];
    }
  });
  const [examLastCheckedAt, setExamLastCheckedAt] = useState<number | null>(() => {
    try {
      const cachedUser = defaultCache.get<StudentUserResponse>('user_snapshot')?.data;
      return loadExamSyncMeta(getStudentScopeId(cachedUser))?.lastCheckedAt ?? null;
    } catch {
      return null;
    }
  });
  const [examSyncSource, setExamSyncSource] = useState<'campusweb' | 'manual' | 'import' | 'default' | null>(() => {
    try {
      const cachedUser = defaultCache.get<StudentUserResponse>('user_snapshot')?.data;
      return loadExamSyncMeta(getStudentScopeId(cachedUser))?.source ?? null;
    } catch {
      return null;
    }
  });
  const [isSyncingExams, setIsSyncingExams] = useState(false);
  const [examSyncError, setExamSyncError] = useState<string | null>(null);
  const [examNeedsStudentPortalAuth, setExamNeedsStudentPortalAuth] = useState(false);

  const [activeTab, setActiveTabState] = useState<AppTab>('overview');
  const [navRequest, setNavRequest] = useState<NavRequest | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => loadSavedAccounts());
  const [isAccountManagerOpen, setIsAccountManagerOpen] = useState(false);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = window.localStorage.getItem('cw_theme_v3') as ThemeMode;
      if (savedTheme && THEME_LIST.includes(savedTheme)) return savedTheme;
      const legacyTheme = window.localStorage.getItem('cw_theme');
      if (legacyTheme === 'dark') return 'oled';
      if (legacyTheme === 'light') return 'light';
    }
    return 'light'; // Default to crisp, modern Light Mode
  });
  const isDarkMode = DARK_THEMES.includes(theme);

  const applyThemeTransition = useCallback((nextTheme: ThemeMode) => {
    if (typeof document === 'undefined') {
      applyThemeToDOM(nextTheme);
      setThemeState(nextTheme);
      return;
    }
    const root = document.documentElement;
    if ('startViewTransition' in document) {
      const vtX = Number(root.style.getPropertyValue('--vt-x').replace('px', '')) || window.innerWidth / 2;
      const vtY = Number(root.style.getPropertyValue('--vt-y').replace('px', '')) || window.innerHeight - 40;
      const maxRadius = Math.hypot(
        Math.max(vtX, window.innerWidth - vtX),
        Math.max(vtY, window.innerHeight - vtY)
      );
      root.style.setProperty('--vt-r', `${Math.ceil(maxRadius)}px`);
      (document as any).startViewTransition(() => {
        applyThemeToDOM(nextTheme);
        flushSync(() => {
          setThemeState(nextTheme);
        });
      });
    } else {
      root.classList.add('theme-transitioning');
      applyThemeToDOM(nextTheme);
      setThemeState(nextTheme);
      window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
      }, 360);
    }
  }, []);

  const setTheme = useCallback((newTheme: ThemeMode) => {
    applyThemeTransition(newTheme);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('cw_theme_v3', newTheme);
        window.localStorage.setItem('cw_theme', DARK_THEMES.includes(newTheme) ? 'dark' : 'light');
      } catch { }
    }
  }, [applyThemeTransition]);

  const cycleTheme = useCallback(() => {
    const currIdx = THEME_LIST.indexOf(theme);
    const nextTheme = THEME_LIST[(currIdx + 1) % THEME_LIST.length];
    setTheme(nextTheme);
  }, [theme, setTheme]);

  const toggleDarkMode = useCallback(() => {
    setTheme(DARK_THEMES.includes(theme) ? 'light' : 'oled');
  }, [theme, setTheme]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(() => {
    const cached = defaultCache.get<StudentUserResponse>('user_snapshot');
    return cached.lastFetched ? new Date(cached.lastFetched) : null;
  });
  const [syncEvent, setSyncEvent] = useState<LiveSyncEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspectedNotesSubjectId, setInspectedNotesSubjectId] = useState<string | null>(null);
  const [facultySearchQuery, setFacultySearchQuery] = useState<string | null>(null);
  const [focusedCourseCode, setFocusedCourseCode] = useState<string | null>(null);

  const [attendanceTargetPercent, setAttendanceTargetPercentState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('srm_attendance_target');
      if (saved) {
        const parsed = Number(saved);
        if (!isNaN(parsed) && parsed >= 50 && parsed <= 99) {
          return parsed;
        }
      }
    }
    return 75;
  });

  const setAttendanceTargetPercent = useCallback((target: number) => {
    const clamped = Math.max(50, Math.min(99, Math.round(target)));
    setAttendanceTargetPercentState(clamped);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('srm_attendance_target', String(clamped));
    }
  }, []);

  const setActiveTab = useCallback((tab: AppTab) => {
    setActiveTabState(tab);
    setFocusedCourseCode(null);
    setNavRequest((prev) => ({ tab, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const setActiveTabFromScroll = useCallback((tab: AppTab) => {
    setActiveTabState(tab);
  }, []);

  const openNotesSubject = useCallback((subjectIdOrCode: string) => {
    setActiveTabState('notes');
    setInspectedNotesSubjectId(subjectIdOrCode);
    setNavRequest((prev) => ({ tab: 'notes', seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const openCourseAttendance = useCallback((courseCode: string) => {
    setActiveTabState('attendance');
    setFocusedCourseCode(courseCode);
    setNavRequest((prev) => ({ tab: 'attendance', seq: (prev?.seq ?? 0) + 1, skipSectionScroll: true }));
  }, []);

  const openCourseMarks = useCallback((courseCode: string) => {
    setActiveTabState('marks');
    setFocusedCourseCode(courseCode);
    setNavRequest((prev) => ({ tab: 'marks', seq: (prev?.seq ?? 0) + 1, skipSectionScroll: true }));
  }, []);

  const openFaculty = useCallback((facultyName: string) => {
    if (!facultyName) return;
    const cleanName = stripEmployeeId(facultyName)
      .replace(/\s*\((theory|lab|batch\s*\d+)\)\s*/gi, '')
      .trim();
    setFacultySearchQuery(cleanName);
    setActiveTabState('faculty');
    setNavRequest((prev) => ({ tab: 'faculty', seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  // Developer simulation state for testing specific dates, times and scenarios (persists in sessionStorage)
  const [simulatedDate, setSimulatedDateState] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.sessionStorage.getItem('srm_sim_date');
      } catch {
        return null;
      }
    }
    return null;
  });

  const [simulatedTime, setSimulatedTimeState] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.sessionStorage.getItem('srm_sim_time');
      } catch {
        return null;
      }
    }
    return null;
  });

  const setSimulatedDate = useCallback((d: string | null) => {
    setSimulatedDateState(d);
    if (typeof window !== 'undefined') {
      try {
        if (d) window.sessionStorage.setItem('srm_sim_date', d);
        else window.sessionStorage.removeItem('srm_sim_date');
      } catch { }
    }
  }, []);

  const setSimulatedTime = useCallback((t: string | null) => {
    setSimulatedTimeState(t);
    if (typeof window !== 'undefined') {
      try {
        if (t) window.sessionStorage.setItem('srm_sim_time', t);
        else window.sessionStorage.removeItem('srm_sim_time');
      } catch { }
    }
  }, []);

  const resetSimulation = useCallback(() => {
    setSimulatedDate(null);
    setSimulatedTime(null);
  }, [setSimulatedDate, setSimulatedTime]);

  const isSimulated = Boolean(simulatedDate || simulatedTime);

  // Live system minutes for time progression
  const [liveMinutes, setLiveMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    if (simulatedTime) return;
    const interval = setInterval(() => {
      const now = new Date();
      setLiveMinutes(now.getHours() * 60 + now.getMinutes());
    }, 10000);
    return () => clearInterval(interval);
  }, [simulatedTime]);

  const currentTime = React.useMemo<CurrentTimeState>(() => {
    if (simulatedTime) {
      const [h, m] = simulatedTime.split(':').map(Number);
      const hours = isNaN(h) ? 12 : h;
      const minutes = isNaN(m) ? 0 : m;
      const formattedTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      return { hours, minutes, formattedTime };
    }
    const hours = Math.floor(liveMinutes / 60);
    const minutes = liveMinutes % 60;
    const formattedTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    return { hours, minutes, formattedTime };
  }, [simulatedTime, liveMinutes]);

  // Dynamically resolve today's date & day order / holiday status (respects developer simulation)
  const todayDateStr = React.useMemo(() => {
    if (simulatedDate) return simulatedDate;
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, [simulatedDate]);

  const todayStatus = React.useMemo(() => {
    return getDayOrderForDate(todayDateStr);
  }, [todayDateStr]);

  const currentDayOrder = todayStatus.isWorkingDay ? todayStatus.dayOrder : 0;
  const isHoliday = !todayStatus.isWorkingDay;
  const holidayName = todayStatus.holidayName;

  // Sync active theme class on <html> and persist preference
  useEffect(() => {
    applyThemeToDOM(theme);
  }, [theme]);

  const saveExamScheduleLocal = useCallback(
    (nextExams: ExamTimetableItem[], source: 'campusweb' | 'manual' | 'import' | 'default' = 'manual') => {
      const scopeId = getStudentScopeId(user);
      const checkedAt = Date.now();
      setExamTimetable(nextExams);
      setExamLastCheckedAt(checkedAt);
      setExamSyncSource(source);
      saveStoredExams(nextExams, scopeId, { source, lastCheckedAt: checkedAt });
    },
    [user]
  );

  const syncExamTimetable = useCallback(
    async (forceRefresh = false, targetUser?: StudentUserResponse | null) => {
      const activeUser = targetUser ?? user;
      const scopeId = getStudentScopeId(activeUser);
      const sessionInfo = apiClient.getSessionInfo();
      const rawNetId =
        sessionInfo.netId ||
        (activeUser?.profile?.email ? activeUser.profile.email.split('@')[0] : '') ||
        activeUser?.profile?.regNo ||
        '';
      if (!rawNetId && !sessionInfo.isAuthenticated) {
        return { success: false, message: 'sign in to sync exams from student portal.' };
      }

      if (activeUser?.studentPortalLoginRequired && !sessionInfo.isStudentPortalAuthenticated) {
        setExamNeedsStudentPortalAuth(true);
        setExamSyncError(null);
        return { success: false, message: 'student portal login required to sync exam timetable.' };
      }

      setIsSyncingExams(true);
      setExamSyncError(null);
      try {
        const backlogCodes = new Set<string>(
          (activeUser?.attendance || [])
            .filter((c) => c.regnType && /arrear|backlog|repeat|supp|reappear/i.test(c.regnType))
            .map((c) => c.courseCode.trim().toUpperCase())
        );
        const res = await apiClient.fetchExamTimetable({
          netId: rawNetId,
          forceRefresh,
          currentSemester: activeUser?.profile?.semester ?? null,
          backlogCourseCodes: backlogCodes,
        });
        const checkedAt = res.fetchedAt ?? Date.now();
        setExamTimetable(res.exams);
        setExamLastCheckedAt(checkedAt);
        setExamSyncSource('campusweb');
        setExamNeedsStudentPortalAuth(false);
        setExamSyncError(null);
        saveStoredExams(res.exams, scopeId, { source: 'campusweb', lastCheckedAt: checkedAt });
        return { success: true };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'STUDENT_PORTAL_AUTH_REQUIRED') {
          setExamNeedsStudentPortalAuth(true);
          setExamSyncError(null);
          return { success: false, message: 'your student portal session needs to be renewed.' };
        }
        if (msg === 'EXAM_TIMETABLE_UNAVAILABLE') {
          setExamNeedsStudentPortalAuth(false);
          setExamSyncError('exam timetables are not available yet. try again later.');
          return { success: false, message: 'exam timetables not available yet.' };
        }
        setExamSyncError(msg || 'could not update exam timetable right now.');
        return { success: false, message: msg };
      } finally {
        setIsSyncingExams(false);
      }
    },
    [user]
  );

  // Ensure an already-authenticated user from before multi-account support is saved immediately
  useEffect(() => {
    if (!user) return;
    const sessionInfo = apiClient.getSessionInfo();
    if (!sessionInfo.sessionToken) return;
    const next = upsertSavedAccount(
      buildSavedAccount(
        user,
        {
          sessionToken: sessionInfo.sessionToken,
          csrfToken: sessionInfo.csrfToken,
          netId: sessionInfo.netId,
          spSessionId: sessionInfo.spSessionId,
        },
        timetable
      )
    );
    setSavedAccounts(next);
  }, []);

  // Background silent revalidation on mount (never blocks UI or wipes valid cached state)
  useEffect(() => {
    const backgroundRevalidate = async () => {
      const sessionInfo = apiClient.getSessionInfo();
      if (!sessionInfo.isAuthenticated) {
        return;
      }

      try {
        // Fetch live snapshot on refresh so real marks/attendance updates are detected
        const userData = await apiClient.fetchUser(true);
        const ttData = await apiClient.fetchTimetable(
          userData.profile?.batch ? Number(userData.profile.batch) : 2,
          false
        );
        setUser(userData);
        setTimetable(ttData);
        setLastSyncedAt(new Date());
        if (sessionInfo.sessionToken) {
          setSavedAccounts(
            upsertSavedAccount(
              buildSavedAccount(userData, apiClient.getSessionInfo() as { sessionToken: string; csrfToken?: string | null; netId?: string | null; spSessionId?: string | null }, ttData)
            )
          );
        }
        setSyncEvent((prev) => ({
          version: (prev?.version ?? 0) + 1,
          source: 'revalidate',
          snapshot: userData,
        }));
        // Non-blocking background sync of ALL CampusWeb exams (incl. backlogs & seats)
        void syncExamTimetable(false, userData);
      } catch (err: unknown) {
        // ONLY clear session if server explicitly rejected auth credentials (401 Unauthorized)
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          apiClient.clearSession();
          setUser(null);
          setTimetable(null);
          setExamTimetable([]);
          setIsStudentPortalActive(false);
        }
        // If it was a network drop, 503, or offline, KEEP THE STUDENT LOGGED IN with their cached data!
      }
    };

    backgroundRevalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (netId: string, pass: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.login(netId, pass);
      if (res.success && res.user) {
        setUser(res.user);
        setSyncEvent((prev) => ({
          version: (prev?.version ?? 0) + 1,
          source: 'login',
          snapshot: res.user!,
        }));
        const tt = await apiClient.fetchTimetable(res.user.profile.batch ? Number(res.user.profile.batch) : 2, false);
        setTimetable(tt);
        setLastSyncedAt(new Date());
        const sessionInfo = apiClient.getSessionInfo();
        if (sessionInfo.sessionToken) {
          setSavedAccounts(
            upsertSavedAccount(
              buildSavedAccount(res.user, {
                sessionToken: sessionInfo.sessionToken,
                csrfToken: sessionInfo.csrfToken,
                netId: sessionInfo.netId,
                spSessionId: sessionInfo.spSessionId,
              }, tt)
            )
          );
        }
        // Hydrate this student's cached exams immediately, then sync live from Student Portal
        const scopeId = getStudentScopeId(res.user);
        const stored = loadStoredExams(scopeId);
        const meta = loadExamSyncMeta(scopeId);
        setExamTimetable(stored);
        setExamLastCheckedAt(meta?.lastCheckedAt ?? null);
        setExamSyncSource(meta?.source ?? null);
        setExamNeedsStudentPortalAuth(false);
        setExamSyncError(null);
        void syncExamTimetable(false, res.user);
        return { success: true };
      } else {
        setError(res.message || 'Login failed. Check your credentials.');
        return { success: false, message: res.message || 'Invalid credentials' };
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      return { success: false, message };
    } finally {
      setIsLoading(false);
    }
  };

  const addAccountLogin = async (netId: string, pass: string) => {
    setError(null);
    try {
      const res = await apiClient.login(netId, pass);
      if (res.success && res.user) {
        const tt = await apiClient.fetchTimetable(res.user.profile.batch ? Number(res.user.profile.batch) : 2, true).catch(() => null);
        setUser(res.user);
        setTimetable(tt);
        setLastSyncedAt(new Date());
        const sessionInfo = apiClient.getSessionInfo();
        if (sessionInfo.sessionToken) {
          setSavedAccounts(
            upsertSavedAccount(
              buildSavedAccount(res.user, {
                sessionToken: sessionInfo.sessionToken,
                csrfToken: sessionInfo.csrfToken,
                netId: sessionInfo.netId,
                spSessionId: sessionInfo.spSessionId,
              }, tt)
            )
          );
        }
        const scopeId = getStudentScopeId(res.user);
        const stored = loadStoredExams(scopeId);
        const meta = loadExamSyncMeta(scopeId);
        setExamTimetable(stored);
        setExamLastCheckedAt(meta?.lastCheckedAt ?? null);
        setExamSyncSource(meta?.source ?? null);
        setExamNeedsStudentPortalAuth(false);
        setExamSyncError(null);
        setSyncEvent((prev) => ({
          version: (prev?.version ?? 0) + 1,
          source: 'login',
          snapshot: res.user!,
        }));
        void syncExamTimetable(false, res.user);
        return { success: true };
      }
      return { success: false, message: res.message || 'invalid credentials' };
    } catch (err: unknown) {
      return { success: false, message: err instanceof Error ? err.message : 'could not sign in' };
    }
  };

  const switchAccount = async (targetNetId: string) => {
    const normalized = targetNetId.split('@')[0].trim().toLowerCase();
    const target = savedAccounts.find((a) => a.netId === normalized);
    if (!target) {
      return { success: false, message: 'saved account not found.' };
    }

    // Persist current account's freshest snapshot/timetable before leaving it
    const currentSession = apiClient.getSessionInfo();
    if (user && currentSession.sessionToken) {
      upsertSavedAccount(
        buildSavedAccount(user, {
          sessionToken: currentSession.sessionToken,
          csrfToken: currentSession.csrfToken,
          netId: currentSession.netId,
          spSessionId: currentSession.spSessionId,
        }, timetable)
      );
    }

    apiClient.clearSession();
    apiClient.setSession(target.sessionToken, target.csrfToken, target.netId);
    if (target.spSessionId) {
      apiClient.setStudentPortalSession(target.spSessionId);
      setIsStudentPortalActive(true);
    } else {
      setIsStudentPortalActive(false);
    }

    defaultCache.set('user_snapshot', target.snapshot);
    setUser(target.snapshot);
    setTimetable(target.timetable ?? null);
    setLastSyncedAt(new Date());
    setSavedAccounts(upsertSavedAccount({ ...target, lastUsedAt: Date.now() }));

    const scopeId = getStudentScopeId(target.snapshot);
    const stored = loadStoredExams(scopeId);
    const meta = loadExamSyncMeta(scopeId);
    setExamTimetable(stored);
    setExamLastCheckedAt(meta?.lastCheckedAt ?? null);
    setExamSyncSource(meta?.source ?? null);
    setExamNeedsStudentPortalAuth(false);
    setExamSyncError(null);
    setSyncEvent((prev) => ({
      version: (prev?.version ?? 0) + 1,
      source: 'revalidate',
      snapshot: target.snapshot,
    }));
    setActiveTab('overview');

    // Silent background refresh so switched account gets fresh live data
    void (async () => {
      try {
        const freshUser = await apiClient.fetchUser(true);
        const freshTt = await apiClient.fetchTimetable(
          freshUser.profile?.batch ? Number(freshUser.profile.batch) : 2,
          false
        );
        setUser(freshUser);
        setTimetable(freshTt);
        const latestSession = apiClient.getSessionInfo();
        if (latestSession.sessionToken) {
          setSavedAccounts(
            upsertSavedAccount(
              buildSavedAccount(freshUser, {
                sessionToken: latestSession.sessionToken,
                csrfToken: latestSession.csrfToken,
                netId: latestSession.netId,
                spSessionId: latestSession.spSessionId,
              }, freshTt)
            )
          );
        }
        void syncExamTimetable(false, freshUser);
      } catch {
        // Keep cached switched account snapshot if offline or upstream session expired
      }
    })();

    return { success: true };
  };

  const removeAccount = (targetNetId: string) => {
    const normalized = targetNetId.split('@')[0].trim().toLowerCase();
    const activeNetId = user ? deriveNetIdFromUser(user, apiClient.getSessionInfo().netId) : '';
    const next = removeSavedAccount(normalized);
    setSavedAccounts(next);
    if (activeNetId && normalized === activeNetId) {
      logout();
    }
  };

  const loginStudentPortal = async (password: string) => {
    if (!user) return { success: false, message: 'Please sign into Academia first' };
    setIsSyncing(true);
    try {
      const sessionInfo = apiClient.getSessionInfo();
      const netId =
        sessionInfo.netId ||
        (user.profile.email ? user.profile.email.split('@')[0] : '') ||
        user.profile.regNo ||
        'student';
      const res = await apiClient.loginStudentPortal(netId, password);
      if (res.success) {
        setIsStudentPortalActive(true);
        setExamNeedsStudentPortalAuth(false);
        void syncExamTimetable(true, user);
        return { success: true };
      } else {
        return { success: false, message: res.message || 'Student Portal login failed' };
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const logout = () => {
    apiClient.clearSession();
    setUser(null);
    setTimetable(null);
    setExamTimetable([]);
    setExamLastCheckedAt(null);
    setExamSyncSource(null);
    setExamSyncError(null);
    setExamNeedsStudentPortalAuth(false);
    setIsStudentPortalActive(false);
    setSyncEvent(null);
    setActiveTab('overview');
    setError(null);
  };

  const refreshData = useCallback(async () => {
    if (!user) return;
    setIsSyncing(true);
    setError(null);
    try {
      const userData = await apiClient.fetchUser(true);
      const ttData = await apiClient.fetchTimetable(userData.profile?.batch ? Number(userData.profile.batch) : 2, true);
      setUser(userData);
      setTimetable(ttData);
      setLastSyncedAt(new Date());
      const sessionInfo = apiClient.getSessionInfo();
      if (sessionInfo.sessionToken) {
        setSavedAccounts(
          upsertSavedAccount(
            buildSavedAccount(userData, {
              sessionToken: sessionInfo.sessionToken,
              csrfToken: sessionInfo.csrfToken,
              netId: sessionInfo.netId,
              spSessionId: sessionInfo.spSessionId,
            }, ttData)
          )
        );
      }
      setSyncEvent((prev) => ({
        version: (prev?.version ?? 0) + 1,
        source: 'refresh',
        snapshot: userData,
      }));
      void syncExamTimetable(true, userData);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
      } else {
        const message = err instanceof Error ? err.message : 'Sync unavailable';
        setError(message);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [user]);

  return (
    <SessionContext.Provider
      value={{
        user,
        timetable,
        examTimetable,
        examLastCheckedAt,
        examSyncSource,
        isSyncingExams,
        examSyncError,
        examNeedsStudentPortalAuth,
        syncExamTimetable,
        saveExamScheduleLocal,
        activeTab,
        setActiveTab,
        setActiveTabFromScroll,
        navRequest,
        theme,
        setTheme,
        cycleTheme,
        isDarkMode,
        toggleDarkMode,
        isLoading,
        isSyncing,
        lastSyncedAt,
        syncEvent,
        error,
        isAcademiaActive: Boolean(user),
        isStudentPortalActive,
        login,
        loginStudentPortal,
        logout,
        savedAccounts,
        switchAccount,
        removeAccount,
        addAccountLogin,
        isAccountManagerOpen,
        setIsAccountManagerOpen,
        refreshData,
        currentDayOrder,
        isHoliday,
        holidayName,
        todayDateStr,
        simulatedDate,
        setSimulatedDate,
        simulatedTime,
        setSimulatedTime,
        resetSimulation,
        isSimulated,
        currentTime,
        inspectedNotesSubjectId,
        setInspectedNotesSubjectId,
        openNotesSubject,
        facultySearchQuery,
        setFacultySearchQuery,
        openFaculty,
        focusedCourseCode,
        setFocusedCourseCode,
        openCourseAttendance,
        openCourseMarks,
        attendanceTargetPercent,
        setAttendanceTargetPercent
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = () => {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
};
