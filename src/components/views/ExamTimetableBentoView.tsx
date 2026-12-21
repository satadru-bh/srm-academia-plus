import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import { OFFICIAL_EXAM_TIMETABLE } from '../../data/examTimetable';
import { ExamTimetableItem } from '../../api/types';
import {
  ExamVenueNote,
  getExamCountdown,
  getExamKey,
  getExamSeatStatus,
  isBacklogExam,
  loadExamVenueNotes,
  loadStoredExams,
  matchExamsToEnrolled,
  mergeExamSchedules,
  normalizeExamDate,
  parseExamImportText,
  parseSemesterNumber,
  saveExamVenueNotes,
} from '../../utils/examSchedule';
import { getLocalTodayDateStr } from '../../api/predictor';
import {
  Clock,
  AlertCircle,
  Edit3,
  X,
  RotateCcw,
  Plus,
  Upload,
  Search,
  MapPin,
  RefreshCw,
  Lock,
} from 'lucide-react';
import {
  InteractiveBentoCard,
  SpringPress,
} from '../common/motion';

type ExamFilter = 'all' | 'current' | 'backlog' | 'tba';

function formatRelativeCheckedTime(timestamp: number | null): string {
  if (!timestamp) return '';
  const diffMin = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMin < 1) return 'checked just now';
  if (diffMin === 1) return 'checked 1m ago';
  if (diffMin < 60) return `checked ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `checked ${diffHr}h ago`;
  return `checked ${Math.floor(diffHr / 24)}d ago`;
}

function getExamDisplayDate(ex: ExamTimetableItem): string {
  const normalized = normalizeExamDate(ex.examDate);
  if (!normalized || ex.scheduled === false) return 'tba';
  return normalized;
}

function getExamSortMs(ex: ExamTimetableItem): number {
  const normalized = normalizeExamDate(ex.examDate);
  if (!normalized || ex.scheduled === false) return Number.POSITIVE_INFINITY;
  const d = new Date(`${normalized}T00:00:00`);
  return Number.isNaN(d.getTime()) ? Number.POSITIVE_INFINITY : d.getTime();
}

export const ExamTimetableBentoView: React.FC = () => {
  const session = useSession();
  const {
    user,
    timetable,
    todayDateStr,
    examTimetable = [],
    examLastCheckedAt = null,
    examSyncSource = null,
    isSyncingExams = false,
    examSyncError = null,
    examNeedsStudentPortalAuth = false,
    syncExamTimetable,
    saveExamScheduleLocal,
    loginStudentPortal,
  } = session;

  const baseDateStr = todayDateStr || getLocalTodayDateStr();
  const shouldReduceMotion = useReducedMotion();
  const studentScopeId =
    user?.profile?.regNo ||
    (user?.profile?.email ? user.profile.email.split('@')[0] : null);
  const currentSemester = user?.profile?.semester ?? null;

  const [fallbackExams, setFallbackExams] = useState<ExamTimetableItem[]>(() => {
    const stored = loadStoredExams(studentScopeId);
    return stored.length > 0 ? stored : OFFICIAL_EXAM_TIMETABLE.exams;
  });

  // Trust CampusWeb response verbatim whenever synced, else stored/default fallback
  const exams =
    examSyncSource === 'campusweb' || examTimetable.length > 0
      ? examTimetable
      : fallbackExams;

  const [venueNotes, setVenueNotes] = useState<Record<string, ExamVenueNote>>(() =>
    loadExamVenueNotes(studentScopeId)
  );

  // Reload per-student venue notes when student changes
  useEffect(() => {
    setVenueNotes(loadExamVenueNotes(studentScopeId));
    const stored = loadStoredExams(studentScopeId);
    if (stored.length > 0) {
      setFallbackExams(stored);
    }
  }, [studentScopeId]);

  const [activeFilter, setActiveFilter] = useState<ExamFilter>('all');
  const [onlyMyCourses, setOnlyMyCourses] = useState(false);
  const [seatQuery, setSeatQuery] = useState('');

  // Student Portal inline renew/unlock state
  const [spPassword, setSpPassword] = useState('');
  const [spAuthMsg, setSpAuthMsg] = useState<string | null>(null);
  const [isUnlockingSp, setIsUnlockingSp] = useState(false);

  // Editor & Import Modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingExams, setEditingExams] = useState<ExamTimetableItem[]>(exams);
  const [editingVenueNotes, setEditingVenueNotes] = useState<Record<string, ExamVenueNote>>(venueNotes);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [newExamCode, setNewExamCode] = useState('');
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamSemester, setNewExamSemester] = useState(String(user?.profile?.semester || ''));
  const [newExamSlot, setNewExamSlot] = useState('-');
  const [newExamDate, setNewExamDate] = useState('');
  const [newExamSession, setNewExamSession] = useState<'FN' | 'AN'>('AN');
  const [newExamIsBacklog, setNewExamIsBacklog] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditingExams(exams);
    setEditingVenueNotes(venueNotes);
  }, [exams, venueNotes]);

  const backlogCourseCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const c of user?.attendance || []) {
      if (c.regnType && /arrear|backlog|repeat|supp|reappear|improvement/i.test(c.regnType)) {
        codes.add(c.courseCode.trim().toUpperCase());
      }
    }
    return codes;
  }, [user?.attendance]);

  const enrichedExams = useMemo(() => {
    const matched = matchExamsToEnrolled(exams, user?.attendance || [], timetable || null);
    return matched.map((entry) => {
      const ex = entry.exam;
      const key = getExamKey(ex);
      const isBacklog = isBacklogExam(ex, currentSemester, backlogCourseCodes);
      const isScheduled =
        ex.scheduled !== false &&
        Boolean(normalizeExamDate(ex.examDate) && /^\d{4}-\d{2}-\d{2}$/.test(normalizeExamDate(ex.examDate)));
      const note = venueNotes[key] ?? venueNotes[ex.courseCode];
      const seatStatus = getExamSeatStatus(ex, note, baseDateStr);
      const countdown = getExamCountdown(ex.examDate, baseDateStr);
      return {
        ...entry,
        key,
        isBacklog,
        isScheduled,
        note,
        seatStatus,
        countdown,
      };
    });
  }, [exams, user?.attendance, timetable, currentSemester, backlogCourseCodes, venueNotes, baseDateStr]);

  const summary = useMemo(() => {
    const total = enrichedExams.length;
    const backlogCount = enrichedExams.filter((e) => e.isBacklog).length;
    const tbaCount = enrichedExams.filter((e) => !e.isScheduled).length;
    const currentCount = total - backlogCount;
    const seatsDueCount = enrichedExams.filter((e) => e.seatStatus.isActionable).length;
    const enrolledCount = enrichedExams.filter((e) => e.isEnrolled).length;
    const myCoursesCount = enrichedExams.filter((e) => e.isEnrolled || e.isBacklog).length;
    const monthLabel = enrichedExams.find((e) => e.exam.month)?.exam.month || '';
    return { total, backlogCount, tbaCount, currentCount, seatsDueCount, enrolledCount, myCoursesCount, monthLabel };
  }, [enrichedExams]);

  const filteredExams = useMemo(() => {
    const q = seatQuery.trim().toLowerCase();
    return enrichedExams
      .filter((entry) => {
        if (activeFilter === 'backlog') return entry.isBacklog;
        if (activeFilter === 'current') return !entry.isBacklog;
        if (activeFilter === 'tba') return !entry.isScheduled;
        return true;
      })
      // Never hide backlog/arrear exams when toggling "my courses"
      .filter((entry) => (!onlyMyCourses ? true : entry.isEnrolled || entry.isBacklog))
      .filter((entry) => {
        if (!q) return true;
        const { exam: ex, seatStatus, isBacklog } = entry;
        const haystack = [
          ex.courseCode,
          ex.courseTitle,
          ex.slot,
          ex.semester,
          ex.month,
          seatStatus.hall,
          seatStatus.formattedHall,
          seatStatus.seat,
          isBacklog ? 'backlog arrear' : 'regular',
          !entry.isScheduled ? 'tba unscheduled' : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const diff = getExamSortMs(a.exam) - getExamSortMs(b.exam);
        if (diff !== 0) return diff;
        return a.exam.courseCode.localeCompare(b.exam.courseCode);
      });
  }, [enrichedExams, activeFilter, onlyMyCourses, seatQuery]);

  const scheduledExams = useMemo(() => filteredExams.filter((e) => e.isScheduled), [filteredExams]);
  const tbaExams = useMemo(() => filteredExams.filter((e) => !e.isScheduled), [filteredExams]);

  // Next upcoming scheduled exam (prefer first non-past scheduled, else first scheduled)
  const nextExamEntry = useMemo(() => {
    const allScheduled = enrichedExams
      .filter((e) => e.isScheduled)
      .sort((a, b) => getExamSortMs(a.exam) - getExamSortMs(b.exam));
    const upcoming = allScheduled.find((e) => !e.countdown.isPast);
    return upcoming || allScheduled[0] || enrichedExams[0];
  }, [enrichedExams]);

  const persistExams = (nextExams: ExamTimetableItem[], source: 'manual' | 'import' | 'default') => {
    setFallbackExams(nextExams);
    if (saveExamScheduleLocal) {
      saveExamScheduleLocal(nextExams, source);
    }
  };

  const handleSaveEditor = () => {
    persistExams(editingExams, examSyncSource === 'campusweb' ? 'manual' : 'import');
    setVenueNotes(editingVenueNotes);
    saveExamVenueNotes(editingVenueNotes, studentScopeId);
    setIsEditorOpen(false);
    setShowImportPanel(false);
    setImportStatus(null);
    setImportWarnings([]);
  };

  const handleResetDefaults = () => {
    setEditingExams(OFFICIAL_EXAM_TIMETABLE.exams);
    persistExams(OFFICIAL_EXAM_TIMETABLE.exams, 'default');
    setVenueNotes({});
    setEditingVenueNotes({});
    saveExamVenueNotes({}, studentScopeId);
    setIsEditorOpen(false);
    setShowImportPanel(false);
    setImportStatus(null);
    setImportWarnings([]);
  };

  const handleRefreshExams = async () => {
    if (!syncExamTimetable) return;
    await syncExamTimetable(true);
  };

  const handleUnlockStudentPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginStudentPortal || !spPassword.trim()) return;
    setIsUnlockingSp(true);
    setSpAuthMsg(null);
    try {
      const res = await loginStudentPortal(spPassword.trim());
      if (res.success) {
        setSpPassword('');
        setSpAuthMsg(null);
      } else {
        setSpAuthMsg(res.message || 'could not sign in to student portal.');
      }
    } finally {
      setIsUnlockingSp(false);
    }
  };

  const handleDateChange = (examKey: string, date: string) => {
    setEditingExams((prev) =>
      prev.map((ex) => {
        if (getExamKey(ex) !== examKey) return ex;
        const normalized = normalizeExamDate(date);
        const isScheduled = Boolean(normalized);
        const d = isScheduled ? new Date(`${normalized}T00:00:00`) : null;
        const dayOfWeek =
          d && !Number.isNaN(d.getTime())
            ? d.toLocaleDateString('en-US', { weekday: 'long' })
            : 'TBA';
        return {
          ...ex,
          examDate: normalized,
          scheduled: isScheduled,
          dayOfWeek,
          session: isScheduled ? (ex.session || 'AN') : '',
          timeRange: isScheduled
            ? ex.timeRange && ex.timeRange !== 'TBA'
              ? ex.timeRange
              : ex.session === 'FN'
                ? '10:00 AM – 01:00 PM'
                : '02:00 PM – 05:00 PM'
            : 'TBA',
        };
      })
    );
  };

  const handleSessionChange = (examKey: string, session: 'FN' | 'AN') => {
    setEditingExams((prev) =>
      prev.map((ex) => {
        if (getExamKey(ex) !== examKey) return ex;
        const timeRange = session === 'FN' ? '10:00 AM – 01:00 PM' : '02:00 PM – 05:00 PM';
        return { ...ex, session, timeRange };
      })
    );
  };

  const handleVenueNoteChange = (examKey: string, field: 'venue' | 'seat', value: string) => {
    setEditingVenueNotes((prev) => ({
      ...prev,
      [examKey]: {
        ...prev[examKey],
        [field]: value,
      },
    }));
    setEditingExams((prev) =>
      prev.map((ex) => {
        if (getExamKey(ex) !== examKey) return ex;
        return {
          ...ex,
          [field]: value.trim() || undefined,
        };
      })
    );
  };

  const handleAddExam = () => {
    const code = newExamCode.trim().toUpperCase();
    if (!code) return;
    const normalizedDate = normalizeExamDate(newExamDate);
    const isScheduled = Boolean(normalizedDate);
    const timeRange = isScheduled
      ? newExamSession === 'FN'
        ? '10:00 AM – 01:00 PM'
        : '02:00 PM – 05:00 PM'
      : 'TBA';
    const d = isScheduled ? new Date(`${normalizedDate}T00:00:00`) : null;
    const dayOfWeek =
      d && !Number.isNaN(d.getTime())
        ? d.toLocaleDateString('en-US', { weekday: 'long' })
        : 'TBA';
    const nextItem: ExamTimetableItem = {
      courseCode: code,
      courseTitle: newExamTitle.trim() || code,
      slot: newExamSlot.trim().toUpperCase() || '-',
      semester: newExamSemester.trim() || String(user?.profile?.semester || ''),
      examDate: normalizedDate,
      dayOfWeek,
      session: isScheduled ? newExamSession : '',
      timeRange,
      scheduled: isScheduled,
      isBacklog:
        newExamIsBacklog ||
        isBacklogExam(
          { courseCode: code, semester: newExamSemester.trim() },
          currentSemester,
          backlogCourseCodes
        ),
      source: 'manual',
      examType: newExamIsBacklog ? 'Arrear' : 'Theory',
    };

    const nextKey = getExamKey(nextItem);
    if (editingExams.some((ex) => getExamKey(ex) === nextKey)) {
      setImportStatus(`${code} (${normalizedDate || 'tba'}) is already in your list.`);
      return;
    }

    setEditingExams((prev) => [...prev, nextItem]);
    setNewExamCode('');
    setNewExamTitle('');
    setNewExamDate('');
    setNewExamIsBacklog(false);
    setImportStatus(`added ${code}. click save changes to keep it.`);
  };

  const handleImportParse = (raw: string) => {
    const result = parseExamImportText(raw, currentSemester);
    setImportWarnings(result.warnings);
    if (result.exams.length === 0) {
      setImportStatus(result.warnings[0] || 'no exams found in input.');
      return;
    }
    const nextList =
      importMode === 'merge' ? mergeExamSchedules(editingExams, result.exams) : result.exams;
    setEditingExams(nextList);
    if (Object.keys(result.venueNotes).length > 0) {
      setEditingVenueNotes((prev) => ({ ...prev, ...result.venueNotes }));
    }
    const warnSuffix = result.warnings.length > 0 ? ` (${result.warnings.length} skipped)` : '';
    const modeLabel = importMode === 'merge' ? 'merged' : 'loaded';
    setImportStatus(`${modeLabel} ${result.exams.length} rows (${nextList.length} total)${warnSuffix}. review and save changes.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setImportText(text);
      handleImportParse(text);
    } catch {
      setImportStatus('could not read the selected file.');
    }
  };

  const handleRemoveCourse = (examKey: string) => {
    setEditingExams((prev) => prev.filter((ex) => getExamKey(ex) !== examKey));
  };

  const seatBannerClass = (state: string) => {
    if (state === 'published') return 'text-emerald-600 dark:text-emerald-400';
    if (state === 'expected') return 'text-amber-600 dark:text-amber-400';
    if (state === 'missing') return 'text-rose-500';
    return 'text-[#71717A] dark:text-[#A1A1AA]';
  };

  const renderExamCard = (entry: (typeof enrichedExams)[number]) => {
    const { exam: ex, key, isBacklog, isScheduled, seatStatus, countdown, isEnrolled, matchedBy } = entry;
    const semLabel = ex.semester ? `sem ${String(ex.semester).toLowerCase()}` : '';
    return (
      <motion.div
        key={key}
        initial={shouldReduceMotion ? false : { opacity: 0.99, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="h-full"
      >
        <InteractiveBentoCard
          className={`p-5 flex flex-col justify-between space-y-4 hover:border-black/20 dark:hover:border-white/20 transition-all h-full ${
            isScheduled && countdown.isPast ? 'opacity-70' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
                <span className="text-[11px] font-bold text-[#111111] dark:text-[#FAFAFA]">
                  {ex.courseCode}
                </span>
                {isBacklog && (
                  <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 lowercase">
                    • backlog
                  </span>
                )}
              </div>
              <span
                className={`text-[11px] font-bold tabular-nums lowercase shrink-0 ${
                  !isScheduled
                    ? 'text-[#71717A] dark:text-[#A1A1AA]'
                    : countdown.isToday
                      ? 'text-rose-500'
                      : countdown.isPast
                        ? 'text-[#71717A] dark:text-[#A1A1AA]'
                        : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isScheduled ? countdown.label : 'tba'}
              </span>
            </div>

            <h3 className="text-sm font-bold lowercase text-[#111111] dark:text-[#FAFAFA] mt-2.5 leading-snug">
              {ex.courseTitle}
            </h3>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
              <span>{getExamDisplayDate(ex)}</span>
              {semLabel && (
                <>
                  <span>•</span>
                  <span>{semLabel}</span>
                </>
              )}
              {ex.slot && ex.slot !== '-' && (
                <>
                  <span>•</span>
                  <span>slot {ex.slot.toLowerCase()}</span>
                </>
              )}
              {ex.examType === 'Practical' && (
                <>
                  <span>•</span>
                  <span>practical</span>
                </>
              )}
              {isEnrolled && !isBacklog && (
                <span className="text-emerald-500 dark:text-emerald-400 font-medium">
                  • {matchedBy === 'slot' ? 'slot match' : 'enrolled'}
                </span>
              )}
            </div>

            {/* Seat & Hall Status (tracks 1-2 day publication window) */}
            <div className="mt-2.5 flex items-start space-x-1.5 text-[11px] lowercase">
              <MapPin
                className={`w-3 h-3 mt-0.5 shrink-0 ${
                  seatStatus.isPublished
                    ? 'text-amber-500'
                    : seatStatus.state === 'missing'
                      ? 'text-rose-500'
                      : seatStatus.state === 'expected'
                        ? 'text-amber-500'
                        : 'text-[#71717A] dark:text-[#A1A1AA]'
                }`}
              />
              {seatStatus.isPublished ? (
                <span className="font-medium text-[#111111] dark:text-[#FAFAFA] leading-snug">
                  {[seatStatus.formattedHall, seatStatus.seat ? `seat ${seatStatus.seat}` : '']
                    .filter(Boolean)
                    .join(' • ')}
                </span>
              ) : (
                <span className={`font-medium leading-snug ${seatBannerClass(seatStatus.state)}`}>
                  {seatStatus.label}
                  {seatStatus.state === 'expected' && ' (refresh)'}
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-xs gap-2">
            <span className="text-[#71717A] dark:text-[#A1A1AA] flex items-center space-x-1 lowercase">
              <Clock className="w-3 h-3 shrink-0" />
              <span>{isScheduled && ex.session ? `${ex.session} session` : 'schedule tba'}</span>
            </span>
            <span className="text-[#111111] dark:text-[#FAFAFA] font-bold lowercase shrink-0">
              {isScheduled ? ex.timeRange : 'tba'}
            </span>
          </div>
        </InteractiveBentoCard>
      </motion.div>
    );
  };

  const currentSemNum = parseSemesterNumber(currentSemester);

  return (
    <div className="p-4 sm:p-6 lg:p-8 pb-6 sm:pb-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
            exam timetable
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1">
            {[
              examSyncSource === 'campusweb' ? 'synced live' : 'university exam schedule',
              examLastCheckedAt ? formatRelativeCheckedTime(examLastCheckedAt) : '',
              `${summary.total} exam${summary.total === 1 ? '' : 's'}`,
              summary.backlogCount > 0 ? `${summary.backlogCount} backlog` : '',
              summary.tbaCount > 0 ? `${summary.tbaCount} tba` : '',
              summary.seatsDueCount > 0 ? `${summary.seatsDueCount} seat due` : '',
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
        </div>

        {/* Search, Refresh & Edit Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A] dark:text-[#A1A1AA]" />
            <input
              type="text"
              value={seatQuery}
              onChange={(e) => setSeatQuery(e.target.value)}
              placeholder="search hall, seat, code..."
              className="w-44 sm:w-48 pl-8 pr-3 py-1.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] text-xs text-[#111111] dark:text-[#FAFAFA] placeholder:text-[#71717A] dark:placeholder:text-[#52525B] focus:outline-none"
            />
          </div>

          {typeof syncExamTimetable === 'function' && (
            <SpringPress
              onClick={handleRefreshExams}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors lowercase cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingExams ? 'animate-spin' : ''}`} />
              <span>{isSyncingExams ? 'checking' : 'refresh'}</span>
            </SpringPress>
          )}

          <SpringPress
            onClick={() => setIsEditorOpen(true)}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors lowercase cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>edit / sync dates</span>
          </SpringPress>
        </div>
      </div>

      {/* Inline Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `all (${summary.total})`, show: true },
            { id: 'current', label: `current sem (${summary.currentCount})`, show: summary.backlogCount > 0 },
            { id: 'backlog', label: `backlog / arrear (${summary.backlogCount})`, show: summary.backlogCount > 0 },
            { id: 'tba', label: `tba (${summary.tbaCount})`, show: summary.tbaCount > 0 },
          ] as Array<{ id: ExamFilter; label: string; show: boolean }>
        )
          .filter((tab) => tab.show)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-2xl text-xs font-medium lowercase border transition-colors cursor-pointer ${
                activeFilter === tab.id
                  ? 'bg-black text-white dark:bg-white dark:text-black border-transparent font-semibold'
                  : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] border-black/[0.06] dark:border-white/[0.06] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {tab.label}
            </button>
          ))}

        {summary.myCoursesCount > 0 && summary.myCoursesCount < summary.total && (
          <button
            type="button"
            onClick={() => setOnlyMyCourses((prev) => !prev)}
            className={`px-3 py-1.5 rounded-2xl text-xs font-medium lowercase border transition-colors cursor-pointer ${
              onlyMyCourses
                ? 'bg-black text-white dark:bg-white dark:text-black border-transparent font-semibold'
                : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] border-black/[0.06] dark:border-white/[0.06] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            my courses{summary.backlogCount > 0 ? ' + backlog' : ''} ({summary.myCoursesCount})
          </button>
        )}
      </div>

      {/* Student Portal Session Renewal Banner (when CampusWeb returns 401/403 or login required) */}
      {examNeedsStudentPortalAuth && typeof loginStudentPortal === 'function' && (
        <InteractiveBentoCard className="p-5 sm:p-6 border border-amber-500/25">
          <form onSubmit={handleUnlockStudentPortal} className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <Lock className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                  connect student portal to sync exams & seats
                </h3>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                  your student portal session needs to be renewed to import all university exams, backlogs, and hall/seat numbers.
                </p>
                {spAuthMsg && (
                  <p className="text-xs text-rose-500 lowercase mt-1">{spAuthMsg}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="password"
                value={spPassword}
                onChange={(e) => setSpPassword(e.target.value)}
                placeholder="student portal password"
                className="w-44 sm:w-52 px-3 py-1.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] text-xs text-[#111111] dark:text-[#FAFAFA] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isUnlockingSp || !spPassword.trim()}
                className="px-4 py-1.5 rounded-2xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold lowercase hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {isUnlockingSp ? 'syncing...' : 'unlock & sync'}
              </button>
            </div>
          </form>
        </InteractiveBentoCard>
      )}

      {/* Non-auth sync error banner (keeps cached rows visible) */}
      {examSyncError && !examNeedsStudentPortalAuth && (
        <div className="flex items-center space-x-2 px-4 py-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 lowercase">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{examSyncError}</span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 auto-rows-[minmax(180px,auto)] [grid-auto-flow:dense]">
        {/* 1. Next Upcoming Exam Hero Tile */}
        {nextExamEntry && (
          <InteractiveBentoCard className="col-span-1 md:col-span-12 lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden border border-amber-500/20 glow-amber">
            <div className="flex items-center justify-between gap-2 z-10">
              <span className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                next examination
              </span>
              <div className="flex items-center space-x-2">
                <span
                  className={`text-xs font-bold lowercase tabular-nums ${
                    !nextExamEntry.isScheduled
                      ? 'text-[#71717A] dark:text-[#A1A1AA]'
                      : nextExamEntry.countdown.isToday
                        ? 'text-rose-500'
                        : nextExamEntry.countdown.isPast
                          ? 'text-[#71717A] dark:text-[#A1A1AA]'
                          : 'text-emerald-500 dark:text-emerald-400'
                  }`}
                >
                  {nextExamEntry.isScheduled ? nextExamEntry.countdown.label : 'tba'}
                </span>
                <span className="text-[10px] text-[#71717A]/50 dark:text-[#A1A1AA]/40">•</span>
                <span className="text-amber-500 dark:text-amber-400 text-xs font-bold lowercase tabular-nums">
                  {getExamDisplayDate(nextExamEntry.exam)}
                </span>
              </div>
            </div>

            <div className="my-6 z-10">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-500 dark:text-amber-400 font-bold mb-1.5">
                <span>{nextExamEntry.exam.courseCode}</span>
                {nextExamEntry.exam.semester && (
                  <>
                    <span>•</span>
                    <span className="lowercase">sem {String(nextExamEntry.exam.semester).toLowerCase()}</span>
                  </>
                )}
                {nextExamEntry.isBacklog && (
                  <>
                    <span>•</span>
                    <span className="lowercase">backlog / arrear</span>
                  </>
                )}
                {nextExamEntry.exam.slot && nextExamEntry.exam.slot !== '-' && (
                  <>
                    <span>•</span>
                    <span className="lowercase">slot {nextExamEntry.exam.slot}</span>
                  </>
                )}
                <span>•</span>
                <span className="lowercase">{nextExamEntry.exam.examType}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                {nextExamEntry.exam.courseTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.06] text-xs z-10">
              <div>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">date & day</span>
                <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                  {nextExamEntry.isScheduled
                    ? `${nextExamEntry.exam.examDate} (${nextExamEntry.exam.dayOfWeek.slice(0, 3).toLowerCase()})`
                    : 'to be announced'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">session timing</span>
                <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                  {nextExamEntry.isScheduled
                    ? `${nextExamEntry.exam.session ? `${nextExamEntry.exam.session} • ` : ''}${nextExamEntry.exam.timeRange}`
                    : 'tba'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">venue / seat</span>
                {nextExamEntry.seatStatus.isPublished ? (
                  <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                    {[
                      nextExamEntry.seatStatus.formattedHall,
                      nextExamEntry.seatStatus.seat ? `seat ${nextExamEntry.seatStatus.seat}` : '',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </span>
                ) : (
                  <span className={`font-bold lowercase block ${seatBannerClass(nextExamEntry.seatStatus.state)}`}>
                    {nextExamEntry.seatStatus.label}
                    {nextExamEntry.seatStatus.hint && (
                      <span className="block text-[10px] font-normal text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                        {nextExamEntry.seatStatus.hint}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
          </InteractiveBentoCard>
        )}

        {/* 2. Candidate Information */}
        <InteractiveBentoCard className="col-span-1 md:col-span-12 lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase block">
              student credentials
            </span>
            <h3 className="text-lg font-bold text-[#111111] dark:text-[#FAFAFA] lowercase mt-1">
              examination candidate
            </h3>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1.5 leading-relaxed">
              {summary.backlogCount > 0
                ? `showing all ${summary.total} university exams for your account, including ${summary.backlogCount} backlog/arrear paper${summary.backlogCount === 1 ? '' : 's'}.`
                : `showing all ${summary.total} scheduled and announced university exams for your account.`}
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">candidate name</span>
              <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                {user?.profile?.name?.toLowerCase() || 'student'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">register number</span>
              <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">
                {user?.profile?.regNo || 'student id'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">current semester</span>
              <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                {currentSemNum ? `semester ${currentSemNum}` : String(currentSemester || '—').toLowerCase()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">seat publication</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 lowercase">
                {summary.seatsDueCount > 0
                  ? `${summary.seatsDueCount} expected / missing`
                  : '1–2 days before exam'}
              </span>
            </div>
          </div>
        </InteractiveBentoCard>

        {/* 3. Chronological Scheduled Exam Cards */}
        <InteractiveBentoCard className="col-span-1 md:col-span-12 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
            <div>
              <h2 className="text-base sm:text-lg font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                examination schedule ({filteredExams.length})
              </h2>
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                {summary.monthLabel
                  ? `${summary.monthLabel.toLowerCase()} • all regular, backlog & tba papers`
                  : 'all regular, backlog & tba papers'}
              </p>
            </div>
          </div>

          {filteredExams.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
              no exams match your current filter.
            </div>
          ) : (
            <>
              {scheduledExams.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {scheduledExams.map(renderExamCard)}
                </div>
              )}

              {tbaExams.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    to be announced ({tbaExams.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {tbaExams.map(renderExamCard)}
                  </div>
                </div>
              )}
            </>
          )}
        </InteractiveBentoCard>

        {/* 4. University Examination Rules Tile */}
        <InteractiveBentoCard className="col-span-1 md:col-span-12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="lowercase">
              hall and seat numbers are usually published 1–2 days before each exam — tap refresh to pull latest updates.
            </span>
          </div>
          <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase shrink-0">
            report 30 min early (09:30 fn / 01:30 an)
          </span>
        </InteractiveBentoCard>
      </div>

      {/* Inline Date, Backlog & Seating Editor / Import Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isEditorOpen && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsEditorOpen(false)}
                  className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-[100]"
                />

                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.95, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 16 }}
                  transition={shouldReduceMotion ? { duration: 0.05 } : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="relative w-full max-w-2xl bento-card p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#131316] border border-black/10 dark:border-white/10 shadow-2xl rounded-3xl z-[101] max-h-[90vh] flex flex-col"
                >
                  <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
                    <div>
                      <h2 className="text-xl font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                        edit / sync exam schedule
                      </h2>
                      <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                        manage dates, backlogs, hall/seat updates, or import json / csv / tsv
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => setShowImportPanel((prev) => !prev)}
                        className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs font-medium text-[#111111] dark:text-[#FAFAFA] hover:bg-black/10 dark:hover:bg-white/10 transition-colors lowercase cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>import</span>
                      </button>
                      <button
                        onClick={() => setIsEditorOpen(false)}
                        className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] transition-colors"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {showImportPanel && (
                    <div className="mt-4 p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                        <span>json (`examTimeTable`), csv, or tsv</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setImportMode('merge')}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer ${
                              importMode === 'merge'
                                ? 'bg-black text-white dark:bg-white dark:text-black'
                                : 'bg-black/5 dark:bg-white/10 text-[#71717A] dark:text-[#A1A1AA]'
                            }`}
                          >
                            merge (keep existing)
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportMode('replace')}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer ${
                              importMode === 'replace'
                                ? 'bg-black text-white dark:bg-white dark:text-black'
                                : 'bg-black/5 dark:bg-white/10 text-[#71717A] dark:text-[#A1A1AA]'
                            }`}
                          >
                            replace all
                          </button>
                          <input
                            ref={importFileInputRef}
                            type="file"
                            accept=".csv,.tsv,.json,.txt"
                            className="hidden"
                            onChange={handleImportFile}
                          />
                          <button
                            type="button"
                            onClick={() => importFileInputRef.current?.click()}
                            className="px-2.5 py-0.5 rounded-lg bg-black/5 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA] font-medium hover:bg-black/10 cursor-pointer shrink-0"
                          >
                            choose file
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={3}
                        value={importText}
                        onChange={(e) => setImportText(e.target.value)}
                        placeholder={'{"status":"success","examTimeTable":[...]} or 21CYB101J,Chemistry,II,16-DEC-2026,AN,LH1314,17'}
                        className="w-full p-2.5 rounded-xl bg-white dark:bg-[#0D0D10] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono text-[#111111] dark:text-[#FAFAFA] focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 lowercase">
                          {importStatus || 'merge keeps existing exams & backlogs while updating hall/seat numbers'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleImportParse(importText)}
                          className="px-3 py-1 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold lowercase hover:opacity-90 cursor-pointer shrink-0"
                        >
                          parse & {importMode}
                        </button>
                      </div>
                      {importWarnings.length > 0 && (
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 space-y-0.5 lowercase">
                          {importWarnings.slice(0, 4).map((w, i) => (
                            <div key={i}>• {w}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 py-4">
                    {editingExams.map((ex) => {
                      const examKey = getExamKey(ex);
                      const note = editingVenueNotes[examKey] || editingVenueNotes[ex.courseCode] || {};
                      const backlog = isBacklogExam(ex, currentSemester, backlogCourseCodes);
                      return (
                        <div
                          key={examKey}
                          className="p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center space-x-2">
                                <span className="text-[11px] font-bold text-[#111111] dark:text-[#FAFAFA]">
                                  {ex.courseCode}
                                </span>
                                {ex.semester && (
                                  <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA]">
                                    sem {String(ex.semester)}
                                  </span>
                                )}
                                {backlog && (
                                  <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 lowercase">
                                    backlog
                                  </span>
                                )}
                                <span className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase truncate">
                                  {ex.courseTitle}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2 shrink-0">
                              <input
                                type="date"
                                value={normalizeExamDate(ex.examDate)}
                                onChange={(e) => handleDateChange(examKey, e.target.value)}
                                className="px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                              />
                              <select
                                value={ex.session || 'AN'}
                                onChange={(e) => handleSessionChange(examKey, e.target.value as 'FN' | 'AN')}
                                className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs font-bold text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                              >
                                <option value="AN">AN (02-05)</option>
                                <option value="FN">FN (10-01)</option>
                              </select>
                              <button
                                onClick={() => handleRemoveCourse(examKey)}
                                title="remove exam"
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={note.venue ?? ex.venue ?? ''}
                              onChange={(e) => handleVenueNoteChange(examKey, 'venue', e.target.value)}
                              placeholder="hall / venue (e.g. lh1314, tech park 2)"
                              className="px-2.5 py-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] text-[11px] text-[#111111] dark:text-[#FAFAFA] border border-black/[0.05] dark:border-white/[0.05] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={note.seat ?? ex.seat ?? ''}
                              onChange={(e) => handleVenueNoteChange(examKey, 'seat', e.target.value)}
                              placeholder="seat number (published 1–2d before exam)"
                              className="px-2.5 py-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] text-[11px] text-[#111111] dark:text-[#FAFAFA] border border-black/[0.05] dark:border-white/[0.05] focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}

                    {/* Quick Add Exam Row */}
                    <div className="p-3.5 rounded-2xl border border-dashed border-black/15 dark:border-white/15 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                          add exam manually (leave date empty for tba)
                        </span>
                        <label className="inline-flex items-center space-x-1.5 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newExamIsBacklog}
                            onChange={(e) => setNewExamIsBacklog(e.target.checked)}
                            className="rounded"
                          />
                          <span>backlog / arrear</span>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={newExamCode}
                          onChange={(e) => setNewExamCode(e.target.value)}
                          placeholder="code (21CSC...)"
                          className="w-28 px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none uppercase"
                        />
                        <input
                          type="text"
                          value={newExamTitle}
                          onChange={(e) => setNewExamTitle(e.target.value)}
                          placeholder="course title"
                          className="flex-1 min-w-[120px] px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={newExamSemester}
                          onChange={(e) => setNewExamSemester(e.target.value)}
                          placeholder="sem"
                          className="w-12 px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-center text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none uppercase"
                        />
                        <input
                          type="text"
                          value={newExamSlot}
                          onChange={(e) => setNewExamSlot(e.target.value)}
                          placeholder="slot"
                          className="w-12 px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-center text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none uppercase"
                        />
                        <input
                          type="date"
                          value={newExamDate}
                          onChange={(e) => setNewExamDate(e.target.value)}
                          className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                        />
                        <select
                          value={newExamSession}
                          onChange={(e) => setNewExamSession(e.target.value as 'FN' | 'AN')}
                          className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs font-bold text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                        >
                          <option value="AN">AN</option>
                          <option value="FN">FN</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleAddExam}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold lowercase hover:opacity-90 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>add</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
                    <SpringPress
                      onClick={handleResetDefaults}
                      scaleHover={1.02}
                      scaleTap={0.97}
                      className="flex items-center space-x-1.5 px-3 py-2 rounded-2xl bg-black/5 dark:bg-white/5 text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors lowercase cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>reset to defaults</span>
                    </SpringPress>

                    <div className="flex items-center space-x-2">
                      <SpringPress
                        onClick={() => setIsEditorOpen(false)}
                        scaleHover={1.02}
                        scaleTap={0.97}
                        className="px-4 py-2 rounded-2xl text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] lowercase transition-colors cursor-pointer"
                      >
                        <span>cancel</span>
                      </SpringPress>
                      <SpringPress
                        onClick={handleSaveEditor}
                        scaleHover={1.03}
                        scaleTap={0.96}
                        style={{
                          backgroundColor: 'var(--color-accent)',
                          color: 'var(--color-accent-text)',
                        }}
                        className="px-5 py-2 rounded-2xl text-xs font-bold lowercase hover:opacity-90 transition-opacity shadow-sm cursor-pointer"
                      >
                        <span>save changes</span>
                      </SpringPress>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
