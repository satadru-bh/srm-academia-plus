import { describe, it, expect } from 'vitest';
import {
  EVEN_2026_27_DAY_ORDERS,
  getDayOrderForDate,
  getSyncedAcademicEvents,
  getUpcomingEvents,
} from '../academicCalendar';

describe('Even Semester 2026-27 Academic Planner', () => {
  it('contains exactly 77 official working days with balanced Day Orders (16/16/15/15/15)', () => {
    const entries = Object.entries(EVEN_2026_27_DAY_ORDERS);
    expect(entries).toHaveLength(77);

    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const sorted = entries.sort(([a], [b]) => a.localeCompare(b));
    let prevDO: number | null = null;

    for (const [, dayOrder] of sorted) {
      counts[dayOrder] = (counts[dayOrder] || 0) + 1;
      if (prevDO !== null) {
        expect(dayOrder).toBe((prevDO % 5) + 1);
      }
      prevDO = dayOrder;
    }

    expect(counts).toEqual({ 1: 16, 2: 16, 3: 15, 4: 15, 5: 15 });
  });

  it('correctly identifies enrolment, commencement (DO 1), March 31 (DO 5), and last working day (DO 2)', () => {
    const enrolment = getDayOrderForDate('2027-01-06');
    expect(enrolment.isWorkingDay).toBe(false);
    expect(enrolment.holidayName).toContain('enrolment');

    const start = getDayOrderForDate('2027-01-07');
    expect(start.isWorkingDay).toBe(true);
    expect(start.dayOrder).toBe(1);

    // Crucial: March 31 was missing a <tr> tag in SRM HTML; must be DO 5
    const mar31 = getDayOrderForDate('2027-03-31');
    expect(mar31.isWorkingDay).toBe(true);
    expect(mar31.dayOrder).toBe(5);

    const apr01 = getDayOrderForDate('2027-04-01');
    expect(apr01.isWorkingDay).toBe(true);
    expect(apr01.dayOrder).toBe(1);

    const lwd = getDayOrderForDate('2027-05-05');
    expect(lwd.isWorkingDay).toBe(true);
    expect(lwd.dayOrder).toBe(2);
  });

  it('advances Day Order across mid-week holidays without skipping a cycle number', () => {
    expect(getDayOrderForDate('2027-01-14')).toEqual({ dayOrder: 1, isWorkingDay: true });
    expect(getDayOrderForDate('2027-01-15').isWorkingDay).toBe(false);
    expect(getDayOrderForDate('2027-01-15').holidayName).toContain('pongal');
    expect(getDayOrderForDate('2027-01-18')).toEqual({ dayOrder: 2, isWorkingDay: true });

    expect(getDayOrderForDate('2027-03-09')).toEqual({ dayOrder: 1, isWorkingDay: true });
    expect(getDayOrderForDate('2027-03-10').holidayName).toContain('ramzan');
    expect(getDayOrderForDate('2027-03-11')).toEqual({ dayOrder: 2, isWorkingDay: true });

    expect(getDayOrderForDate('2027-04-13')).toEqual({ dayOrder: 3, isWorkingDay: true });
    expect(getDayOrderForDate('2027-04-14').holidayName).toContain('tamil new year');
    expect(getDayOrderForDate('2027-04-15')).toEqual({ dayOrder: 4, isWorkingDay: true });
  });

  it('marks official holidays, weekends, pre-semester, and post-semester dates as non-working', () => {
    expect(getDayOrderForDate('2027-01-01').holidayName).toContain('new year');
    expect(getDayOrderForDate('2027-01-22').holidayName).toContain('thaipoosam');
    expect(getDayOrderForDate('2027-01-26').holidayName).toContain('republic day');
    expect(getDayOrderForDate('2027-03-26').holidayName).toContain('good friday');
    expect(getDayOrderForDate('2027-04-07').holidayName).toContain('telugu new year');
    expect(getDayOrderForDate('2027-04-19').holidayName).toContain('mahaveer');
    expect(getDayOrderForDate('2027-05-01').holidayName).toContain('may day');
    expect(getDayOrderForDate('2027-05-17').holidayName).toContain('bakrid');
    expect(getDayOrderForDate('2027-06-15').holidayName).toContain('muharram');

    expect(getDayOrderForDate('2027-02-06')).toEqual({ dayOrder: 0, isWorkingDay: false, holidayName: 'saturday' });
    expect(getDayOrderForDate('2027-02-07')).toEqual({ dayOrder: 0, isWorkingDay: false, holidayName: 'sunday' });

    expect(getDayOrderForDate('2027-01-04')).toEqual({ dayOrder: 0, isWorkingDay: false, holidayName: 'pre-semester break' });
    expect(getDayOrderForDate('2027-05-06')).toEqual({ dayOrder: 0, isWorkingDay: false, holidayName: 'post-semester break' });
  });

  it('marks exam days as non-instructional when synced exams exist', () => {
    const customExams = [
      {
        courseCode: '21CSC204J',
        courseTitle: 'Design and Analysis of Algorithms',
        semester: 4,
        examDate: '2027-05-12',
        dayOfWeek: 'Wednesday',
        session: 'FN' as const,
        timeRange: '10:00 AM - 01:00 PM',
        slot: 'A',
        venue: 'TP 701',
        examType: 'Theory' as const,
        scheduled: true,
      },
    ];
    const events = getSyncedAcademicEvents(customExams);
    expect(events.some((e) => e.category === 'exam' && e.date === '2027-05-12')).toBe(true);
    expect(events.every((e) => e.category !== 'exam' || e.title.toLowerCase().includes('end sem'))).toBe(true);
  });

  it('returns strictly upcoming Even 2026-27 events from reference date onwards', () => {
    const upcoming = getUpcomingEvents(5, '2026-12-21');
    expect(upcoming).toHaveLength(5);
    expect(upcoming[0].date).toBe('2027-01-01');
    expect(upcoming[1].date).toBe('2027-01-06');
    expect(upcoming[2].date).toBe('2027-01-07');
    upcoming.forEach((e) => {
      expect(e.date >= '2026-12-21').toBe(true);
    });

    const later = getUpcomingEvents(5, '2027-05-05');
    expect(later.some((e) => e.date === '2027-05-05')).toBe(true);
    expect(later.some((e) => e.date === '2027-07-19')).toBe(true);
    later.forEach((e) => {
      expect(e.date >= '2027-05-05').toBe(true);
    });
  });

  it('calendar only contains end semester exams and excludes all unit/internal tests', () => {
    const events = getSyncedAcademicEvents();
    const examEvents = events.filter((e) => e.category === 'exam');
    expect(examEvents.length).toBeGreaterThan(0);
    examEvents.forEach((e) => {
      expect(e.title.toLowerCase()).toContain('end sem');
      expect(e.title.toLowerCase()).not.toContain('cla-1');
      expect(e.title.toLowerCase()).not.toContain('cla-2');
    });
  });
});
