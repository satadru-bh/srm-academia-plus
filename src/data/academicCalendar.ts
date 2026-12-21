import { ExamTimetableItem } from '../api/types';
import { OFFICIAL_EXAM_TIMETABLE } from './examTimetable';
import { formatExamHall, loadActiveStudentStoredExams, normalizeExamDate } from '../utils/examSchedule';

export interface AcademicEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  dayOrder?: number;
  category: 'exam' | 'holiday' | 'milestone' | 'cultural' | 'academic';
  description: string;
  isWorkingDay: boolean;
}

export const EVEN_2026_27_PLANNER_META = {
  semester: '2026-27 EVEN',
  title: 'Academic Planner 2026 - 27 EVEN, College of Engineering and Technology',
  sourcePage: 'Academic_Planner_2026_27_EVEN',
  fetchedAt: '2026-12-21',
  enrolmentDate: '2027-01-06',
  commencementDate: '2027-01-07',
  lastWorkingDay: '2027-05-05',
  nextOddEnrolmentDate: '2027-07-19',
  totalWorkingDays: 77,
} as const;

/**
 * Exact Day Order lookup scraped from SRM Academia Academic_Planner_2026_27_EVEN
 * (Jan 7, 2027 – May 5, 2027; 77 working days; DO 1:16, DO 2:16, DO 3:15, DO 4:15, DO 5:15).
 */
export const EVEN_2026_27_DAY_ORDERS: Record<string, number> = {
  // 2027-01
  '2027-01-07': 1, '2027-01-08': 2, '2027-01-11': 3, '2027-01-12': 4, '2027-01-13': 5,
  '2027-01-14': 1, '2027-01-18': 2, '2027-01-19': 3, '2027-01-20': 4, '2027-01-21': 5,
  '2027-01-25': 1, '2027-01-27': 2, '2027-01-28': 3, '2027-01-29': 4,
  // 2027-02
  '2027-02-01': 5, '2027-02-02': 1, '2027-02-03': 2, '2027-02-04': 3, '2027-02-05': 4,
  '2027-02-08': 5, '2027-02-09': 1, '2027-02-10': 2, '2027-02-11': 3, '2027-02-12': 4,
  '2027-02-15': 5, '2027-02-16': 1, '2027-02-17': 2, '2027-02-18': 3, '2027-02-19': 4,
  '2027-02-22': 5, '2027-02-23': 1, '2027-02-24': 2, '2027-02-25': 3, '2027-02-26': 4,
  // 2027-03
  '2027-03-01': 5, '2027-03-02': 1, '2027-03-03': 2, '2027-03-04': 3, '2027-03-05': 4,
  '2027-03-08': 5, '2027-03-09': 1, '2027-03-11': 2, '2027-03-12': 3, '2027-03-15': 4,
  '2027-03-16': 5, '2027-03-17': 1, '2027-03-18': 2, '2027-03-19': 3, '2027-03-22': 4,
  '2027-03-23': 5, '2027-03-24': 1, '2027-03-25': 2, '2027-03-29': 3, '2027-03-30': 4,
  '2027-03-31': 5,
  // 2027-04
  '2027-04-01': 1, '2027-04-02': 2, '2027-04-05': 3, '2027-04-06': 4, '2027-04-08': 5,
  '2027-04-09': 1, '2027-04-12': 2, '2027-04-13': 3, '2027-04-15': 4, '2027-04-16': 5,
  '2027-04-20': 1, '2027-04-21': 2, '2027-04-22': 3, '2027-04-23': 4, '2027-04-26': 5,
  '2027-04-27': 1, '2027-04-28': 2, '2027-04-29': 3, '2027-04-30': 4,
  // 2027-05
  '2027-05-03': 5, '2027-05-04': 1, '2027-05-05': 2,
};

