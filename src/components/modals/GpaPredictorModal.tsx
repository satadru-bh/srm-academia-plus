import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import { 
  calculateBestPossibleGrade, 
  calculateEndSemRequirement, 
  getGradingScheme,
  inferCourseCredits, 
  hasEndSemExam,
  formatCourseTitle,
  GRADE_POINTS,
  GRADES_ORDER 
} from '../../api/grades';
import { X, RotateCcw, EyeOff, Eye, Plus, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { GlidingTabGroup, GlidingTabItem } from '../common/motion/GlidingTabPill';
import {
  PastSemesterRecord,
  calculateCumulativeGpa,
  getCgpaStorageKeys,
  loadCreditOverrides,
  loadPastSemesters,
  normalizeCreditValue,
  normalizeSemesterCredits,
  normalizeSgpaValue,
  saveCreditOverrides,
  savePastSemesters,
} from '../../utils/cgpa';

export interface PredictedCourseEntry {
  credit: number;
  grade: string;
  defaultGrade: string;
  hasEndSem: boolean;
  score: number;
  maxScore: number;
}

export function calculatePredictedGpa(
  courses: Record<string, PredictedCourseEntry>,
  excludedCourses: Record<string, boolean> = {}
): { gpa: number; totalCredits: number; excludedCount: number } {
  let earnedPoints = 0;
  let creditsSum = 0;
  let excludedCount = 0;

  Object.entries(courses).forEach(([code, data]) => {
    if (excludedCourses[code]) {
      excludedCount += 1;
      return;
    }
    if (data && typeof data.credit === 'number' && data.credit > 0) {
      const pts = GRADE_POINTS[data.grade] ?? 0;
      earnedPoints += data.credit * pts;
      creditsSum += data.credit;
    }
  });

  const gpa = creditsSum > 0 ? Math.round((earnedPoints / creditsSum) * 100) / 100 : 0;
  return { gpa, totalCredits: creditsSum, excludedCount };
}

interface GpaPredictorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GpaPredictorModal: React.FC<GpaPredictorModalProps> = ({ isOpen, onClose }) => {
  const { user } = useSession();
  const gradingScheme = useMemo(() => getGradingScheme(user?.profile), [user?.profile]);
  const userStorageKey = useMemo(
    () => (user?.profile?.regNo || user?.profile?.email || 'anonymous').trim().toLowerCase(),
    [user?.profile?.regNo, user?.profile?.email]
  );
  const { pastSemestersKey, creditOverridesKey } = useMemo(
    () => getCgpaStorageKeys(userStorageKey),
    [userStorageKey]
  );

  const [creditOverrides, setCreditOverrides] = useState<Record<string, number>>(() =>
    loadCreditOverrides(creditOverridesKey)
  );
  const [pastSemesters, setPastSemesters] = useState<PastSemesterRecord[]>(() =>
    loadPastSemesters(pastSemestersKey)
  );
  const [isCgpaOpen, setIsCgpaOpen] = useState(false);
  const [editingCreditCode, setEditingCreditCode] = useState<string | null>(null);
  const [newSemLabel, setNewSemLabel] = useState('');
  const [newSemCredits, setNewSemCredits] = useState('21');
  const [newSemSgpa, setNewSemSgpa] = useState('');

  // Reload per-user saved CGPA data & credit overrides when user changes
  useEffect(() => {
    setCreditOverrides(loadCreditOverrides(creditOverridesKey));
    setPastSemesters(loadPastSemesters(pastSemestersKey));
  }, [creditOverridesKey, pastSemestersKey]);

  // Initial grades mapped from best possible scenario based on continuous internals
  const initialCourseGrades = useMemo(() => {
    if (!user || !Array.isArray(user.marks)) return {};
    const map: Record<string, { credit: number; grade: string; defaultGrade: string; hasEndSem: boolean; score: number; maxScore: number }> = {};

    user.marks.forEach((m) => {
      // Prefer student's local credit override when configured, otherwise infer from curriculum mapping
      const credit =
        m.courseCode in creditOverrides
          ? creditOverrides[m.courseCode]
          : inferCourseCredits(m.courseCode, m.credit);

      const totalScore = typeof m.totalScore === 'number'
        ? m.totalScore
        : (m.marks?.reduce((acc, c) => acc + (c.score || 0), 0) ?? 0);
      const maxScore = typeof m.maxTotalScore === 'number'
        ? m.maxTotalScore
        : (m.marks?.reduce((acc, c) => acc + (c.maxScore || 0), 0) ?? 100);

      const hasEndSem = hasEndSemExam(m.courseCode, maxScore);
      const best = calculateBestPossibleGrade(m.courseCode, totalScore, maxScore, gradingScheme);

      map[m.courseCode] = {
        credit,
        grade: best.grade,
        defaultGrade: best.grade,
        hasEndSem,
        score: totalScore,
        maxScore
      };
    });

    return map;
  }, [user, gradingScheme, creditOverrides]);

  const [courseState, setCourseState] = useState<Record<string, PredictedCourseEntry>>({});
  const [excludedCourses, setExcludedCourses] = useState<Record<string, boolean>>({});
  const [activePacing, setActivePacing] = useState<'best-possible' | 'steady' | 'ambitious' | 'custom'>('best-possible');

  // Synchronize initial state when modal opens
  useEffect(() => {
    if (isOpen && Object.keys(initialCourseGrades).length > 0) {
      setCourseState(initialCourseGrades);
      setExcludedCourses({});
      setActivePacing('best-possible');
    }
  }, [isOpen, initialCourseGrades]);

  // Active state fallback
  const currentCourses = Object.keys(courseState).length > 0 ? courseState : initialCourseGrades;

  // Calculate live credit-weighted GPA (skipping excluded subjects)
  const { gpa, totalCredits, excludedCount } = useMemo(
    () => calculatePredictedGpa(currentCourses, excludedCourses),
    [currentCourses, excludedCourses]
  );

  // Calculate cumulative GPA combining past semesters stored locally
  const cumulative = useMemo(
    () => calculateCumulativeGpa(pastSemesters, gpa, totalCredits),
    [pastSemesters, gpa, totalCredits]
  );

  const handleCreditOverrideChange = (courseCode: string, rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const credit = normalizeCreditValue(parsed);
    const nextOverrides = { ...creditOverrides, [courseCode]: credit };
    setCreditOverrides(nextOverrides);
    saveCreditOverrides(creditOverridesKey, nextOverrides);
    setCourseState((prev) => {
      if (!prev[courseCode]) return prev;
      return { ...prev, [courseCode]: { ...prev[courseCode], credit } };
    });
  };

  const handleResetCourseCredit = (courseCode: string) => {
    const nextOverrides = { ...creditOverrides };
    delete nextOverrides[courseCode];
    setCreditOverrides(nextOverrides);
    saveCreditOverrides(creditOverridesKey, nextOverrides);
  };

  const handleAddPastSemester = () => {
    const credits = normalizeSemesterCredits(Number(newSemCredits));
    const sgpa = normalizeSgpaValue(Number(newSemSgpa));
    if (credits <= 0 || sgpa <= 0) return;
    const label = newSemLabel.trim().toLowerCase() || `sem ${pastSemesters.length + 1}`;
    const next: PastSemesterRecord[] = [
      ...pastSemesters,
      { id: `sem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, semester: label, credits, sgpa },
    ];
    setPastSemesters(next);
    savePastSemesters(pastSemestersKey, next);
    setNewSemLabel('');
    setNewSemSgpa('');
  };

  const handleRemovePastSemester = (id: string) => {
    const next = pastSemesters.filter((s) => s.id !== id);
    setPastSemesters(next);
    savePastSemesters(pastSemestersKey, next);
  };

  const toggleExcludeCourse = (courseCode: string) => {
    setExcludedCourses((prev) => {
      if (prev[courseCode]) {
        const next = { ...prev };
        delete next[courseCode];
        return next;
      }
      return { ...prev, [courseCode]: true };
    });
  };

  const handleGradeChange = (courseCode: string, grade: string) => {
    setCourseState((prev) => {
      const base = prev[courseCode] || currentCourses[courseCode] || {
        credit: inferCourseCredits(courseCode),
        grade: 'A',
        defaultGrade: 'A',
        hasEndSem: true,
        score: 0,
        maxScore: gradingScheme.internalWeight
      };
      return {
        ...prev,
        [courseCode]: {
          ...base,
          grade
        }
      };
    });
    setActivePacing('custom');
  };

  // Pacing presets
  const applyPacing = (pacing: 'best-possible' | 'steady' | 'ambitious') => {
    setActivePacing(pacing);
    const updated: Record<string, { credit: number; grade: string; defaultGrade: string; hasEndSem: boolean; score: number; maxScore: number }> = {};

    Object.entries(initialCourseGrades).forEach(([code, data]) => {
      let g = data.defaultGrade;

      if (pacing === 'best-possible') {
        g = data.defaultGrade;
      } else if (pacing === 'steady') {
        // Safe 1-tier buffer or keep best achievable
        if (g === 'O') g = 'A+';
        else if (g === 'A+') g = 'A';
        else if (g === 'A') g = 'B+';
        else if (g === 'B+') g = 'B';
      } else if (pacing === 'ambitious') {
        // Push all to O if achievable, otherwise best achievable
        const reqForO = calculateEndSemRequirement(data.score, 'O', data.hasEndSem, gradingScheme);
        g = reqForO.isAchievable ? 'O' : data.defaultGrade;
      }

      updated[code] = {
        ...data,
        grade: g
      };
    });

    setCourseState(updated);
  };

  const handleReset = () => {
    setExcludedCourses({});
    applyPacing('best-possible');
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && user && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-[9999]"
          />

          {/* Modal Window */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-3xl bento-card p-6 sm:p-8 border border-black/10 dark:border-white/10 shadow-2xl rounded-3xl z-[10000] max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
                  gpa predictor & end-sem targets
                </h2>
              </div>

              <button
                onClick={onClose}
                className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] transition-colors cursor-pointer"
                aria-label="close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Core GPA Display Card */}
            <div className="shrink-0 my-5 p-5 sm:p-6 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                <div>
                  <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase block">
                    projected semester gpa
                  </span>
                  <div className="flex items-baseline space-x-2 mt-1">
                    <span className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                      {gpa.toFixed(2)}
                    </span>
                    <span className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
                      / 10.00
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase tabular-nums">
                    {totalCredits} active credits
                  </div>
                </div>

                {cumulative.hasPastSemesters && (
                  <div className="pl-0 sm:pl-6 sm:border-l border-black/[0.06] dark:border-white/[0.06]">
                    <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase block">
                      projected cgpa
                    </span>
                    <div className="flex items-baseline space-x-1.5 mt-1">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-emerald-500 dark:text-emerald-400">
                        {cumulative.cgpa.toFixed(2)}
                      </span>
                      <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
                        / 10
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase tabular-nums">
                      {cumulative.totalCredits} total credits
                    </div>
                  </div>
                )}

                {excludedCount > 0 && (
                  <div className="w-full flex items-center space-x-1.5 text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    <span>
                      {excludedCount} {excludedCount === 1 ? 'subject' : 'subjects'} excluded
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setExcludedCourses({})}
                      className="hover:underline text-[#111111] dark:text-[#FAFAFA] font-medium cursor-pointer"
                    >
                      restore
                    </button>
                  </div>
                )}
              </div>

              {/* Pacing Trajectory Buttons */}
              <div className="space-y-1.5">
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase block">
                  pacing presets (default: best possible)
                </span>
                <GlidingTabGroup
                  activeKey={activePacing}
                  showPill={activePacing !== 'custom'}
                  role="tablist"
                  ariaLabel="GPA pacing presets"
                  className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-black/5 dark:bg-white/5"
                  pillClassName="rounded-xl bg-black dark:bg-white"
                >
                  <GlidingTabItem tabKey="best-possible">
                    <button
                      onClick={() => applyPacing('best-possible')}
                      className={`px-2.5 py-1 rounded-xl text-xs font-medium lowercase transition-colors cursor-pointer ${activePacing === 'best-possible'
                        ? 'text-white dark:text-black font-bold'
                        : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                        }`}
                    >
                      best possible
                    </button>
                  </GlidingTabItem>
                  <GlidingTabItem tabKey="steady">
                    <button
                      onClick={() => applyPacing('steady')}
                      className={`px-2.5 py-1 rounded-xl text-xs font-medium lowercase transition-colors cursor-pointer ${activePacing === 'steady'
                        ? 'text-white dark:text-black font-bold'
                        : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                        }`}
                    >
                      steady push
                    </button>
                  </GlidingTabItem>
                  <GlidingTabItem tabKey="ambitious">
                    <button
                      onClick={() => applyPacing('ambitious')}
                      className={`px-2.5 py-1 rounded-xl text-xs font-medium lowercase transition-colors cursor-pointer ${activePacing === 'ambitious'
                        ? 'text-white dark:text-black font-bold'
                        : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                        }`}
                    >
                      ambitious (o targets)
                    </button>
                  </GlidingTabItem>
                </GlidingTabGroup>
              </div>
            </div>

            {/* Courses List & CGPA Tracker (Scrollable) */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 pb-1">
              {(user.marks || []).map((m) => {
                const current = currentCourses[m.courseCode] || {
                  credit: inferCourseCredits(m.courseCode),
                  grade: 'A',
                  defaultGrade: 'A',
                  hasEndSem: true,
                  score: 0,
                  maxScore: gradingScheme.internalWeight
                };

                const score = typeof m.totalScore === 'number'
                  ? m.totalScore
                  : (m.marks?.reduce((acc, c) => acc + (c.score || 0), 0) ?? 0);
                const max = typeof m.maxTotalScore === 'number'
                  ? m.maxTotalScore
                  : (m.marks?.reduce((acc, c) => acc + (c.maxScore || 0), 0) ?? 100);

                const hasEndSem = hasEndSemExam(m.courseCode, max);
                // Calculate dynamic end-sem requirement for the student's regulation scale
                const req75 = calculateEndSemRequirement(score, current.grade, hasEndSem, gradingScheme);
                const isExcluded = Boolean(excludedCourses[m.courseCode]);

                return (
                  <div
                    key={m.courseCode}
                    className={`p-3.5 sm:p-4 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] flex flex-col gap-2.5 transition-opacity ${
                      isExcluded ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                          <span className="text-[11px] font-bold text-[#111111] dark:text-[#FAFAFA]">
                            {m.courseCode}
                          </span>
                          <span className="text-[#71717A]/50 dark:text-[#A1A1AA]/40 text-[10px]">•</span>
                          {editingCreditCode === m.courseCode ? (
                            <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10">
                              <input
                                type="number"
                                min={0}
                                max={20}
                                step={0.5}
                                defaultValue={current.credit}
                                autoFocus
                                onBlur={(e) => {
                                  handleCreditOverrideChange(m.courseCode, e.target.value);
                                  setEditingCreditCode(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleCreditOverrideChange(m.courseCode, (e.target as HTMLInputElement).value);
                                    setEditingCreditCode(null);
                                  } else if (e.key === 'Escape') {
                                    setEditingCreditCode(null);
                                  }
                                }}
                                aria-label={`credits for ${m.courseCode}`}
                                className="w-11 bg-transparent text-[11px] font-bold text-[#111111] dark:text-[#FAFAFA] focus:outline-none tabular-nums"
                              />
                              <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA]">cr</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingCreditCode(m.courseCode)}
                              title="click to override course credits"
                              className={`text-[11px] transition-colors cursor-pointer hover:underline underline-offset-2 ${
                                m.courseCode in creditOverrides
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                              }`}
                            >
                              {current.credit} credits{m.courseCode in creditOverrides ? ' *' : ''}
                            </button>
                          )}
                          {m.courseCode in creditOverrides && editingCreditCode !== m.courseCode && (
                            <button
                              type="button"
                              onClick={() => handleResetCourseCredit(m.courseCode)}
                              title="reset overridden credit"
                              className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          )}
                          <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                            internals {score} / {max}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleExcludeCourse(m.courseCode)}
                            aria-pressed={isExcluded}
                            aria-label={isExcluded ? `include ${m.courseCode} in gpa` : `exclude ${m.courseCode} from gpa`}
                            title={isExcluded ? 'Include in GPA' : 'Exclude from GPA'}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isExcluded
                                ? 'text-[#111111] dark:text-[#FAFAFA] bg-black/10 dark:bg-white/10'
                                : 'text-[#71717A] dark:text-[#A1A1AA] opacity-55 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                            }`}
                          >
                            {isExcluded ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <div
                          className={`text-xs sm:text-sm font-bold text-[#111111] dark:text-[#FAFAFA] lowercase truncate mt-1 ${
                            isExcluded ? 'line-through decoration-black/30 dark:decoration-white/30' : ''
                          }`}
                        >
                          {formatCourseTitle(m.courseTitle)}
                        </div>
                      </div>

                      {/* Grade Selector Pills */}
                      <div className={`flex items-center space-x-1 shrink-0 transition-opacity ${isExcluded ? 'opacity-35 pointer-events-none' : ''}`}>
                        {GRADES_ORDER.map((g) => {
                          const isSelected = current.grade === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => handleGradeChange(m.courseCode, g)}
                              className={`px-2 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${isSelected
                                ? ['O', 'A+'].includes(g)
                                  ? 'bg-emerald-500 text-white shadow-xs'
                                  : ['A', 'B+'].includes(g)
                                    ? 'bg-indigo-500 text-white shadow-xs'
                                    : g === 'B'
                                      ? 'bg-amber-500 text-white shadow-xs'
                                      : 'bg-rose-500 text-white shadow-xs'
                                : 'bg-black/5 dark:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
                                }`}
                            >
                              {g}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* End-Semester 75 Marks Requirement Status Bar */}
                    <div className="pt-2 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-xs">
                      {isExcluded ? (
                        <>
                          <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                            excluded from gpa calculation
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleExcludeCourse(m.courseCode)}
                            className="text-[11px] font-medium text-[#111111] dark:text-[#FAFAFA] hover:underline lowercase cursor-pointer"
                          >
                            include
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center space-x-1.5">
                            <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                              requirement for grade {current.grade}:
                            </span>
                            {hasEndSem ? (
                              !req75.isAchievable ? (
                                <span className="text-[11px] font-medium text-rose-500 lowercase">
                                  {req75.displayText}
                                </span>
                              ) : req75.isAlreadySecured ? (
                                <span className="text-[11px] font-medium text-emerald-500 dark:text-emerald-400 lowercase">
                                  {req75.displayText}
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium text-[#111111] dark:text-[#FAFAFA] lowercase">
                                  {req75.displayText}
                                </span>
                              )
                            ) : (
                              <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                                100% internal (no end sem exam)
                              </span>
                            )}
                          </div>

                          {hasEndSem && req75.isAchievable && !req75.isAlreadySecured && (
                            <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase hidden sm:inline">
                              ({req75.marksNeededFromEndSem}/{gradingScheme.endSemWeight} converted)
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Collapsible Previous Semesters (Local CGPA Tracker) */}
              <div className="mt-1 rounded-2xl border border-black/[0.06] dark:border-white/[0.06] bg-black/[0.015] dark:bg-white/[0.015] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsCgpaOpen((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
                >
                  <span className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                    <span>previous semesters (cgpa tracker)</span>
                    {cumulative.hasPastSemesters && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                        • {pastSemesters.length} saved • cgpa {cumulative.cgpa.toFixed(2)}
                      </span>
                    )}
                  </span>
                  {isCgpaOpen ? <ChevronUp className="w-3.5 h-3.5 text-[#71717A] shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" />}
                </button>

                {isCgpaOpen && (
                  <div className="px-4 pb-3.5 pt-2 border-t border-black/[0.05] dark:border-white/[0.05] space-y-2.5">
                    {pastSemesters.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {pastSemesters.map((s) => (
                          <div
                            key={s.id}
                            className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-[11px] text-[#111111] dark:text-[#FAFAFA]"
                          >
                            <span className="font-semibold lowercase">{s.semester}</span>
                            <span className="text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
                              {s.sgpa.toFixed(2)} • {s.credits}cr
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePastSemester(s.id)}
                              aria-label={`remove ${s.semester}`}
                              className="text-[#71717A] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newSemLabel}
                        onChange={(e) => setNewSemLabel(e.target.value)}
                        placeholder={`sem ${pastSemesters.length + 1}`}
                        className="w-24 px-2.5 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none lowercase"
                      />
                      <input
                        type="number"
                        min={1}
                        max={60}
                        step={0.5}
                        value={newSemCredits}
                        onChange={(e) => setNewSemCredits(e.target.value)}
                        placeholder="credits"
                        className="w-20 px-2.5 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none tabular-nums"
                      />
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.01}
                        value={newSemSgpa}
                        onChange={(e) => setNewSemSgpa(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddPastSemester();
                        }}
                        placeholder="sgpa (e.g. 8.9)"
                        className="w-32 px-2.5 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-[#111111] dark:text-[#FAFAFA] border border-black/[0.06] dark:border-white/[0.06] focus:outline-none tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddPastSemester}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-semibold lowercase hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>add</span>
                      </button>
                    </div>
                    <p className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      stored strictly on this device • click any course&apos;s credit chip above to override it
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Controls */}
            <div className="shrink-0 pt-4 mt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
              <button
                onClick={handleReset}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-2xl bg-black/5 dark:bg-white/5 text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors lowercase cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>reset to best possible</span>
              </button>

              <button
                onClick={onClose}
                className="px-5 py-2 rounded-2xl bg-[#111111] dark:bg-[#FAFAFA] text-[#FAFAFA] dark:text-[#09090B] text-xs font-bold lowercase hover:opacity-90 transition-opacity cursor-pointer"
              >
                apply & close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
