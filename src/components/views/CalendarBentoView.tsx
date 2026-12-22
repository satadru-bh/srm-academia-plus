import React, { useState, useMemo } from 'react';
import { useSession } from '../../context/SessionContext';
import { 
  getSyncedAcademicEvents, 
  AcademicEvent, 
  getDayOrderForDate 
} from '../../data/academicCalendar';
import { formatCourseTitle } from '../../api/grades';
import { hasAssignedVenue } from '../../api/types';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  InteractiveBentoCard,
  StaggerContainer,
  StaggerItem,
  SpringPress,
  GlidingTabGroup,
  GlidingTabItem,
} from '../common/motion';

const PLANNER_MIN_YEAR = 2027;
const PLANNER_MIN_MONTH = 0; // January 2027
const PLANNER_MAX_YEAR = 2027;
const PLANNER_MAX_MONTH = 5; // June 2027
const PLANNER_MIN_YM = PLANNER_MIN_YEAR * 12 + PLANNER_MIN_MONTH;
const PLANNER_MAX_YM = PLANNER_MAX_YEAR * 12 + PLANNER_MAX_MONTH;

function clampToPlannerMonth(year: number, month: number): { year: number; month: number } {
  const ym = Math.min(PLANNER_MAX_YM, Math.max(PLANNER_MIN_YM, year * 12 + month));
  return { year: Math.floor(ym / 12), month: ym % 12 };
}