export const BASE_ACADEMIC_CALENDAR_EVENTS: AcademicEvent[] = [
  // January 2027
  {
    id: 'ev-2027-jan-01',
    title: 'new year’s day - holiday',
    date: '2027-01-01',
    category: 'holiday',
    description: 'public holiday (even semester 2026-27 planner)',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-jan-06',
    title: 'enrolment day',
    date: '2027-01-06',
    category: 'milestone',
    description: 'enrolment for b.tech i–iv, m.tech (int) i–v, b.arch i–v, b.des i–iv, m.tech/m.arch/m.des i–ii & minor degree',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-jan-07',
    title: 'commencement of classes (day order 1)',
    date: '2027-01-07',
    category: 'milestone',
    description: 'inaugural lecture schedule for even semester 2026-27 (b.tech, m.tech int, b.arch, b.des, pg & minor degree)',
    isWorkingDay: true,
    dayOrder: 1
  },
  {
    id: 'ev-2027-jan-15',
    title: 'pongal - holiday',
    date: '2027-01-15',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-jan-16',
    title: 'thiruvalluvar day - holiday',
    date: '2027-01-16',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-jan-17',
    title: 'uzhavar thirunal - holiday',
    date: '2027-01-17',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-jan-22',
    title: 'thaipoosam - holiday',
    date: '2027-01-22',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-jan-26',
    title: 'republic day - holiday',
    date: '2027-01-26',
    category: 'holiday',
    description: 'national holiday',
    isWorkingDay: false
  },

  // March 2027
  {
    id: 'ev-2027-mar-10',
    title: 'ramzan - holiday',
    date: '2027-03-10',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-mar-26',
    title: 'good friday - holiday',
    date: '2027-03-26',
    category: 'holiday',
    description: 'public holiday',
    isWorkingDay: false
  },

  // April 2027
  {
    id: 'ev-2027-apr-07',
    title: 'telugu new year’s day - holiday',
    date: '2027-04-07',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-apr-14',
    title: "tamil new year’s day / dr. b.r. ambedkar's birthday - holiday",
    date: '2027-04-14',
    category: 'holiday',
    description: 'festival and national observance holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-apr-19',
    title: 'mahaveer jayanthi - holiday',
    date: '2027-04-19',
    category: 'holiday',
    description: 'public holiday',
    isWorkingDay: false
  },

  // May 2027
  {
    id: 'ev-2027-may-01',
    title: 'may day - holiday',
    date: '2027-05-01',
    category: 'holiday',
    description: 'international workers’ day holiday',
    isWorkingDay: false
  },
  {
    id: 'ev-2027-may-05',
    title: 'last working day (day order 2)',
    date: '2027-05-05',
    category: 'milestone',
    description: 'last instructional day for even semester 2026-27 (b.tech, m.tech int, b.arch, b.des, pg & minor degree)',
    isWorkingDay: true,
    dayOrder: 2
  },
  {
    id: 'ev-2027-may-17',
    title: 'bakrid - holiday',
    date: '2027-05-17',
    category: 'holiday',
    description: 'festival holiday',
    isWorkingDay: false
  },

  // June 2027
  {
    id: 'ev-2027-jun-15',
    title: 'muharram - holiday',
    date: '2027-06-15',
    category: 'holiday',
    description: 'public holiday',
    isWorkingDay: false
  },

  // July 2027 (next academic year note from official planner footer)
  {
    id: 'ev-2027-jul-19',
    title: 'enrolment day - odd semester 2027-28',
    date: '2027-07-19',
    category: 'milestone',
    description: 'tentative enrolment date for academic year 2027-28 odd semester',
    isWorkingDay: false
  }
];

export const ACADEMIC_CALENDAR_EVENTS = BASE_ACADEMIC_CALENDAR_EVENTS;

/**
 * Returns academic calendar events dynamically synchronized with the user's exam timetable.
 * Checks localStorage for customized/live exam entries, falling back to official COE timetable.
 */
