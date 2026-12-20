import { describe, it, expect } from 'vitest';
import { diffStudentSnapshots, formatRelativeTime } from '../notificationDiff';
import { StudentUserResponse } from '../../api/types';

const makeSnapshot = (overrides?: Partial<StudentUserResponse>): StudentUserResponse => ({
  profile: {
    name: 'Test Student',
    regNo: 'RA0000000000001',
    department: 'CSE',
    program: 'B.Tech',
    semester: '3',
    comboBatch: '2/2',
    batch: 2,
    mobile: '',
    email: 'ts0001@srmist.edu.in',
  },
  attendance: [
    {
      courseCode: 'CS101',
      courseTitle: 'Algorithms',
      credit: 4,
      courseCategory: 'Core',
      facultyName: 'Prof A',
      slot: 'A',
      roomNo: '101',
      hoursConducted: 10,
      hoursPresent: 8,
      hoursAbsent: 2,
      attendancePercent: 80.0,
    },
  ],
  marks: [
    {
      courseCode: 'CS101',
      courseTitle: 'Algorithms',
      credit: 4,
      marks: [
        { testName: 'FT-I', score: 12, maxScore: 15, weightage: 80 },
      ],
      totalScore: 12,
      maxTotalScore: 15,
    },
  ],
  ...overrides,
});

describe('notificationDiff', () => {
  it('returns empty array when snapshots are identical or baseline is missing', () => {
    const snap = makeSnapshot();
    expect(diffStudentSnapshots(null, snap)).toEqual([]);
    expect(diffStudentSnapshots(snap, null)).toEqual([]);
    expect(diffStudentSnapshots(snap, makeSnapshot())).toEqual([]);
  });

  it('detects newly published marks component', () => {
    const prev = makeSnapshot();
    const next = makeSnapshot({
      marks: [
        {
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          credit: 4,
          marks: [
            { testName: 'FT-I', score: 12, maxScore: 15, weightage: 80 },
            { testName: 'FT-II', score: 14, maxScore: 15, weightage: 93.3 },
          ],
          totalScore: 26,
          maxTotalScore: 30,
        },
      ],
    });

    const diffs = diffStudentSnapshots(prev, next);
    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('marks');
    expect(diffs[0].courseCode).toBe('CS101');
    expect(diffs[0].componentName).toBe('ft-ii');
    expect(diffs[0].message).toContain('14/15');
    expect(diffs[0].dedupeKey).toContain('marks:new:cs101:ft-ii');
  });

  it('detects updated marks score', () => {
    const prev = makeSnapshot();
    const next = makeSnapshot({
      marks: [
        {
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          credit: 4,
          marks: [{ testName: 'FT-I', score: 13.5, maxScore: 15, weightage: 90 }],
          totalScore: 13.5,
          maxTotalScore: 15,
        },
      ],
    });

    const diffs = diffStudentSnapshots(prev, next);
    expect(diffs).toHaveLength(1);
    expect(diffs[0].type).toBe('marks');
    expect(diffs[0].previousScore).toBe(12);
    expect(diffs[0].score).toBe(13.5);
    expect(diffs[0].message).toContain('12 to 13.5/15');
  });

  it('detects attendance present update and critical warning below target', () => {
    const prev = makeSnapshot();
    const nextPresent = makeSnapshot({
      attendance: [
        {
          ...prev.attendance[0],
          hoursConducted: 11,
          hoursPresent: 9,
          hoursAbsent: 2,
          attendancePercent: 81.8,
        },
      ],
    });

    const presentDiffs = diffStudentSnapshots(prev, nextPresent, 75);
    expect(presentDiffs).toHaveLength(1);
    expect(presentDiffs[0].type).toBe('attendance');
    expect(presentDiffs[0].changeType).toBe('increase');
    expect(presentDiffs[0].message).toContain('present recorded');
    expect(presentDiffs[0].message).toContain('9/11 hrs');

    const nextWarning = makeSnapshot({
      attendance: [
        {
          ...prev.attendance[0],
          hoursConducted: 12,
          hoursPresent: 8,
          hoursAbsent: 4,
          attendancePercent: 66.7,
        },
      ],
    });

    const warnDiffs = diffStudentSnapshots(prev, nextWarning, 75);
    expect(warnDiffs).toHaveLength(1);
    expect(warnDiffs[0].changeType).toBe('warning');
    expect(warnDiffs[0].message).toContain('below 75% target');
  });

  it('formats relative timestamps dynamically', () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeTime(now - 20_000, undefined, now)).toBe('just now');
    expect(formatRelativeTime(now - 5 * 60_000, undefined, now)).toBe('5m ago');
    expect(formatRelativeTime(now - 3 * 3600_000, undefined, now)).toBe('3h ago');
    expect(formatRelativeTime(now - 2 * 86400_000, undefined, now)).toBe('2d ago');
    expect(formatRelativeTime(undefined, 'legacy', now)).toBe('legacy');
  });
});