export const CalendarBentoView: React.FC = () => {
  const { timetable, todayDateStr } = useSession();
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'exam' | 'holiday' | 'milestone' | 'cultural'>('all');
  
  // Default to active semester month / year, strictly clamped to Even 2026-27 planner (Jan–Jun 2027)
  const initialYM = useMemo(() => {
    const parts = todayDateStr ? todayDateStr.split('-') : [];
    const y = parts[0] ? Number(parts[0]) : new Date().getFullYear();
    const m = parts[1] ? Number(parts[1]) - 1 : new Date().getMonth();
    return clampToPlannerMonth(y, m);
  }, []);
  const [currentYear, setCurrentYear] = useState<number>(initialYM.year);
  const [currentMonth, setCurrentMonth] = useState<number>(initialYM.month);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (todayDateStr && todayDateStr >= '2027-01-01' && todayDateStr <= '2027-06-30') {
      return todayDateStr;
    }
    return '2027-01-07';
  });
  const [monthDirection, setMonthDirection] = useState<number>(1);

  const currentYM = currentYear * 12 + currentMonth;
  const isAtMinMonth = currentYM <= PLANNER_MIN_YM;
  const isAtMaxMonth = currentYM >= PLANNER_MAX_YM;

  // Synchronized academic events including official exam timetable
  const allEvents = useMemo(() => getSyncedAcademicEvents(), []);

  const monthNames = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];

  const handlePrevMonth = () => {
    if (isAtMinMonth) return;
    setMonthDirection(-1);
    const prev = clampToPlannerMonth(currentYear, currentMonth - 1);
    setCurrentYear(prev.year);
    setCurrentMonth(prev.month);
  };

  const handleNextMonth = () => {
    if (isAtMaxMonth) return;
    setMonthDirection(1);
    const next = clampToPlannerMonth(currentYear, currentMonth + 1);
    setCurrentYear(next.year);
    setCurrentMonth(next.month);
  };

  const handleGoToToday = () => {
    const parts = todayDateStr ? todayDateStr.split('-') : [];
    const rawYear = parts[0] ? Number(parts[0]) : new Date().getFullYear();
    const rawMonth = parts[1] ? Number(parts[1]) - 1 : new Date().getMonth();
    const clamped = clampToPlannerMonth(rawYear, rawMonth);
    const targetYM = clamped.year * 12 + clamped.month;
    if (targetYM !== currentYM) {
      setMonthDirection(targetYM > currentYM ? 1 : -1);
    }
    setCurrentYear(clamped.year);
    setCurrentMonth(clamped.month);
    if (todayDateStr && todayDateStr >= '2027-01-01' && todayDateStr <= '2027-06-30') {
      setSelectedDate(todayDateStr);
    } else {
      setSelectedDate('2027-01-07');
    }
  };

  const handleSelectEventDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    const parts = dateStr.split('-');
    if (parts[0] && parts[1]) {
      const clamped = clampToPlannerMonth(Number(parts[0]), Number(parts[1]) - 1);
      const targetYM = clamped.year * 12 + clamped.month;
      if (targetYM !== currentYM) {
        setMonthDirection(targetYM > currentYM ? 1 : -1);
        setCurrentYear(clamped.year);
        setCurrentMonth(clamped.month);
      }
    }
  };

  // Generate calendar days for current month
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sun
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  // Adjust so Monday is 0: (day + 6) % 7
  const startOffset = (firstDayOfMonth + 6) % 7;

  const calendarCells = [];
  for (let i = 0; i < startOffset; i++) {
    calendarCells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const monthStr = String(currentMonth + 1).padStart(2, '0');
    const dayStr = String(d).padStart(2, '0');
    const dateStr = `${currentYear}-${monthStr}-${dayStr}`;
    calendarCells.push(dateStr);
  }

  // Filter only upcoming events from today onwards by default (strictly no past dates)
  const todayStr = todayDateStr;

  const [showUpcomingOnly, setShowUpcomingOnly] = useState<boolean>(true);

  // Filtered list of events (calendar exams strictly restricted to end-semester examinations)
  const filteredEvents = allEvents.filter(e => {
    if (showUpcomingOnly) {
      if (e.date < todayStr) return false;
    }
    if (selectedCategory === 'all') return true;
    return e.category === selectedCategory;
  });

  // Selected date details
  const selectedDayInfo = getDayOrderForDate(selectedDate);
  const selectedEvents = allEvents.filter(e => {
    if (e.date === selectedDate) return true;
    if (e.endDate && selectedDate >= e.date && selectedDate <= e.endDate) return true;
    return false;
  });

  const selectedClasses = (timetable && selectedDayInfo.dayOrder > 0)
    ? (timetable.days[selectedDayInfo.dayOrder] || []).filter(
        s => s.courseTitle && s.courseTitle !== 'Free Period' && s.courseTitle !== 'No class' && hasAssignedVenue(s.room)
      )
    : [];

  const getCategoryBadge = (cat: AcademicEvent['category']) => {
    switch (cat) {
      case 'exam':
        return 'text-amber-500 dark:text-amber-400';
      case 'holiday':
        return 'text-rose-500 dark:text-rose-400';
      case 'milestone':
        return 'text-indigo-500 dark:text-indigo-400';
      case 'cultural':
        return 'text-emerald-500 dark:text-emerald-400';
      default:
        return 'text-[#71717A] dark:text-[#A1A1AA]';
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 pb-6 sm:pb-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] dark:text-[#FAFAFA] lowercase">
            academic calendar
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1">
            even semester 2026-27 official planner, day order cycles & examination milestones
          </p>
        </div>

        {/* Filter Pills */}
        <GlidingTabGroup
          activeKey={selectedCategory}
          role="tablist"
          ariaLabel="Calendar category filter"
          className="calendar-filter-bar flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#FFFFFF] dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.06]"
          pillClassName="rounded-xl bg-black/10 dark:bg-white/10"
        >
          {(['all', 'exam', 'holiday', 'milestone', 'cultural'] as const).map(cat => (
            <GlidingTabItem key={cat} tabKey={cat}>
              <SpringPress
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs lowercase transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'text-[#111111] dark:text-[#FAFAFA] font-bold'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] font-medium'
                }`}
              >
                <span>{cat}</span>
              </SpringPress>
            </GlidingTabItem>
          ))}
        </GlidingTabGroup>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 auto-rows-[minmax(180px,auto)] [grid-auto-flow:dense]">
        
        {/* 1. Monthly Calendar Grid (col-span-12 lg:col-span-7) */}
        <InteractiveBentoCard className="col-span-12 lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Month Header Nav */}
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center space-x-2">
                <CalendarIcon className="w-4 h-4 text-[#71717A] dark:text-[#A1A1AA]" />
                <h2 className="text-base sm:text-lg font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                  {monthNames[currentMonth]} {currentYear}
                </h2>
              </div>
              <div className="flex items-center space-x-1.5">
                <SpringPress
                  onClick={handleGoToToday}
                  scaleHover={1.04}
                  scaleTap={0.96}
                  className="px-2.5 py-1 text-xs font-medium rounded-xl border border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 text-[#111111] dark:text-[#FAFAFA] transition-colors cursor-pointer mr-1"
                >
                  <span>today</span>
                </SpringPress>
                <SpringPress
                  onClick={handlePrevMonth}
                  disabled={isAtMinMonth}
                  aria-disabled={isAtMinMonth}
                  scaleHover={isAtMinMonth ? 1 : 1.08}
                  scaleTap={isAtMinMonth ? 1 : 0.92}
                  className={`p-1.5 rounded-xl transition-colors ${
                    isAtMinMonth
                      ? 'text-[#71717A]/30 dark:text-[#A1A1AA]/25 cursor-not-allowed pointer-events-none'
                      : 'hover:bg-black/5 dark:hover:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] cursor-pointer'
                  }`}
                  aria-label="previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </SpringPress>
                <SpringPress
                  onClick={handleNextMonth}
                  disabled={isAtMaxMonth}
                  aria-disabled={isAtMaxMonth}
                  scaleHover={isAtMaxMonth ? 1 : 1.08}
                  scaleTap={isAtMaxMonth ? 1 : 0.92}
                  className={`p-1.5 rounded-xl transition-colors ${
                    isAtMaxMonth
                      ? 'text-[#71717A]/30 dark:text-[#A1A1AA]/25 cursor-not-allowed pointer-events-none'
                      : 'hover:bg-black/5 dark:hover:bg-white/5 text-[#71717A] dark:text-[#A1A1AA] cursor-pointer'
                  }`}
                  aria-label="next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </SpringPress>
              </div>
            </div>

            {/* Days of week header */}
            <div className="grid grid-cols-7 gap-1 text-center py-2 text-xs font-medium text-[#71717A] dark:text-[#A1A1AA] lowercase">
              <span>mon</span>
              <span>tue</span>
              <span>wed</span>
              <span>thu</span>
              <span>fri</span>
              <span>sat</span>
              <span>sun</span>
            </div>

            {/* Calendar Cells with directional month slide */}
            <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${currentYear}-${currentMonth}`}
              initial={{ opacity: 0, x: monthDirection * 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: monthDirection * -14 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-7 gap-1 sm:gap-1.5 pt-1"
            >
              {calendarCells.map((dateStr, idx) => {
                if (!dateStr) {
                  return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
                }

                const dayNum = parseInt(dateStr.split('-')[2], 10);
                const isSelected = dateStr === selectedDate;
                const dayOrderInfo = getDayOrderForDate(dateStr);
                
                // Check if any event falls on this date
                const hasEvents = allEvents.filter(e => {
                  if (e.date === dateStr) return true;
                  if (e.endDate && dateStr >= e.date && dateStr <= e.endDate) return true;
                  return false;
                });

                const hasExam = hasEvents.some(e => e.category === 'exam');
                const hasHolidayEvent = hasEvents.some(e => e.category === 'holiday');
                const hasCultural = hasEvents.some(e => e.category === 'cultural');
                const hasMilestone = hasEvents.some(e => e.category === 'milestone');

                const cellSurfaceClass = isSelected
                  ? 'calendar-day-selected bg-black text-white dark:bg-white dark:text-black shadow-md font-bold border border-transparent'
                  : hasExam
                  ? 'calendar-cell-exam border'
                  : hasHolidayEvent
                  ? 'calendar-cell-holiday border'
                  : hasCultural
                  ? 'calendar-cell-cultural border'
                  : hasMilestone
                  ? 'calendar-cell-milestone border'
                  : !dayOrderInfo.isWorkingDay
                  ? 'calendar-cell-off border'
                  : 'calendar-cell-work bg-black/[0.02] dark:bg-white/[0.02] hover:bg-black/5 dark:hover:bg-white/5 border border-black/[0.04] dark:border-white/[0.04]';

                const offLabelClass = isSelected
                  ? 'text-white/70 dark:text-black/70'
                  : hasHolidayEvent
                  ? 'text-rose-600/80 dark:text-rose-400/85 font-medium'
                  : hasMilestone
                  ? 'text-indigo-600/80 dark:text-indigo-300/85 font-medium'
                  : hasExam
                  ? 'text-amber-600/85 dark:text-amber-400/90 font-medium'
                  : 'text-[#71717A]/70 dark:text-[#A1A1AA]/60';

                return (
                  <motion.button
                    key={dateStr}
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    onClick={() => setSelectedDate(dateStr)}
                    className={`calendar-day-cell h-14 sm:h-16 p-1 sm:p-1.5 rounded-2xl flex flex-col justify-between items-center transition-all cursor-pointer ${cellSurfaceClass}`}
                  >
                    <span className="text-xs tabular-nums leading-none">
                      {dayNum}
                    </span>

                    <div className="flex flex-col items-center space-y-0.5">
                      {dayOrderInfo.isWorkingDay && dayOrderInfo.dayOrder > 0 ? (
                        <span className={`calendar-do-chip text-[9px] px-1 rounded ${
                          isSelected 
                            ? 'bg-white/20 dark:bg-black/20 text-white dark:text-black font-semibold' 
                            : hasMilestone
                            ? 'text-indigo-600/90 dark:text-indigo-300/90 font-medium'
                            : 'text-[#71717A] dark:text-[#A1A1AA]'
                        }`}>
                          do {dayOrderInfo.dayOrder}
                        </span>
                      ) : (
                        <span className={`text-[9px] ${offLabelClass}`}>off</span>
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
            </AnimatePresence>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-4 mt-4 border-t border-black/[0.06] dark:border-white/[0.06] text-xs text-[#71717A] dark:text-[#A1A1AA]">
            <motion.span whileHover={{ scale: 1.05 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }} className="flex items-center space-x-1.5 cursor-default">
              <span className="w-3.5 h-3.5 rounded-[5px] calendar-swatch calendar-cell-exam" />
              <span>examinations</span>
            </motion.span>
            <motion.span whileHover={{ scale: 1.05 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }} className="flex items-center space-x-1.5 cursor-default">
              <span className="w-3.5 h-3.5 rounded-[5px] calendar-swatch calendar-cell-holiday" />
              <span>holidays</span>
            </motion.span>
            <motion.span whileHover={{ scale: 1.05 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }} className="flex items-center space-x-1.5 cursor-default">
              <span className="w-3.5 h-3.5 rounded-[5px] calendar-swatch calendar-cell-milestone" />
              <span>milestones</span>
            </motion.span>
            <motion.span whileHover={{ scale: 1.05 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }} className="flex items-center space-x-1.5 cursor-default">
              <span className="w-3.5 h-3.5 rounded-[5px] calendar-swatch calendar-cell-cultural" />
              <span>fests</span>
            </motion.span>
            <motion.span whileHover={{ scale: 1.05 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }} className="flex items-center space-x-1.5 cursor-default">
              <span className="w-3.5 h-3.5 rounded-[5px] calendar-swatch calendar-cell-off" />
              <span>weekend / off</span>
            </motion.span>
          </div>
        </InteractiveBentoCard>

        {/* 2. Selected Date Detail (col-span-12 lg:col-span-5) */}
        <InteractiveBentoCard className="col-span-12 lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selectedDate}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.06]">
              <span className="text-xs font-semibold text-[#71717A] dark:text-[#A1A1AA] lowercase">
                selected date overview
              </span>
              <span className="text-xs font-bold text-[#111111] dark:text-[#FAFAFA]">
                {selectedDate}
              </span>
            </div>

            {/* Day Order / Holiday Status Banner */}
            <motion.div
              whileHover={{ scale: 1.01 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="my-4 p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06]"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                    {selectedDayInfo.isWorkingDay ? `cycle day order ${selectedDayInfo.dayOrder}` : 'holiday / non-instructional'}
                  </div>
                  <div className="text-xs text-[#71717A] dark:text-[#A1A1AA] mt-0.5 lowercase">
                    {selectedDayInfo.holidayName || 'regular academic cycle'}
                  </div>
                </div>

                <span className={`text-[11px] font-medium lowercase ${
                  selectedDayInfo.isWorkingDay 
                    ? 'text-emerald-500 dark:text-emerald-400' 
                    : 'text-rose-500 dark:text-rose-400'
                }`}>
                  {selectedDayInfo.isWorkingDay ? 'classes scheduled' : 'recess'}
                </span>
              </div>
            </motion.div>

            {/* Events on this date */}
            {selectedEvents.length > 0 && (
              <div className="space-y-2 mb-4">
                <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                  scheduled milestones on this date
                </span>
                {selectedEvents.map(e => (
                  <motion.div
                    key={e.id}
                    whileHover={{ scale: 1.01 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    className="p-3 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.04]"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">{e.title}</span>
                      <span className={`text-[11px] font-medium lowercase ${getCategoryBadge(e.category)}`}>
                        {e.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] mt-1 lowercase">
                      {e.description}
                    </p>
                  </motion.div>
                ))}
              </div>
            )}

            {/* Classes scheduled on this day */}
            <div>
              <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] lowercase mb-2 block">
                timetable lectures ({selectedClasses.length})
              </span>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {selectedClasses.length === 0 ? (
                  <div className="py-4 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
                    no classes scheduled
                  </div>
                ) : (
                  selectedClasses.map((s, idx) => (
                    <motion.div
                      key={idx}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                      className="p-2.5 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold truncate lowercase text-[#111111] dark:text-[#FAFAFA]">
                          {formatCourseTitle(s.courseTitle)}
                        </div>
                        <div className="text-[10px] text-[#71717A] dark:text-[#A1A1AA]">
                          {s.courseCode} • {s.timeRange}
                        </div>
                      </div>
                      <span className="text-[11px] text-[#71717A] dark:text-[#A1A1AA] shrink-0">
                        {s.room}
                      </span>
                    </motion.div>
                  ))
                )}
              </div>
            </div>
          </motion.div>
          </AnimatePresence>
        </InteractiveBentoCard>

        {/* 3. Upcoming Semester Milestones & Examinations (col-span-12) */}
        <InteractiveBentoCard className="col-span-12 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06] gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold lowercase text-[#111111] dark:text-[#FAFAFA]">
                {showUpcomingOnly ? 'upcoming semester milestones' : 'semester milestones & deadlines'} ({filteredEvents.length})
              </h2>
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-0.5">
                {showUpcomingOnly
                  ? 'chronological roadmap of upcoming internal tests, university examinations and vacations'
                  : 'chronological roadmap of internal tests, university examinations and university vacations'}
              </p>
            </div>

            <div className="flex items-center space-x-1.5 self-start sm:self-center">
              <SpringPress
                onClick={() => setShowUpcomingOnly(true)}
                className={`px-2.5 py-1 rounded-xl text-xs lowercase transition-colors cursor-pointer ${
                  showUpcomingOnly
                    ? 'bg-black/10 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA] font-bold'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <span>upcoming only</span>
              </SpringPress>
              <SpringPress
                onClick={() => setShowUpcomingOnly(false)}
                className={`px-2.5 py-1 rounded-xl text-xs lowercase transition-colors cursor-pointer ${
                  !showUpcomingOnly
                    ? 'bg-black/10 dark:bg-white/10 text-[#111111] dark:text-[#FAFAFA] font-bold'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <span>all semester</span>
              </SpringPress>
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
              no upcoming milestones or deadlines scheduled for this category.
            </div>
          ) : (
            <StaggerContainer className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
              {filteredEvents.map(e => (
                <StaggerItem key={e.id}>
                  <InteractiveBentoCard
                    onClick={() => handleSelectEventDate(e.date)}
                    className="p-4 flex flex-col justify-between space-y-3 cursor-pointer h-full hover:border-black/20 dark:hover:border-white/20 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className={`text-[11px] font-medium lowercase ${getCategoryBadge(e.category)}`}>
                          {e.category}
                        </span>
                        <span className="text-xs font-bold text-[#111111] dark:text-[#FAFAFA]">
                          {e.date}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold lowercase text-[#111111] dark:text-[#FAFAFA] mt-2">
                        {e.title}
                      </h3>
                      <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase mt-1 leading-relaxed">
                        {e.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-black/[0.04] dark:border-white/[0.04] flex items-center justify-between text-[11px]">
                      <span className="text-[#71717A] dark:text-[#A1A1AA] lowercase">
                        {e.isWorkingDay ? (e.dayOrder ? `day order ${e.dayOrder}` : 'instructional') : 'non-working'}
                      </span>
                      <span className="text-indigo-400 lowercase">select date →</span>
                    </div>
                  </InteractiveBentoCard>
                </StaggerItem>
              ))}
            </StaggerContainer>
          )}
        </InteractiveBentoCard>

      </div>
    </div>
  );
};