export function getSyncedAcademicEvents(customExams?: ExamTimetableItem[]): AcademicEvent[] {
  let activeExams: ExamTimetableItem[] = customExams || [];

  if (activeExams.length === 0 && typeof window !== 'undefined') {
    const stored = loadActiveStudentStoredExams();
    if (stored.length > 0) {
      activeExams = stored;
    }
  }

  if (activeExams.length === 0) {
    activeExams = OFFICIAL_EXAM_TIMETABLE.exams;
  }

  // Filter to valid exams that have a confirmed exam date (skip TBA/unscheduled rows)
  const validScheduledExams = activeExams.filter((ex) => {
    if (ex.scheduled === false) return false;
    const normalized = normalizeExamDate(ex.examDate);
    return Boolean(normalized && /^\d{4}-\d{2}-\d{2}$/.test(normalized));
  });

  // Exclude default base exams so dynamic exams take precedence
  const nonExamEvents = BASE_ACADEMIC_CALENDAR_EVENTS.filter(
    (e) => !e.id.includes('-exam')
  );

  const examEvents: AcademicEvent[] = validScheduledExams.map((ex) => {
    const normalizedDate = normalizeExamDate(ex.examDate);
    const sessionLabel = ex.session === 'FN' ? 'forenoon session' : ex.session === 'AN' ? 'afternoon session' : 'exam session';
    const hallInfo = formatExamHall(ex.venue);
    const seatInfo = ex.seat ? `seat ${ex.seat}` : '';
    const descParts = [
      `${sessionLabel} (${ex.timeRange})`,
      ex.semester ? `sem ${String(ex.semester).toLowerCase()}` : '',
      ex.slot && ex.slot !== '-' ? `slot ${ex.slot.toLowerCase()}` : '',
      ex.isBacklog ? 'backlog / arrear' : '',
      hallInfo ? hallInfo.toLowerCase() : '',
      seatInfo.toLowerCase(),
    ].filter(Boolean);
    return {
      id: `ev-exam-${ex.courseCode.toLowerCase()}-${normalizedDate}-${(ex.session || 'x').toLowerCase()}`,
      title: `end sem exam: ${ex.courseTitle.toLowerCase()} (${ex.courseCode.toLowerCase()})${ex.isBacklog ? ' [backlog]' : ''}`,
      date: normalizedDate,
      category: 'exam',
      description: descParts.join(' • '),
      isWorkingDay: true
    };
  });

  const allEvents = [...nonExamEvents, ...examEvents]
    .filter((e) => {
      // Calendar only allows end-semester exams (all internal/unit exams excluded)
      if (e.category === 'exam') {
        return e.title.toLowerCase().includes('end sem');
      }
      return true;
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return allEvents;
}

/**
 * Returns upcoming academic events strictly from today (or reference date) onwards.
 * Strictly ensures no displayed event date is in the past.
 */
export function getUpcomingEvents(limit = 5, referenceDateStr?: string, customExams?: ExamTimetableItem[]): AcademicEvent[] {
  const todayStr = referenceDateStr || (() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  })();

  const allEvents = getSyncedAcademicEvents(customExams);

  return allEvents
    .filter(ev => {
      // Must not be in the past: ev.date must be >= todayStr
      return ev.date >= todayStr;
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, limit);
}

/**
 * Get Day Order for a date using the exact scraped Even 2026-27 Academic Planner.
 * Accurately reflects official working days, holidays, weekends, and pre/post-semester breaks.
 */
function getIsoDayOfWeek(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (match) {
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay();
  }
  return new Date(dateStr).getUTCDay();
}

export function getDayOrderForDate(dateStr: string): { dayOrder: number; isWorkingDay: boolean; holidayName?: string } {
  // Check exact date or date within event range in synced events
  const events = getSyncedAcademicEvents();
  const matchingEvent = events.find(e => {
    if (e.date === dateStr) return true;
    if (e.endDate && dateStr >= e.date && dateStr <= e.endDate) return true;
    return false;
  });

  if (matchingEvent) {
    if (!matchingEvent.isWorkingDay || matchingEvent.category === 'holiday') {
      return { dayOrder: 0, isWorkingDay: false, holidayName: matchingEvent.title.toLowerCase() };
    }
    // Exam days have examinations scheduled, but are not normal timetable instructional day orders
    if (matchingEvent.category === 'exam') {
      return { dayOrder: 0, isWorkingDay: false, holidayName: 'end-sem exam' };
    }
    if (matchingEvent.dayOrder) {
      return { dayOrder: matchingEvent.dayOrder, isWorkingDay: true };
    }
  }

  // Exact official Day Order lookup from Academic_Planner_2026_27_EVEN
  const officialDayOrder = EVEN_2026_27_DAY_ORDERS[dateStr];
  if (officialDayOrder) {
    return { dayOrder: officialDayOrder, isWorkingDay: true };
  }

  const dayOfWeek = getIsoDayOfWeek(dateStr); // 0 = Sun, 6 = Sat
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return { dayOrder: 0, isWorkingDay: false, holidayName: dayOfWeek === 0 ? 'sunday' : 'saturday' };
  }

  // Before commencement of Even 2026-27 classes (2027-01-07)
  if (dateStr < EVEN_2026_27_PLANNER_META.commencementDate) {
    return { dayOrder: 0, isWorkingDay: false, holidayName: 'pre-semester break' };
  }

  // After the last working day (2027-05-05), regular semester lectures have concluded
  if (dateStr > EVEN_2026_27_PLANNER_META.lastWorkingDay) {
    return { dayOrder: 0, isWorkingDay: false, holidayName: 'post-semester break' };
  }

  return { dayOrder: 0, isWorkingDay: false, holidayName: 'holiday' };
}
