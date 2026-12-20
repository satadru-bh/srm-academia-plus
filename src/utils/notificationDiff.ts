import { StudentUserResponse } from '../api/types';
import { AppNotification } from '../types/notifications';

export type NotificationDraft = Omit<AppNotification, 'id' | 'timestamp' | 'read'>;

const EPSILON = 0.001;

const roundTo2 = (n: number): number => Math.round(n * 100) / 100;
const roundTo1 = (n: number): number => Math.round(n * 10) / 10;

const formatScore = (n: number): string => {
  const rounded = roundTo2(n);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
};

const normalizeKey = (s: string | undefined): string => (s || '').trim().toLowerCase();

/**
 * Diffs two real SRM Academia student snapshots and produces notifications for
 * newly published marks, changed mark scores, and updated attendance entries.
 * Never produces synthetic or placeholder events.
 */
export function diffStudentSnapshots(
  prev: StudentUserResponse | null,
  next: StudentUserResponse | null,
  targetPercent = 75
): NotificationDraft[] {
  if (!prev || !next) return [];

  const drafts: NotificationDraft[] = [];

  // 1. Marks diff (new evaluation components & score updates)
  const prevMarksByCourse = new Map(
    (prev.marks || []).map((course) => [normalizeKey(course.courseCode), course])
  );

  for (const nextCourse of next.marks || []) {
    const courseKey = normalizeKey(nextCourse.courseCode);
    const prevCourse = prevMarksByCourse.get(courseKey);
    const prevTests = new Map(
      (prevCourse?.marks || []).map((test) => [normalizeKey(test.testName), test])
    );

    for (const nextTest of nextCourse.marks || []) {
      const testKey = normalizeKey(nextTest.testName);
      if (!testKey || typeof nextTest.score !== 'number' || Number.isNaN(nextTest.score)) {
        continue;
      }

      const prevTest = prevTests.get(testKey);
      const maxScore = typeof nextTest.maxScore === 'number' ? nextTest.maxScore : 0;
      const componentName = nextTest.testName.trim().toLowerCase();

      if (!prevTest || typeof prevTest.score !== 'number' || Number.isNaN(prevTest.score)) {
        // Newly published test score
        drafts.push({
          type: 'marks',
          title: 'new evaluation marks published',
          courseCode: nextCourse.courseCode,
          courseTitle: nextCourse.courseTitle,
          componentName,
          score: nextTest.score,
          maxScore,
          message:
            maxScore > 0
              ? `scored ${formatScore(nextTest.score)}/${formatScore(maxScore)} in ${componentName}`
              : `scored ${formatScore(nextTest.score)} in ${componentName}`,
          dedupeKey: `marks:new:${courseKey}:${testKey}:${formatScore(nextTest.score)}:${formatScore(maxScore)}`,
        });
      } else if (Math.abs(nextTest.score - prevTest.score) > EPSILON) {
        // Existing test score updated
        drafts.push({
          type: 'marks',
          title: 'evaluation marks updated',
          courseCode: nextCourse.courseCode,
          courseTitle: nextCourse.courseTitle,
          componentName,
          score: nextTest.score,
          maxScore,
          previousScore: prevTest.score,
          message:
            maxScore > 0
              ? `updated from ${formatScore(prevTest.score)} to ${formatScore(nextTest.score)}/${formatScore(maxScore)} in ${componentName}`
              : `updated from ${formatScore(prevTest.score)} to ${formatScore(nextTest.score)} in ${componentName}`,
          dedupeKey: `marks:upd:${courseKey}:${testKey}:${formatScore(prevTest.score)}->${formatScore(nextTest.score)}`,
        });
      }
    }
  }

  // 2. Attendance diff (hours conducted / present / absent updates)
  const prevAttByCourse = new Map(
    (prev.attendance || []).map((item) => [normalizeKey(item.courseCode), item])
  );

  for (const nextItem of next.attendance || []) {
    const courseKey = normalizeKey(nextItem.courseCode);
    const prevItem = prevAttByCourse.get(courseKey);
    if (!prevItem) continue;

    const deltaConducted = roundTo2(nextItem.hoursConducted - prevItem.hoursConducted);
    const deltaPresent = roundTo2(nextItem.hoursPresent - prevItem.hoursPresent);
    const deltaAbsent = roundTo2(
      (nextItem.hoursAbsent ?? nextItem.hoursConducted - nextItem.hoursPresent) -
        (prevItem.hoursAbsent ?? prevItem.hoursConducted - prevItem.hoursPresent)
    );

    if (
      Math.abs(deltaConducted) <= EPSILON &&
      Math.abs(deltaPresent) <= EPSILON &&
      Math.abs(deltaAbsent) <= EPSILON
    ) {
      continue;
    }

    const prevPercent = roundTo1(prevItem.attendancePercent);
    const nextPercent = roundTo1(nextItem.attendancePercent);
    const isBelowTarget = nextPercent < targetPercent;

    let changeType: 'increase' | 'decrease' | 'warning';
    if (isBelowTarget && nextPercent <= prevPercent + EPSILON) {
      changeType = 'warning';
    } else if (nextPercent > prevPercent + EPSILON) {
      changeType = 'increase';
    } else if (nextPercent < prevPercent - EPSILON) {
      changeType = 'decrease';
    } else {
      changeType = deltaPresent > 0 && deltaAbsent <= 0 ? 'increase' : 'decrease';
    }

    let actionSummary = 'attendance updated';
    if (deltaConducted > 0 && deltaPresent > 0 && deltaAbsent <= 0) {
      actionSummary = `present recorded (+${formatScore(deltaPresent)} ${deltaPresent === 1 ? 'hr' : 'hrs'})`;
    } else if (deltaConducted > 0 && deltaAbsent > 0 && deltaPresent <= 0) {
      actionSummary = `absent recorded (+${formatScore(deltaAbsent)} ${deltaAbsent === 1 ? 'hr' : 'hrs'})`;
    } else if (deltaConducted > 0 && deltaPresent > 0 && deltaAbsent > 0) {
      actionSummary = `${formatScore(deltaPresent)} present, ${formatScore(deltaAbsent)} absent (+${formatScore(deltaConducted)} hrs)`;
    } else if (deltaConducted === 0 && deltaPresent > 0) {
      actionSummary = `marked present (+${formatScore(deltaPresent)} ${deltaPresent === 1 ? 'hr' : 'hrs'})`;
    } else if (deltaConducted === 0 && deltaPresent < 0) {
      actionSummary = `marked absent (${formatScore(deltaPresent)} ${Math.abs(deltaPresent) === 1 ? 'hr' : 'hrs'})`;
    }

    const targetSuffix = isBelowTarget ? ` • below ${targetPercent}% target` : '';
    const message = `${actionSummary} • ${formatScore(nextItem.hoursPresent)}/${formatScore(nextItem.hoursConducted)} hrs (${nextPercent.toFixed(1)}%${targetSuffix})`;

    drafts.push({
      type: 'attendance',
      title: isBelowTarget && changeType === 'warning' ? 'attendance warning' : 'attendance update recorded',
      courseCode: nextItem.courseCode,
      courseTitle: nextItem.courseTitle,
      hoursConducted: nextItem.hoursConducted,
      hoursPresent: nextItem.hoursPresent,
      attendancePercent: nextPercent,
      previousPercent: prevPercent,
      changeType,
      message,
      dedupeKey: `att:${courseKey}:${formatScore(prevItem.hoursPresent)}/${formatScore(prevItem.hoursConducted)}->${formatScore(nextItem.hoursPresent)}/${formatScore(nextItem.hoursConducted)}`,
    });
  }

  return drafts;
}

/**
 * Formats a unix millisecond timestamp as a concise human-readable relative label.
 * Falls back cleanly to a provided legacy string if no numeric timestamp exists.
 */
export function formatRelativeTime(createdAt?: number, fallback?: string, nowMs = Date.now()): string {
  if (typeof createdAt !== 'number' || Number.isNaN(createdAt)) {
    return fallback || 'just now';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - createdAt) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
}
