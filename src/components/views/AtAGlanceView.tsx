import React, { useMemo, useState } from 'react';
import { useSession } from '../../context/SessionContext';
import { calculateAttendanceMargin } from '../../api/margin';
import { 
  calculateCreditWeightedGpa, 
  calculateBestPossibleGrade,
  getGradingScheme,
  inferCourseCredits,
  formatCourseTitle 
} from '../../api/grades';
import { getUpcomingEvents } from '../../data/academicCalendar';
import { stripEmployeeId } from '../../utils/facultyMatcher';
import { TimetableSlot, hasAssignedVenue } from '../../api/types';
import { GpaPredictorModal } from '../modals/GpaPredictorModal';
import { 
  MapPin, 
  ArrowUpRight,
  BookOpen,
  Users
} from 'lucide-react';
import {
  InteractiveBentoCard,
  StaggerContainer,
  StaggerItem,
  AnimatedNumber,
  AnimatedProgressBar,
  SpringPress
} from '../common/motion';

export const AtAGlanceView: React.FC = () => {
  const { 
    user, 
    timetable, 
    currentDayOrder, 
    isHoliday, 
    holidayName,
    setActiveTab, 
    openCourseAttendance,
    openCourseMarks,
    openFaculty,
    todayDateStr,
    currentTime,
    attendanceTargetPercent = 75
  } = useSession();
  const [isGpaPredictorOpen, setIsGpaPredictorOpen] = useState(false);

  if (!user) return null;

  const totalConducted = user.attendance.reduce((acc, c) => acc + c.hoursConducted, 0);
  const totalPresent = user.attendance.reduce((acc, c) => acc + c.hoursPresent, 0);
  const overallPercent = totalConducted > 0 ? Math.round((totalPresent / totalConducted) * 1000) / 10 : 100;
  const overallMargin = calculateAttendanceMargin(totalConducted, totalPresent);

  // Active regulation grading scheme (50/50 from 100 for RA26 / sem 1-2, 60/40 from 75 otherwise)
  const gradingScheme = useMemo(() => getGradingScheme(user.profile), [user.profile]);

  // Credit-weighted GPA and internal marks aggregate
  const gpaData = useMemo(() => {
    return calculateCreditWeightedGpa(user.marks, 'best-possible', gradingScheme);
  }, [user.marks, gradingScheme]);

  // Today's classes for current Day Order strictly from the authenticated student's timetable
  const activeTimetableDays = timetable?.days ?? {};

  const todayClasses = (!isHoliday && currentDayOrder > 0)
    ? (activeTimetableDays[currentDayOrder] || [])
        .slice(0, 12)
        .filter(
          (s) => s.courseTitle !== 'Free Period' && s.courseTitle !== 'No class' && hasAssignedVenue(s.room)
        )
    : [];

  // Helper to determine if a class is currently ongoing based on current minutes
  const currentMinutes = currentTime ? (currentTime.hours * 60 + currentTime.minutes) : (new Date().getHours() * 60 + new Date().getMinutes());

  const isClassOngoing = (slot: TimetableSlot): boolean => {
    if (isHoliday || currentDayOrder <= 0) return false;

    // SRM standard 12-period timing map (in minutes from midnight)
    const periodTimes: Record<number, { start: number; end: number }> = {
      1: { start: 8 * 60, end: 8 * 60 + 50 },
      2: { start: 8 * 60 + 50, end: 9 * 60 + 40 },
      3: { start: 9 * 60 + 45, end: 10 * 60 + 35 },
      4: { start: 10 * 60 + 40, end: 11 * 60 + 30 },
      5: { start: 11 * 60 + 35, end: 12 * 60 + 25 },
      6: { start: 12 * 60 + 30, end: 13 * 60 + 20 },
      7: { start: 13 * 60 + 25, end: 14 * 60 + 15 },
      8: { start: 14 * 60 + 20, end: 15 * 60 + 10 },
      9: { start: 15 * 60 + 10, end: 16 * 60 },
      10: { start: 16 * 60, end: 16 * 60 + 50 },
      11: { start: 16 * 60 + 50, end: 17 * 60 + 30 },
      12: { start: 17 * 60 + 30, end: 18 * 60 + 10 },
    };

    const slotNumMatch = slot.slotName?.match(/\d+/);
    const slotNum = slotNumMatch ? parseInt(slotNumMatch[0], 10) : null;
    if (slotNum && periodTimes[slotNum]) {
      const { start, end } = periodTimes[slotNum];
      return currentMinutes >= start && currentMinutes < end;
    }

    if (slot.timeRange && slot.timeRange.includes('-')) {
      const parts = slot.timeRange.split('-');
      const startStr = parts[0]?.trim() || '';
      const endStr = parts[1]?.trim() || '';
      const parseMins = (tStr: string) => {
        const [hPart, mPart] = tStr.split(':').map(Number);
        if (isNaN(hPart) || isNaN(mPart)) return null;
        let h = hPart;
        if (h >= 1 && h <= 7) h += 12; // 12-hour PM conversion for afternoon classes
        return h * 60 + mPart;
      };
      const sMin = parseMins(startStr);
      const eMin = parseMins(endStr);
      if (sMin !== null && eMin !== null) {
        return currentMinutes >= sMin && currentMinutes < eMin;
      }
    }

    return false;
  };

  // Critical attendance subjects closest to 75% cutoff
  const attentionCourses = user.attendance
    .map((c) => ({ ...c, marginInfo: calculateAttendanceMargin(c.hoursConducted, c.hoursPresent) }))
    .sort((a, b) => a.attendancePercent - b.attendancePercent)
    .slice(0, 3);

  // Critical internal marks courses needing attention (lowest internal score percentages)
  const attentionMarksCourses = useMemo(() => {
    return (user.marks || [])
      .map((m) => {
        const total = typeof m.totalScore === 'number' ? m.totalScore : 0;
        const maxTotal = typeof m.maxTotalScore === 'number' && m.maxTotalScore > 0 ? m.maxTotalScore : gradingScheme.internalWeight;
        const bestGrade = calculateBestPossibleGrade(m.courseCode, total, maxTotal, gradingScheme);
        const credits = inferCourseCredits(m.courseCode, m.credit);
        const percentage = (total / maxTotal) * 100;
        return {
          ...m,
          totalScore: total,
          maxTotalScore: maxTotal,
          bestGrade,
          credits,
          percentage
        };
      })
      .sort((a, b) => a.percentage - b.percentage)
      .slice(0, 3);
  }, [user.marks, gradingScheme]);

  const studentFirstName = (user.profile.name || 'student').toLowerCase().split(' ')[0];

  return (
    <div className="p-4 sm:p-6 lg:p-8 pb-6 sm:pb-8 max-w-7xl mx-auto w-full space-y-5">
      {/* Interlocking Bento Grid with grid-auto-flow: dense */}
      <StaggerContainer className="grid grid-cols-12 gap-5 [grid-auto-flow:dense]">
        
        {/* 1. Hero Greeting Tile (col-span-12 xl:col-span-6) */}
        <StaggerItem className="col-span-12 xl:col-span-6">
          <InteractiveBentoCard className="w-full h-full p-6 sm:p-8 flex flex-col justify-between min-h-[220px] relative overflow-hidden">
            {/* Subtle Ambient Background Gradient Glow */}
            <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-bl from-white/[0.04] dark:from-white/[0.03] to-transparent pointer-events-none rounded-full blur-2xl -mr-16 -mt-16" />

            {/* Top Pill Row */}
            <div className="flex items-center justify-between gap-2 z-10">
              <span className="text-xs font-semibold tracking-tight text-[#71717A] dark:text-[#A1A1AA] lowercase">
                overview
              </span>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-medium text-[#111111] dark:text-[#FAFAFA] lowercase">
                  {isHoliday ? 'holiday' : `day order ${currentDayOrder}`}
                </span>
              </div>
            </div>

            {/* Core Hero Heading */}
            <div className="my-5 z-10">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
                hey,{' '}
                <SpringPress
                  onClick={() => setActiveTab('profile')}
                  className="hover:underline underline-offset-8 decoration-black/20 dark:decoration-white/20 transition-all cursor-pointer hover:opacity-85 text-left inline-block"
                  title="view student profile"
                >
                  {studentFirstName}.
                </SpringPress>
              </h1>
              <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] mt-2 lowercase font-normal leading-relaxed">
                {isHoliday
                  ? 'no lectures scheduled today'
                  : todayClasses.length === 0
                  ? 'no classes scheduled today'
                  : `${todayClasses.length} lectures scheduled today • margin ${overallMargin.label}`}
              </p>
            </div>

            {/* Micro-Metrics Bar */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3.5 border-t border-black/[0.06] dark:border-white/[0.06] text-xs text-[#71717A] dark:text-[#A1A1AA] z-10">
              <span className="text-[#111111] dark:text-[#FAFAFA] font-medium">{user.attendance.length} subjects</span>
              <span>•</span>
              <span>sem {user.profile.semester}</span>
              <span>•</span>
              <span>batch {user.profile.comboBatch || '2/2'}</span>
            </div>
          </InteractiveBentoCard>
        </StaggerItem>

        {/* 2. Overall Attendance Tile (Clean Minimal Metric, No Radial Graph) (col-span-12 sm:col-span-6 xl:col-span-3) */}
        <StaggerItem className="col-span-12 sm:col-span-6 xl:col-span-3">
          <InteractiveBentoCard 
            onClick={() => setActiveTab('attendance')}
            className="w-full h-full p-6 sm:p-7 flex flex-col justify-between cursor-pointer hover:border-black/20 dark:hover:border-white/20 transition-all min-h-[220px]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-tight text-[#71717A] dark:text-[#A1A1AA] lowercase">
                attendance
              </span>
              <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] lowercase">
                target {attendanceTargetPercent}%
              </span>
            </div>

            {/* Core Attendance Display */}
            <div className="my-auto py-2">
              <div className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                <AnimatedNumber value={overallPercent} decimals={1} suffix="%" />
              </div>

              {/* Attendance Hours Summary */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">attended</span>
                  <span className="font-medium tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                    {totalPresent} of {totalConducted} hrs
                  </span>
                </div>

                {/* Minimal Single Hairline Bar */}
                <AnimatedProgressBar
                  value={overallPercent}
                  max={100}
                  colorClass={Number(overallPercent) >= 75 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gradient-to-r from-rose-500 to-rose-400'}
                  className="h-1.5"
                />
              </div>
            </div>

            {/* Margin Status Footer */}
            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-xs">
              <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">margin</span>
              <span className={`font-medium lowercase ${Number(overallPercent) >= 75 ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`}>
                {overallMargin.label}
              </span>
            </div>
          </InteractiveBentoCard>
        </StaggerItem>

        {/* 3. Predicted GPA & Internals Tile (col-span-12 sm:col-span-6 xl:col-span-3) */}
        <StaggerItem className="col-span-12 sm:col-span-6 xl:col-span-3">
          <InteractiveBentoCard 
            onClick={() => setIsGpaPredictorOpen(true)}
            className="w-full h-full p-6 sm:p-7 flex flex-col justify-between cursor-pointer hover:border-black/20 dark:hover:border-white/20 transition-all min-h-[220px]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-tight text-[#71717A] dark:text-[#A1A1AA] lowercase">
                predicted gpa
              </span>
              <span className="text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] lowercase">
                {gpaData.totalCredits} credits
              </span>
            </div>

            {/* Core GPA Big Display */}
            <div className="my-auto py-2">
              <div className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                <AnimatedNumber value={gpaData.gpa} decimals={2} />
              </div>

              {/* Internal Marks Summary */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">internals</span>
                  <span className="font-medium tabular-nums text-[#111111] dark:text-[#FAFAFA]">
                    {gpaData.totalScore} / {gpaData.maxScore}
                  </span>
                </div>

                {/* Minimal Single Hairline Bar */}
                <AnimatedProgressBar
                  value={gpaData.percentage}
                  max={100}
                  colorClass={gpaData.percentage >= 75 ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gradient-to-r from-rose-500 to-rose-400'}
                  className="h-1.5"
                />
              </div>
            </div>

            {/* Aggregate Percentage Footer */}
            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
              <span className="lowercase">aggregate</span>
              <span className="font-medium text-[#111111] dark:text-[#FAFAFA] tabular-nums">
                <AnimatedNumber value={gpaData.percentage} decimals={1} suffix="%" />
              </span>
            </div>
          </InteractiveBentoCard>
        </StaggerItem>

        {/* 4. Today's Lectures Bento Tile (col-span-12 lg:col-span-7) */}
        <StaggerItem className="col-span-12 lg:col-span-7">
          <InteractiveBentoCard className="w-full h-full p-6 sm:p-8 flex flex-col justify-between">
            <div className="flex items-center justify-between pb-3.5 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div>
                <h2 className="text-base font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                  today's lectures
                </h2>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                  {isHoliday 
                    ? 'holiday • no sessions scheduled' 
                    : `${todayClasses.length} sessions scheduled today`}
                </p>
              </div>
              <SpringPress
                onClick={() => setActiveTab('timetable')}
                className="text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center space-x-1 transition-colors"
              >
                <span className="lowercase">full week</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </SpringPress>
            </div>

            {/* Class Timeline */}
            <div className="flex-1 flex flex-col divide-y divide-black/[0.04] dark:divide-white/[0.04] my-2">
              {todayClasses.length === 0 ? (
                <div
                  data-testid={isHoliday ? 'holiday-empty-illustration' : 'no-lectures-empty'}
                  className="flex-1 flex flex-col items-center justify-center py-6 sm:py-8 text-center"
                >
                  {isHoliday ? (
                    <>
                      <div className="relative flex items-center justify-center w-36 h-28 mb-4 text-[#111111] dark:text-[#FAFAFA]">
                        {/* Soft ambient halo */}
                        <div className="absolute w-24 h-24 rounded-full bg-current opacity-[0.045]" />
                        <svg
                          viewBox="0 0 160 120"
                          fill="none"
                          aria-hidden="true"
                          className="relative w-36 h-28 text-current"
                        >
                          {/* Subtle concentric horizon arc */}
                          <path
                            d="M28 84 A52 52 0 0 1 132 84"
                            stroke="currentColor"
                            strokeOpacity="0.12"
                            strokeWidth="1.25"
                            strokeDasharray="3 4"
                            strokeLinecap="round"
                          />

                          {/* Quiet sun rising behind tabletop */}
                          <path
                            d="M52 84 A28 28 0 0 1 108 84"
                            fill="currentColor"
                            fillOpacity="0.06"
                            stroke="currentColor"
                            strokeOpacity="0.32"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          {/* Delicate sun rays */}
                          <path d="M80 44 V38" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4" strokeLinecap="round" />
                          <path d="M58 52 L54 48" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.4" strokeLinecap="round" />
                          <path d="M102 52 L106 48" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.4" strokeLinecap="round" />

                          {/* Small floating cloud on left */}
                          <path
                            d="M24 66 H46 C49.5 66 52 63.5 52 60.5 C52 57.5 49.5 55 46.5 55 C45.8 51.8 43 49.5 39.5 49.5 C36.2 49.5 33.4 51.7 32.5 54.8 C29.5 55 27 57.3 27 60.5 C27 63.5 24 66 24 66 Z"
                            fill="currentColor"
                            fillOpacity="0.045"
                            stroke="currentColor"
                            strokeOpacity="0.28"
                            strokeWidth="1.35"
                            strokeLinejoin="round"
                          />

                          {/* Delicate sparkle on right */}
                          <path
                            d="M126 42 Q126 48 132 48 Q126 48 126 54 Q126 48 120 48 Q126 48 126 42 Z"
                            fill="currentColor"
                            fillOpacity="0.22"
                          />
                          <circle cx="114" cy="36" r="1.4" fill="currentColor" fillOpacity="0.2" />

                          {/* Ceramic mug resting on the horizon line */}
                          <path
                            d="M66 66 H92 V80 C92 82.2 90.2 84 88 84 H70 C67.8 84 66 82.2 66 80 V66 Z"
                            fill="var(--color-bento-card, #ffffff)"
                            stroke="currentColor"
                            strokeOpacity="0.58"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          {/* Mug handle */}
                          <path
                            d="M92 70 H96 C98.5 70 100.5 71.8 100.5 74.2 C100.5 76.6 98.5 78.4 96 78.4 H92"
                            stroke="currentColor"
                            strokeOpacity="0.5"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          {/* Subtle steam wisps */}
                          <path
                            d="M74 60 C72.5 57.5 75.5 55 74 52.5"
                            stroke="currentColor"
                            strokeOpacity="0.34"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                          />
                          <path
                            d="M80 58 C78.5 55.2 81.5 52.5 80 49.5"
                            stroke="currentColor"
                            strokeOpacity="0.38"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                          />
                          <path
                            d="M86 60 C84.5 57.5 87.5 55 86 52.5"
                            stroke="currentColor"
                            strokeOpacity="0.3"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                          />

                          {/* Small sprig / leaf tucked next to mug */}
                          <path
                            d="M52 84 C52 78 56 75 61 75 C61 80 57 84 52 84 Z"
                            fill="currentColor"
                            fillOpacity="0.08"
                            stroke="currentColor"
                            strokeOpacity="0.38"
                            strokeWidth="1.3"
                            strokeLinejoin="round"
                          />

                          {/* Tabletop / horizon grounding line */}
                          <path
                            d="M22 84 H138"
                            stroke="currentColor"
                            strokeOpacity="0.22"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          <path
                            d="M42 91 H118"
                            stroke="currentColor"
                            strokeOpacity="0.1"
                            strokeWidth="1.25"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>
                      <p className="text-sm font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase">
                        {holidayName || 'holiday'}
                      </p>
                      <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1">
                        no lectures scheduled — take it easy today
                      </p>
                    </>
                  ) : (
                    <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                      no lectures scheduled for today
                    </span>
                  )}
                </div>
              ) : (
                todayClasses.map((slot, idx) => {
                  const isOngoing = isClassOngoing(slot);
                  return (
                    <div
                      key={idx}
                      className={`py-2.5 px-3 -mx-3 rounded-xl flex items-start justify-between gap-3 transition-colors ${
                        isOngoing
                          ? 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.14] border border-emerald-500/25 shadow-2xs'
                          : 'border border-transparent'
                      }`}
                    >
                      <div className="flex items-start space-x-3 min-w-0">
                        <div
                          className={`w-24 shrink-0 text-xs font-semibold tabular-nums pt-0.5 flex items-center gap-1.5 ${
                            isOngoing
                              ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                              : 'text-[#111111] dark:text-[#FAFAFA]'
                          }`}
                        >
                          {isOngoing && (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse shrink-0"
                            />
                          )}
                          <span>{slot.timeRange}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-[#111111] dark:text-[#FAFAFA] truncate lowercase">
                            {formatCourseTitle(slot.courseTitle)}
                          </div>
                          <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] flex items-center space-x-2 mt-0.5">
                            <span className="">{slot.courseCode}</span>
                            {slot.faculty && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openFaculty(slot.faculty!);
                                }}
                                className="hover:underline hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer text-left"
                                title="view faculty in finder"
                              >
                                • {stripEmployeeId(slot.faculty)}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {slot.room && (
                        <span
                          className={`shrink-0 inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] border transition-colors ${
                            isOngoing
                              ? 'bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                              : 'bg-black/5 dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.08] text-[#71717A] dark:text-[#A1A1AA]'
                          }`}
                        >
                          <MapPin className="w-2.5 h-2.5" />
                          <span>{slot.room}</span>
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {todayClasses.length > 0 && todayClasses[0].room && (
              <div className="pt-2 text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                first venue: {todayClasses[0].room.toLowerCase()}
              </div>
            )}
          </InteractiveBentoCard>
        </StaggerItem>

        {/* 5. Events & Calendar Milestones Tile with Weekly Cycle Streak (col-span-12 lg:col-span-5) */}
        <StaggerItem className="col-span-12 lg:col-span-5">
          <InteractiveBentoCard className="w-full h-full p-6 sm:p-8 flex flex-col justify-between">
            <div className="flex items-center justify-between pb-3.5 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div>
                <h2 className="text-base font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                  academic milestones
                </h2>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                  official schedule & upcoming events
                </p>
              </div>
              <SpringPress
                onClick={() => setActiveTab('calendar')}
                className="text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center space-x-1 transition-colors cursor-pointer group"
              >
                <span className="lowercase">calendar</span>
                <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </SpringPress>
            </div>

            {/* Upcoming Academic Events (Strictly 5 upcoming events, no past dates) */}
            <div className="divide-y divide-black/[0.04] dark:divide-white/[0.04] my-2">
              {getUpcomingEvents(5, todayDateStr).slice(0, 5).map((event, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase truncate">
                      {event.title}
                    </div>
                    <div className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] mt-0.5">
                      {event.date}
                    </div>
                  </div>
                  <span className={`shrink-0 text-[11px] font-medium lowercase ${
                    event.category === 'holiday'
                      ? 'text-rose-500 dark:text-rose-400'
                      : event.category === 'exam'
                      ? 'text-amber-500 dark:text-amber-400'
                      : event.category === 'milestone'
                      ? 'text-indigo-500 dark:text-indigo-400'
                      : 'text-emerald-500 dark:text-emerald-400'
                  }`}>
                    {event.category}
                  </span>
                </div>
              ))}
            </div>

            {/* Feature 1: Weekly 5-Day Cycle Streak Tracker */}
            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-xs text-[#71717A] dark:text-[#A1A1AA]">
              <span className="lowercase">{isHoliday ? 'cycle paused' : 'weekly cycle'}</span>
              <div className="flex items-center space-x-1.5">
                {['d1', 'd2', 'd3', 'd4', 'd5'].map((d, i) => {
                  const dayNum = i + 1;
                  const isCurrent = !isHoliday && dayNum === currentDayOrder;
                  const isPast = !isHoliday && dayNum < currentDayOrder;

                  return (
                    <span
                      key={d}
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] transition-colors ${
                        isCurrent
                          ? 'bg-emerald-500 text-white font-bold shadow-xs'
                          : isPast
                          ? 'bg-black/10 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA]'
                          : 'border border-black/10 dark:border-white/10 text-[#71717A] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {d}
                    </span>
                  );
                })}
              </div>
            </div>
          </InteractiveBentoCard>
        </StaggerItem>

        {/* 6. Quick Action Shortcuts: Notes Repository & Faculty Finder (Side by Side) */}
        <StaggerItem className="col-span-12 md:col-span-6">
          <InteractiveBentoCard 
            onClick={() => setActiveTab('notes')}
            className="w-full h-full p-5 sm:p-6 flex flex-col justify-between gap-4 cursor-pointer hover:border-black/20 dark:hover:border-white/20 transition-all group"
          >
            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center shrink-0 text-[#111111] dark:text-[#FAFAFA]">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[#111111] dark:text-[#FAFAFA] lowercase group-hover:underline underline-offset-2 truncate">
                  study material & past papers
                </h3>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1 leading-relaxed">
                  lecture slides, question papers & syllabus
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-black/[0.04] dark:border-white/[0.04] text-xs text-[#71717A] dark:text-[#A1A1AA]">
              <span className="text-[11px] lowercase opacity-75">repository</span>
              <div className="flex items-center space-x-1 group-hover:text-[#111111] dark:group-hover:text-[#FAFAFA] transition-colors shrink-0">
                <span className="lowercase">open repository</span>
                <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </div>
          </InteractiveBentoCard>
        </StaggerItem>

        <StaggerItem className="col-span-12 md:col-span-6">
          <InteractiveBentoCard 
            onClick={() => setActiveTab('faculty')}
            className="w-full h-full p-5 sm:p-6 flex flex-col justify-between gap-4 cursor-pointer hover:border-black/20 dark:hover:border-white/20 transition-all group"
          >
            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center shrink-0 text-[#111111] dark:text-[#FAFAFA]">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[#111111] dark:text-[#FAFAFA] lowercase group-hover:underline underline-offset-2 truncate">
                  faculty finder
                </h3>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1 leading-relaxed">
                  cabins, official emails & contacts
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-black/[0.04] dark:border-white/[0.04] text-xs text-[#71717A] dark:text-[#A1A1AA]">
              <span className="text-[11px] lowercase opacity-75">directory</span>
              <div className="flex items-center space-x-1 group-hover:text-[#111111] dark:group-hover:text-[#FAFAFA] transition-colors shrink-0">
                <span className="lowercase">find faculty</span>
                <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </div>
          </InteractiveBentoCard>
        </StaggerItem>

        {/* 7. Combined Spotlight Card: Attendance Margin & Internal Marks Side by Side */}
        {(attentionCourses.length > 0 || attentionMarksCourses.length > 0) && (
          <StaggerItem className="col-span-12">
            <InteractiveBentoCard className="w-full h-full p-6 sm:p-8" enableTilt={false}>
              <div
                data-testid="combined-spotlight-card"
                className={`grid grid-cols-1 ${
                  attentionCourses.length > 0 && attentionMarksCourses.length > 0
                    ? 'lg:grid-cols-2 gap-6 lg:gap-0'
                    : ''
                }`}
              >
                {/* Left Column: Attendance Margin Spotlight */}
                {attentionCourses.length > 0 && (
                  <div
                    className={`flex flex-col min-w-0 ${
                      attentionMarksCourses.length > 0 ? 'lg:pr-7' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 pb-4 mb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
                      <div className="min-w-0">
                        <h2 className="text-base font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                          attendance margin spotlight
                        </h2>
                        <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                          courses closest to the 75% cutoff threshold
                        </p>
                      </div>
                      <SpringPress
                        onClick={() => setActiveTab('attendance')}
                        className="shrink-0 whitespace-nowrap text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center space-x-1 transition-colors cursor-pointer group pt-0.5"
                      >
                        <span className="lowercase">all subjects ({user.attendance.length})</span>
                        <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </SpringPress>
                    </div>

                    <div className="flex flex-col gap-3 flex-1">
                      {attentionCourses.map((c) => {
                        const isDanger = c.attendancePercent < 75;
                        const isBorderline = c.attendancePercent >= 75 && c.attendancePercent < 80;
                        const marginLabel = isDanger
                          ? `${c.marginInfo.required} needed`
                          : (c.marginInfo.margin > 0 ? `+${c.marginInfo.margin} margin` : '0 margin');

                        return (
                          <div
                            key={c.courseCode}
                            onClick={() => openCourseAttendance(c.courseCode)}
                            className="flex-1 p-4 rounded-2xl bg-black/[0.025] dark:bg-white/[0.04] transition-all cursor-pointer flex flex-col justify-between hover:bg-black/[0.045] dark:hover:bg-white/[0.06] hover:scale-[1.008] active:scale-[0.992]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <span className="inline-block text-[11px] font-bold text-[#71717A] dark:text-[#A1A1AA]">
                                  {c.courseCode}
                                </span>
                                <div className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] truncate lowercase mt-2">
                                  {formatCourseTitle(c.courseTitle)}
                                </div>
                              </div>
                              <span
                                className={`shrink-0 text-base font-extrabold tabular-nums leading-none pt-0.5 ${
                                  isDanger ? 'text-rose-500 dark:text-rose-400' : 'text-[#111111] dark:text-[#FAFAFA]'
                                }`}
                              >
                                <AnimatedNumber value={c.attendancePercent} decimals={1} suffix="%" />
                              </span>
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-[11px]">
                              <span className="text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
                                {c.hoursPresent}/{c.hoursConducted} hrs
                              </span>
                              <span
                                className={`font-bold text-xs ${
                                  isDanger
                                    ? 'text-rose-500 dark:text-rose-400'
                                    : isBorderline
                                    ? 'text-amber-500 dark:text-amber-400'
                                    : 'text-[#111111] dark:text-[#FAFAFA]'
                                }`}
                              >
                                {marginLabel}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Right Column: Internal Marks Spotlight */}
                {attentionMarksCourses.length > 0 && (
                  <div
                    className={`flex flex-col min-w-0 ${
                      attentionCourses.length > 0
                        ? 'pt-6 lg:pt-0 lg:pl-7 border-t lg:border-t-0 lg:border-l border-black/[0.06] dark:border-white/[0.06]'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 pb-4 mb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
                      <div className="min-w-0">
                        <h2 className="text-base font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                          internal marks spotlight
                        </h2>
                        <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                          courses with lowest internal score calibration
                        </p>
                      </div>
                      <SpringPress
                        onClick={() => setActiveTab('marks')}
                        className="shrink-0 whitespace-nowrap text-xs text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] flex items-center space-x-1 transition-colors cursor-pointer group pt-0.5"
                      >
                        <span className="lowercase">all courses ({user.marks.length})</span>
                        <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </SpringPress>
                    </div>

                    <div className="flex flex-col gap-3 flex-1">
                      {attentionMarksCourses.map((m) => {
                        const gradeCode = m.bestGrade.grade;
                        const req = m.bestGrade.requirement75ForBestGrade;

                        return (
                          <div
                            key={m.courseCode}
                            onClick={() => openCourseMarks(m.courseCode)}
                            className="flex-1 p-4 rounded-2xl bg-black/[0.025] dark:bg-white/[0.04] transition-all cursor-pointer flex flex-col justify-between hover:bg-black/[0.045] dark:hover:bg-white/[0.06] hover:scale-[1.008] active:scale-[0.992]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center space-x-1.5 min-w-0">
                                <span className="shrink-0 text-[11px] font-bold text-[#71717A] dark:text-[#A1A1AA]">
                                  {m.courseCode}
                                </span>
                                <span className="shrink-0 text-[10px] text-[#71717A]/50 dark:text-[#A1A1AA]/40">•</span>
                                <span className="shrink-0 text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                                  {m.credits} cr
                                </span>
                              </div>
                              <span className="shrink-0 text-[11px] font-bold text-[#111111] dark:text-[#FAFAFA] lowercase">
                                grade {gradeCode.toLowerCase()}
                              </span>
                            </div>

                            <div className="text-xs font-semibold text-[#111111] dark:text-[#FAFAFA] truncate lowercase mt-2">
                              {formatCourseTitle(m.courseTitle)}
                            </div>

                            {/* Score Bar */}
                            <div className="mt-2.5 space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-[#111111] dark:text-[#FAFAFA] tabular-nums">
                                  {m.totalScore} / {m.maxTotalScore}
                                </span>
                                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
                                  <AnimatedNumber value={m.percentage} decimals={1} suffix="% internal" />
                                </span>
                              </div>
                              <AnimatedProgressBar
                                value={m.percentage}
                                max={100}
                                colorClass={
                                  m.percentage >= 75
                                    ? 'bg-emerald-500 dark:bg-emerald-400'
                                    : m.percentage >= 50
                                    ? 'bg-amber-500 dark:bg-amber-400'
                                    : 'bg-rose-500 dark:bg-rose-400'
                                }
                                className="h-1.5"
                              />
                            </div>

                            <div className="mt-2.5 pt-2.5 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between gap-2 text-[10px] text-[#71717A] dark:text-[#A1A1AA]">
                              <span className="lowercase shrink-0">best: {m.bestGrade.bestPossibleTotal}/100</span>
                              <span className="font-bold text-[#111111] dark:text-[#FAFAFA] tabular-nums lowercase truncate">
                                {req.displayText}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </InteractiveBentoCard>
          </StaggerItem>
        )}

      </StaggerContainer>

      {/* GPA Predictor Modal */}
      <GpaPredictorModal
        isOpen={isGpaPredictorOpen}
        onClose={() => setIsGpaPredictorOpen(false)}
      />
    </div>
  );
};
