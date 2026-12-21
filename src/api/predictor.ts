import { AttendanceItem, TimetableResponse, TimetableSlot, hasAssignedVenue } from './types';
import { calculateAttendanceMargin } from './margin';
import { getDayOrderForDate } from '../data/academicCalendar';

export interface ClassPredictionItem {
  courseCode: string;
  courseTitle: string;
  action: 'attend' | 'miss';
  date?: string;
  slot?: string;
  timeRange?: string;
}

export interface CoursePredictionResult {
  courseCode: string;
  courseTitle: string;
  currentConducted: number;
  currentPresent: number;
  currentPercent: number;
  predictedConducted: number;
  predictedPresent: number;
  predictedPercent: number;
  deltaPercent: number;
  marginLabel: string;
  status: 'safe' | 'borderline' | 'danger';
}

export interface OverallPredictionResult {
  currentOverallPercent: number;
  predictedOverallPercent: number;
  deltaPercent: number;
  totalConductedDelta: number;
  totalPresentDelta: number;
  status: 'safe' | 'borderline' | 'danger';
  marginLabel: string;
  courseBreakdown: CoursePredictionResult[];
}

export function calculatePrediction(
  courses: AttendanceItem[],
  predictions: ClassPredictionItem[],
  targetPercent: number = 75
): OverallPredictionResult {
  let initialTotalConducted = 0;
  let initialTotalPresent = 0;
  let finalTotalConducted = 0;
  let finalTotalPresent = 0;

  // Group prediction items by course code
  const predictionMap: Record<string, { attend: number; miss: number }> = {};
  for (const item of predictions) {
    if (!predictionMap[item.courseCode]) {
      predictionMap[item.courseCode] = { attend: 0, miss: 0 };
    }
    if (item.action === 'attend') {
      predictionMap[item.courseCode].attend += 1;
    } else {
      predictionMap[item.courseCode].miss += 1;
    }
  }

  const courseBreakdown: CoursePredictionResult[] = courses.map((course) => {
    const curConducted = course.hoursConducted;
    const curPresent = course.hoursPresent;
    const curPercent = curConducted > 0 
      ? Math.round((curPresent / curConducted) * 1000) / 10 
      : 100;

    const deltas = predictionMap[course.courseCode] || { attend: 0, miss: 0 };
    const addedConducted = deltas.attend + deltas.miss;
    const addedPresent = deltas.attend;

    const newConducted = curConducted + addedConducted;
    const newPresent = curPresent + addedPresent;
    const newPercent = newConducted > 0 
      ? Math.round((newPresent / newConducted) * 1000) / 10 
      : 100;

    const margin = calculateAttendanceMargin(newConducted, newPresent, targetPercent);
    const delta = Math.round((newPercent - curPercent) * 10) / 10;

    initialTotalConducted += curConducted;
    initialTotalPresent += curPresent;
    finalTotalConducted += newConducted;
    finalTotalPresent += newPresent;

    return {
      courseCode: course.courseCode,
      courseTitle: course.courseTitle,
      currentConducted: curConducted,
      currentPresent: curPresent,
      currentPercent: curPercent,
      predictedConducted: newConducted,
      predictedPresent: newPresent,
      predictedPercent: newPercent,
      deltaPercent: delta,
      marginLabel: margin.label,
      status: margin.status
    };
  });

  const curOverall = initialTotalConducted > 0 
    ? Math.round((initialTotalPresent / initialTotalConducted) * 1000) / 10 
    : 100;
  const predOverall = finalTotalConducted > 0 
    ? Math.round((finalTotalPresent / finalTotalConducted) * 1000) / 10 
    : 100;
  const overallMargin = calculateAttendanceMargin(finalTotalConducted, finalTotalPresent, targetPercent);

  return {
    currentOverallPercent: curOverall,
    predictedOverallPercent: predOverall,
    deltaPercent: Math.round((predOverall - curOverall) * 10) / 10,
    totalConductedDelta: finalTotalConducted - initialTotalConducted,
    totalPresentDelta: finalTotalPresent - initialTotalPresent,
    status: overallMargin.status,
    marginLabel: overallMargin.label,
    courseBreakdown
  };
}

export interface DayRangeSchedule {
  date: string;
  dayOrder: number;
  isWorkingDay: boolean;
  holidayName?: string;
  slots: TimetableSlot[];
}

export function getLocalTodayDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

/**
 * Computes a dynamic predictor default range starting at baseDateStr and spanning
 * the next `workingDays` instructional days (capped at 14 calendar days).
 */
export function getDefaultPredictorDateRange(
  baseDateStr: string = getLocalTodayDateStr(),
  workingDays: number = 5
): { startDate: string; endDate: string } {
  const start = parseLocalDate(baseDateStr);
  const startDate = getLocalTodayDateStr(start);
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());

  let foundWorkingDays = 0;
  let endDate = startDate;

  for (let i = 0; i < 14; i++) {
    const candidateStr = getLocalTodayDateStr(cursor);
    const info = getDayOrderForDate(candidateStr);
    if (info.isWorkingDay && info.dayOrder > 0) {
      foundWorkingDays += 1;
      endDate = candidateStr;
      if (foundWorkingDays >= workingDays) {
        break;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  // Fallback to a 5-day calendar window if calendar has no working days ahead
  if (foundWorkingDays === 0) {
    const fallbackEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 4);
    endDate = getLocalTodayDateStr(fallbackEnd);
  }

  return { startDate, endDate };
}

export function getClassesForDateRange(
  startDateStr: string,
  endDateStr: string,
  timetable: TimetableResponse
): DayRangeSchedule[] {
  const result: DayRangeSchedule[] = [];
  const current = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);

  // Guard against runaway ranges (max 30 days)
  let count = 0;
  while (current <= end && count < 30) {
    count++;
    const dateStr = getLocalTodayDateStr(current);
    const { dayOrder, isWorkingDay, holidayName } = getDayOrderForDate(dateStr);

    let slots: TimetableSlot[] = [];
    if (isWorkingDay && dayOrder > 0) {
      slots = (timetable.days[dayOrder] || []).filter(
        (s) => s.courseTitle && s.courseTitle !== 'Free Period' && s.courseTitle !== 'No class' && hasAssignedVenue(s.room)
      );
    }

    result.push({
      date: dateStr,
      dayOrder,
      isWorkingDay,
      holidayName,
      slots
    });

    current.setDate(current.getDate() + 1);
  }

  return result;
}
