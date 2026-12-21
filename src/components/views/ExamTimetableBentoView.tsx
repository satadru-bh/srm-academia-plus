import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import { OFFICIAL_EXAM_TIMETABLE } from '../../data/examTimetable';
import { ExamTimetableItem } from '../../api/types';
import {
  ExamVenueNote,
  getExamCountdown,
  loadExamVenueNotes,
  matchExamsToEnrolled,
  parseExamImportText,
  saveExamVenueNotes,
} from '../../utils/examSchedule';
import { getLocalTodayDateStr } from '../../api/predictor';
import { Clock, AlertCircle, Edit3, X, RotateCcw, Plus, Upload, Search, MapPin } from 'lucide-react';
import {
  InteractiveBentoCard,
  StaggerContainer,
  StaggerItem,
  SpringPress,
} from '../common/motion';

const STORAGE_KEY = 'academia_plus_exam_schedule_v3';

export const ExamTimetableBentoView: React.FC = () => {
  const { user, timetable, todayDateStr } = useSession();
  const baseDateStr = todayDateStr || getLocalTodayDateStr();
  const shouldReduceMotion = useReducedMotion();
  const [exams, setExams] = useState<ExamTimetableItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return OFFICIAL_EXAM_TIMETABLE.exams;
  });

  const [venueNotes, setVenueNotes] = useState<Record<string, ExamVenueNote>>(() =>
    loadExamVenueNotes()
  );
  const [onlyMyCourses, setOnlyMyCourses] = useState(false);
  const [seatQuery, setSeatQuery] = useState('');

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingExams, setEditingExams] = useState<ExamTimetableItem[]>(exams);
  const [editingVenueNotes, setEditingVenueNotes] = useState<Record<string, ExamVenueNote>>(venueNotes);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [newExamCode, setNewExamCode] = useState('');
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamSlot, setNewExamSlot] = useState('A');
  const [newExamDate, setNewExamDate] = useState(baseDateStr);
  const [newExamSession, setNewExamSession] = useState<'FN' | 'AN'>('AN');
  const importFileInputRef = useRef<HTMLInputElement>(null);

  // Sync state if localStorage changes
  useEffect(() => {
    setEditingExams(exams);
    setEditingVenueNotes(venueNotes);
  }, [exams, venueNotes]);

  const matchedExams = useMemo(
    () => matchExamsToEnrolled(exams, user?.attendance || [], timetable || null),
    [exams, user?.attendance, timetable]
  );

  // Strictly filter only subjects that have valid scheduled examination dates and sort chronologically
  const validExams = useMemo(() => {
    const q = seatQuery.trim().toLowerCase();
    return matchedExams
      .filter(({ exam: ex }) =>
        Boolean(ex.examDate && ex.examDate.trim() !== '' && ex.examDate !== 'TBD' && ex.examDate !== 'N/A' && ex.examDate !== '- -')
      )
      .filter(({ isEnrolled }) => (!onlyMyCourses ? true : isEnrolled))
      .filter(({ exam: ex }) => {
        if (!q) return true;
        const note = venueNotes[ex.courseCode];
        const haystack = [
          ex.courseCode,
          ex.courseTitle,
          ex.slot,
          ex.venue,
          note?.venue,
          note?.seat,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => new Date(a.exam.examDate).getTime() - new Date(b.exam.examDate).getTime());
  }, [matchedExams, onlyMyCourses, seatQuery, venueNotes]);

  const enrolledMatchCount = useMemo(
    () => matchedExams.filter((m) => m.isEnrolled).length,
    [matchedExams]
  );

  // Next upcoming exam (prefer first non-past, else first chronologically)
  const nextExamEntry = useMemo(() => {
    const upcoming = validExams.find((entry) => !getExamCountdown(entry.exam.examDate, baseDateStr).isPast);
    return upcoming || validExams[0];
  }, [validExams, baseDateStr]);
  const nextExam = nextExamEntry?.exam;
  const nextExamCountdown = nextExam ? getExamCountdown(nextExam.examDate, baseDateStr) : null;
  const nextExamNote = nextExam ? venueNotes[nextExam.courseCode] : undefined;

  const handleSaveEditor = () => {
    setExams(editingExams);
    setVenueNotes(editingVenueNotes);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(editingExams));
    } catch {
      // ignore
    }
    saveExamVenueNotes(editingVenueNotes);
    setIsEditorOpen(false);
    setShowImportPanel(false);
    setImportStatus(null);
  };

  const handleResetDefaults = () => {
    setEditingExams(OFFICIAL_EXAM_TIMETABLE.exams);
    setExams(OFFICIAL_EXAM_TIMETABLE.exams);
    setVenueNotes({});
    setEditingVenueNotes({});
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    saveExamVenueNotes({});
    setIsEditorOpen(false);
    setShowImportPanel(false);
    setImportStatus(null);
  };

  const handleDateChange = (courseCode: string, date: string) => {
    setEditingExams(prev => prev.map(ex => {
      if (ex.courseCode !== courseCode) return ex;
      return { ...ex, examDate: date };
    }));
  };

  const handleSessionChange = (courseCode: string, session: 'FN' | 'AN') => {
    setEditingExams(prev => prev.map(ex => {
      if (ex.courseCode !== courseCode) return ex;
      const timeRange = session === 'FN' ? '10:00 AM – 01:00 PM' : '02:00 PM – 05:00 PM';
      return { ...ex, session, timeRange };
    }));
  };

  const handleVenueNoteChange = (courseCode: string, field: 'venue' | 'seat', value: string) => {
    setEditingVenueNotes(prev => ({
      ...prev,
      [courseCode]: {
        ...prev[courseCode],
        [field]: value,
      },
    }));
  };

  const handleAddExam = () => {
    const code = newExamCode.trim().toUpperCase();
    const date = newExamDate.trim();
    if (!code || !date) return;
    const exists = editingExams.some((ex) => ex.courseCode.toUpperCase() === code);
    if (exists) {
      setImportStatus(`${code} is already in your list.`);
      return;
    }
    const timeRange = newExamSession === 'FN' ? '10:00 AM – 01:00 PM' : '02:00 PM – 05:00 PM';
    const d = new Date(`${date}T00:00:00`);
    const dayOfWeek = Number.isNaN(d.getTime())
      ? 'TBD'
      : d.toLocaleDateString('en-US', { weekday: 'long' });
    setEditingExams((prev) => [
      ...prev,
      {
        courseCode: code,
        courseTitle: newExamTitle.trim() || code,
        slot: newExamSlot.trim().toUpperCase() || '-',
        semester: String(user?.profile?.semester || ''),
        examDate: date,
        dayOfWeek,
        session: newExamSession,
        timeRange,
        examType: 'Theory',
      },
    ]);
    setNewExamCode('');
    setNewExamTitle('');
    setImportStatus(`added ${code}. click save changes to keep it.`);
  };

  const handleImportParse = (raw: string) => {
    const result = parseExamImportText(raw);
    if (result.exams.length === 0) {
      setImportStatus(result.warnings[0] || 'no exams found in input.');
      return;
    }
    setEditingExams(result.exams);
    if (Object.keys(result.venueNotes).length > 0) {
      setEditingVenueNotes((prev) => ({ ...prev, ...result.venueNotes }));
    }
    const warnSuffix = result.warnings.length > 0 ? ` (${result.warnings.length} skipped)` : '';
    setImportStatus(`loaded ${result.exams.length} exams${warnSuffix}. review and save changes.`);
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

  const handleRemoveCourse = (courseCode: string) => {
    setEditingExams(prev => prev.filter(ex => ex.courseCode !== courseCode));
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 pb-6 sm:pb-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
            exam timetable
          </h1>
        {/* Subtitle */}
          <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1">
            slot-matched schedule, local venue & seat notes • import any semester csv / json
          </p>
        </div>

        {/* Filter, Seat Lookup & Edit Controls */}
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

          {enrolledMatchCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyMyCourses((prev) => !prev)}
              className={`px-3 py-1.5 rounded-2xl text-xs font-medium lowercase border transition-colors cursor-pointer ${
                onlyMyCourses
                  ? 'bg-black text-white dark:bg-white dark:text-black border-transparent font-semibold'
                  : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] border-black/[0.06] dark:border-white/[0.06] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
              }`}
            >
              my courses ({enrolledMatchCount})
            </button>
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

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 auto-rows-[minmax(180px,auto)] [grid-auto-flow:dense]">

        {/* 1. Next Upcoming Exam Hero Tile (col-span-12 lg:col-span-7) */}
        {nextExam && (
          <InteractiveBentoCard className="col-span-12 lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden border border-amber-500/20 glow-amber">
            <div className="flex items-center justify-between gap-2 z-10">
              <span className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                next examination
              </span>
              <div className="flex items-center space-x-2">
                {nextExamCountdown && (
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold lowercase tabular-nums ${
                    nextExamCountdown.isToday
                      ? 'bg-rose-500/15 text-rose-500 border border-rose-500/20'
                      : nextExamCountdown.isPast
                        ? 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA]'
                        : 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20'
                  }`}>
                    {nextExamCountdown.label}
                  </span>
                )}
                <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/20 text-xs font-bold lowercase">
                  {nextExam.examDate}
                </span>
              </div>
            </div>

            <div className="my-6 z-10">
              <div className="flex items-center space-x-2 text-xs text-amber-500 dark:text-amber-400 font-bold mb-1.5">
                <span>{nextExam.courseCode}</span>
                <span>•</span>
                <span>slot {nextExam.slot}</span>
                <span>•</span>
                <span className="lowercase">{nextExam.examType}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                {nextExam.courseTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.06] text-xs z-10">
              <div>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">date & day</span>
                <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">{nextExam.examDate} ({nextExam.dayOfWeek.slice(0, 3).toLowerCase()})</span>
              </div>
              <div>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">session timing</span>
                <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">{nextExam.session} • {nextExam.timeRange}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">venue / seat</span>
                <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                  {[nextExamNote?.venue || nextExam.venue, nextExamNote?.seat ? `seat ${nextExamNote.seat}` : '']
                    .filter(Boolean)
                    .join(' • ') || 'not added yet'}
                </span>
              </div>
            </div>
          </InteractiveBentoCard>
        )}

        {/* 2. Candidate Information (col-span-12 lg:col-span-5) */}
        <InteractiveBentoCard className="col-span-12 lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase block">
              student credentials
            </span>
            <h3 className="text-lg font-bold text-[#111111] dark:text-[#FAFAFA] lowercase mt-1">
              examination candidate
            </h3>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1.5 leading-relaxed">
              all enrolled courses cleared by controller of examinations with attendance above condonation cutoff.
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">candidate name</span>
              <span className="font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">{user?.profile?.name?.toLowerCase() || 'student'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">register number</span>
              <span className="font-bold text-[#111111] dark:text-[#FAFAFA]">{user?.profile?.regNo || 'student id'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">examination center</span>
              <span className="font-bold text-emerald-400 lowercase">srmist, kattankulathur</span>
            </div>
          </div>
        </InteractiveBentoCard>

        {/* 3. Chronological Exam Schedule Cards (col-span-12) */}
        <InteractiveBentoCard className="col-span-12 p-6 sm:p-8">
          <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
            <div>
              <h2 className="text-base sm:text-lg font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                examination schedule ({validExams.length})
              </h2>
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                official university examination sequence for odd semester 2026
              </p>
            </div>
          </div>

          <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            {validExams.map(({ exam: ex, isEnrolled, matchedBy }) => {
              const countdown = getExamCountdown(ex.examDate, baseDateStr);
              const note = venueNotes[ex.courseCode];
              const hallLabel = note?.venue || ex.venue;
              const seatLabel = note?.seat;

              return (
                <StaggerItem key={ex.courseCode}>
                  <InteractiveBentoCard
                    className={`p-5 flex flex-col justify-between space-y-4 hover:border-black/20 dark:hover:border-white/20 transition-all h-full ${
                      countdown.isPast ? 'opacity-70' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-black/5 dark:bg-white/5 text-[11px] font-bold text-[#111111] dark:text-[#FAFAFA]">
                          {ex.courseCode}
                        </span>
                        <span className={`text-[11px] font-bold tabular-nums lowercase ${
                          countdown.isToday
                            ? 'text-rose-500'
                            : countdown.isPast
                              ? 'text-[#71717A] dark:text-[#A1A1AA]'
                              : 'text-emerald-400'
                        }`}>
                          {countdown.label}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold lowercase text-[#111111] dark:text-[#FAFAFA] mt-2.5 leading-snug">
                        {ex.courseTitle}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                        <span>{ex.examDate}</span>
                        <span>•</span>
                        <span>slot {ex.slot}</span>
                        {isEnrolled && (
                          <span className="text-emerald-500 dark:text-emerald-400 font-medium lowercase">
                            • {matchedBy === 'slot' ? 'slot match' : 'enrolled'}
                          </span>
                        )}
                      </div>

                      {(hallLabel || seatLabel) && (
                        <div className="mt-2.5 flex items-center space-x-1.5 text-[11px] text-[#111111] dark:text-[#FAFAFA] lowercase">
                          <MapPin className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="truncate font-medium">
                            {[hallLabel, seatLabel ? `seat ${seatLabel}` : ''].filter(Boolean).join(' • ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-xs">
                      <span className="text-[#71717A] dark:text-[#A1A1AA] flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>{ex.session} session</span>
                      </span>
                      <span className="text-[#111111] dark:text-[#FAFAFA] font-bold">{ex.timeRange}</span>
                    </div>
                  </InteractiveBentoCard>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </InteractiveBentoCard>

        {/* 4. University Examination Rules Tile (col-span-12) */}
        <InteractiveBentoCard className="col-span-12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="lowercase">reporting cutoff: candidates must report 30 minutes prior to session start (01:30 pm for an session).</span>
          </div>
          <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase shrink-0">non-programmable calculators permitted</span>
        </InteractiveBentoCard>

      </div>

      {/* Inline Date & Course Editor Modal (Mounted cleanly via Portal to document.body) */}
      {typeof document !== 'undefined' && createPortal(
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
                      manage dates, venue/seat notes, or import csv / json locally
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setShowImportPanel((prev) => !prev)}
                      className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs font-medium text-[#111111] dark:text-[#FAFAFA] hover:bg-black/10 dark:hover:bg-white/10 transition-colors lowercase cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>import csv / json</span>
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
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      <span>csv: courseCode,courseTitle,slot,examDate,session,venue,seat</span>
                      <input
                        ref={importFileInputRef}
                        type="file"
                        accept=".csv,.json,.txt"
                        className="hidden"
                        onChange={handleImportFile}
                      />
                      <button
                        type="button"
                        onClick={() => importFileInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA] font-medium hover:bg-black/10 cursor-pointer shrink-0"
                      >
                        choose file
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                      placeholder={'21CSC301T,Formal Language,A,2027-05-10,FN,TP-401,A-12\n21CSC302J,Computer Networks,B,2027-05-12,AN,UB-712,B-04'}
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-[#0D0D10] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono text-[#111111] dark:text-[#FAFAFA] focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-emerald-600 dark:text-emerald-400 lowercase">
                        {importStatus || 'parsed strictly in your browser'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleImportParse(importText)}
                        className="px-3 py-1 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold lowercase hover:opacity-90 cursor-pointer shrink-0"
                      >
                        parse & load
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto space-y-3 pr-1 py-4">
                  {editingExams.map((ex) => {
                    const note = editingVenueNotes[ex.courseCode] || {};
                    return (
                      <div
                        key={ex.courseCode}
                        className="p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center space-x-2">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-sm bg-black/5 dark:bg-white/5 text-[#111111] dark:text-[#FAFAFA]">
                                {ex.courseCode}
                              </span>
                              <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA]">
                                slot {ex.slot}
                              </span>
                              <span className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase truncate">
                                {ex.courseTitle}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2 shrink-0">
                            <input
                              type="date"
                              value={ex.examDate}
                              onChange={(e) => handleDateChange(ex.courseCode, e.target.value)}
                              className="px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                            />
                            <select
                              value={ex.session}
                              onChange={(e) => handleSessionChange(ex.courseCode, e.target.value as 'FN' | 'AN')}
                              className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-xs font-bold text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none"
                            >
                              <option value="AN">AN (02-05)</option>
                              <option value="FN">FN (10-01)</option>
                            </select>
                            <button
                              onClick={() => handleRemoveCourse(ex.courseCode)}
                              title="remove unscheduled subject"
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
                            onChange={(e) => handleVenueNoteChange(ex.courseCode, 'venue', e.target.value)}
                            placeholder="hall / venue (e.g. tp 401)"
                            className="px-2.5 py-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] text-[11px] text-[#111111] dark:text-[#FAFAFA] border border-black/[0.05] dark:border-white/[0.05] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={note.seat ?? ''}
                            onChange={(e) => handleVenueNoteChange(ex.courseCode, 'seat', e.target.value)}
                            placeholder="seat number (e.g. a-12)"
                            className="px-2.5 py-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] text-[11px] text-[#111111] dark:text-[#FAFAFA] border border-black/[0.05] dark:border-white/[0.05] focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}

                  {/* Quick Add Exam Row */}
                  <div className="p-3.5 rounded-2xl border border-dashed border-black/15 dark:border-white/15 space-y-2">
                    <div className="text-[11px] font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      add exam manually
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
                        color: 'var(--color-accent-text)'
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
