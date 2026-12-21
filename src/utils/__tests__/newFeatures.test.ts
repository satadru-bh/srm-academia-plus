import { describe, it, expect } from 'vitest';
import { computeSquareCrop, estimateDataUrlBytes } from '../avatarCompression';
import { calculateCumulativeGpa, normalizeCreditValue, normalizeSgpaValue } from '../cgpa';
import {
  formatExamHall,
  getExamCountdown,
  getExamKey,
  getExamSeatStatus,
  getExamStorageKey,
  isBacklogExam,
  matchExamsToEnrolled,
  mergeExamSchedules,
  normalizeCampusWebExamItem,
  normalizeExamDate,
  normalizeSlotTokens,
  parseExamImportText,
  parseSemesterNumber,
} from '../examSchedule';
import { getResourceProgressId, toggleProgressItem } from '../notesProgress';
import { AttendanceItem, ExamTimetableItem, TimetableResponse } from '../../api/types';

describe('avatarCompression helpers', () => {
  it('computes centered square crop bounds for landscape and portrait photos', () => {
    expect(computeSquareCrop(1200, 800)).toEqual({ sx: 200, sy: 0, sSize: 800 });
    expect(computeSquareCrop(600, 1000)).toEqual({ sx: 0, sy: 200, sSize: 600 });
    expect(computeSquareCrop(512, 512)).toEqual({ sx: 0, sy: 0, sSize: 512 });
  });

  it('estimates decoded byte size from base64 data url', () => {
    expect(estimateDataUrlBytes('data:image/webp;base64,AAAA')).toBe(3);
    expect(estimateDataUrlBytes('data:image/webp;base64,AA==')).toBe(1);
  });
});

describe('cgpa helpers', () => {
  it('calculates cumulative GPA across past semesters and current prediction', () => {
    const result = calculateCumulativeGpa(
      [
        { id: 's1', semester: 'sem 1', credits: 20, sgpa: 8.5 },
        { id: 's2', semester: 'sem 2', credits: 22, sgpa: 9.0 },
      ],
      9.2,
      20
    );

    expect(result.hasPastSemesters).toBe(true);
    expect(result.pastCredits).toBe(42);
    expect(result.totalCredits).toBe(62);
    // (20*8.5 + 22*9.0 + 20*9.2) / 62 = (170 + 198 + 184) / 62 = 552 / 62 = 8.903 -> 8.9
    expect(result.cgpa).toBe(8.9);
  });

  it('clamps credit and sgpa inputs safely', () => {
    expect(normalizeCreditValue(-3)).toBe(0);
    expect(normalizeCreditValue(35)).toBe(20);
    expect(normalizeCreditValue(3.4)).toBe(3.5);
    expect(normalizeSgpaValue(12)).toBe(10);
    expect(normalizeSgpaValue(-1)).toBe(0);
  });

  it('handles empty past semesters cleanly', () => {
    const result = calculateCumulativeGpa([], 8.75, 21);
    expect(result.hasPastSemesters).toBe(false);
    expect(result.cgpa).toBe(8.75);
    expect(result.totalCredits).toBe(21);
  });
});

describe('examSchedule helpers', () => {
  it('normalizes composite slot tokens', () => {
    expect(normalizeSlotTokens('Slot A+A')).toEqual(['A']);
    expect(normalizeSlotTokens('b/c')).toEqual(['B', 'C']);
    expect(normalizeSlotTokens('TBD')).toEqual([]);
  });

  it('computes accurate exam countdowns', () => {
    expect(getExamCountdown('2026-12-21', '2026-12-21')).toEqual({
      label: 'today',
      daysRemaining: 0,
      isPast: false,
      isToday: true,
    });
    expect(getExamCountdown('2026-12-22', '2026-12-21').label).toBe('tomorrow');
    expect(getExamCountdown('2026-12-25', '2026-12-21').label).toBe('in 4d');
    expect(getExamCountdown('2026-12-19', '2026-12-21').isPast).toBe(true);
  });

  it('matches exams by courseCode and by slot', () => {
    const exams: ExamTimetableItem[] = [
      {
        courseCode: '21MAB201T',
        courseTitle: 'Maths',
        slot: 'A',
        semester: '3',
        examDate: '2026-12-28',
        dayOfWeek: 'Monday',
        session: 'AN',
        timeRange: '02:00 PM – 05:00 PM',
        examType: 'Theory',
      },
      {
        courseCode: '21XYZ999T',
        courseTitle: 'Elective by Slot',
        slot: 'C',
        semester: '5',
        examDate: '2026-12-29',
        dayOfWeek: 'Tuesday',
        session: 'FN',
        timeRange: '10:00 AM – 01:00 PM',
        examType: 'Theory',
      },
      {
        courseCode: '21OTH100T',
        courseTitle: 'Unrelated Course',
        slot: 'G',
        semester: '5',
        examDate: '2026-12-30',
        dayOfWeek: 'Wednesday',
        session: 'AN',
        timeRange: '02:00 PM – 05:00 PM',
        examType: 'Theory',
      },
    ];

    const attendance: AttendanceItem[] = [
      {
        courseCode: '21MAB201T',
        courseTitle: 'Maths',
        facultyName: 'Dr. A',
        slot: 'A',
        hoursConducted: 30,
        hoursPresent: 26,
        hoursAbsent: 4,
        attendancePercent: 86.7,
      },
      {
        courseCode: '21CSS201T',
        courseTitle: 'COA',
        facultyName: 'Dr. B',
        slot: 'C',
        hoursConducted: 20,
        hoursPresent: 18,
        hoursAbsent: 2,
        attendancePercent: 90,
      },
    ];

    const timetable: TimetableResponse = { batch: 2, days: {} };
    const matched = matchExamsToEnrolled(exams, attendance, timetable);

    expect(matched[0].isEnrolled).toBe(true);
    expect(matched[0].matchedBy).toBe('code');
    expect(matched[1].isEnrolled).toBe(true);
    expect(matched[1].matchedBy).toBe('slot');
    expect(matched[2].isEnrolled).toBe(false);
  });

  it('parses CSV exam imports with venue and seat notes', () => {
    const csv = [
      'courseCode,courseTitle,slot,examDate,session,venue,seat',
      '21CSC301T,Formal Language,A,2027-05-10,FN,TP-401,A-12',
      '21CSC302J,Computer Networks,B,12/05/2027,AN,"UB 712, Block B",B-04',
    ].join('\n');

    const res = parseExamImportText(csv);
    expect(res.warnings).toHaveLength(0);
    expect(res.exams).toHaveLength(2);
    expect(res.exams[0].session).toBe('FN');
    expect(res.exams[1].examDate).toBe('2027-05-12');
    expect(res.venueNotes['21CSC301T']).toEqual({ venue: 'TP-401', seat: 'A-12' });
    expect(res.venueNotes['21CSC302J']).toEqual({ venue: 'UB 712, Block B', seat: 'B-04' });
  });

  it('parses JSON exam imports and reports invalid syntax cleanly', () => {
    const json = JSON.stringify([
      { code: '21MAB204T', title: 'Probability', slot: 'D', date: '2027-05-15', session: 'FN', hall: 'TP-202', seat: '14' },
    ]);
    const ok = parseExamImportText(json);
    expect(ok.exams).toHaveLength(1);
    expect(ok.exams[0].courseCode).toBe('21MAB204T');
    expect(ok.venueNotes['21MAB204T']).toEqual({ venue: 'TP-202', seat: '14' });

    const bad = parseExamImportText('{invalid json');
    expect(bad.exams).toHaveLength(0);
    expect(bad.warnings.length).toBeGreaterThan(0);
  });

  it('parses Roman and numeric semesters and detects backlog/arrear exams', () => {
    expect(parseSemesterNumber('III')).toBe(3);
    expect(parseSemesterNumber('II')).toBe(2);
    expect(parseSemesterNumber('IV')).toBe(4);
    expect(parseSemesterNumber('Sem 5')).toBe(5);
    expect(parseSemesterNumber('1')).toBe(1);
    expect(parseSemesterNumber('')).toBeNull();

    expect(isBacklogExam({ semester: 'II', courseCode: '21CYB101J' }, '3')).toBe(true);
    expect(isBacklogExam({ semester: 'III', courseCode: '21MAB201T' }, '3')).toBe(false);
    expect(isBacklogExam({ semester: 'III', courseCode: '21MAB201T', regnType: 'Arrear' }, '3')).toBe(true);
    expect(isBacklogExam({ semester: 'III', courseCode: '21MAB201T', examType: 'Arrear' }, '3')).toBe(true);
    expect(isBacklogExam({ semester: '', courseCode: '21CYB101J' }, '3', new Set(['21CYB101J']))).toBe(true);
  });

  it('normalizes CampusWeb date formats and formats concatenated hall strings cleanly', () => {
    expect(normalizeExamDate('25-NOV-2026')).toBe('2026-11-25');
    expect(normalizeExamDate('16 Dec 2026')).toBe('2026-12-16');
    expect(normalizeExamDate('2026/11/30')).toBe('2026-11-30');
    expect(normalizeExamDate('05.01.2027')).toBe('2027-01-05');
    expect(normalizeExamDate('TBA')).toBe('');

    expect(formatExamHall('LH1314THIRTEENTH FLOORTech Park 2')).toBe('LH1314 · Thirteenth Floor · Tech Park 2');
    expect(formatExamHall('LH1214TWELFTH FLOORTech Park 2')).toBe('LH1214 · Twelfth Floor · Tech Park 2');
    expect(formatExamHall('TP-401')).toBe('TP-401');
    expect(formatExamHall('')).toBe('');
  });

  it('tracks the 1-2 day seat publication window accurately', () => {
    const baseExam: ExamTimetableItem = {
      courseCode: '21CYB101J',
      courseTitle: 'Chemistry',
      slot: '-',
      semester: 'II',
      examDate: '2026-12-25',
      dayOfWeek: 'Friday',
      session: 'AN',
      timeRange: '02:00-05:00',
      examType: 'Theory',
      scheduled: true,
    };

    // >2 days out -> pending
    expect(getExamSeatStatus(baseExam, undefined, '2026-12-21').state).toBe('pending');
    // 2 days out -> expected
    expect(getExamSeatStatus(baseExam, undefined, '2026-12-23').state).toBe('expected');
    // 1 day out -> expected
    expect(getExamSeatStatus(baseExam, undefined, '2026-12-24').state).toBe('expected');
    // exam day without seat -> missing
    expect(getExamSeatStatus(baseExam, undefined, '2026-12-25').state).toBe('missing');
    // past without seat -> past_unpublished
    expect(getExamSeatStatus(baseExam, undefined, '2026-12-26').state).toBe('past_unpublished');
    // seat published on exam or via note override -> published
    expect(getExamSeatStatus({ ...baseExam, venue: 'LH1314THIRTEENTH FLOORTech Park 2', seat: '17' }, undefined, '2026-12-21').state).toBe('published');
    expect(getExamSeatStatus(baseExam, { seat: 'B-12' }, '2026-12-24').state).toBe('published');
    // TBA exam -> tba
    expect(getExamSeatStatus({ ...baseExam, examDate: '', scheduled: false }, undefined, '2026-12-21').state).toBe('tba');
  });

  it('parses CampusWeb examTimeTable JSON payloads including TBA rows and merges seating without dropping existing exams', () => {
    const campusWebJson = JSON.stringify({
      status: 'success',
      examTimeTable: [
        {
          semester: 'III',
          month: 'November -2026',
          course_code: '21MAB201T',
          course_name: 'TRANSFORMS AND BOUNDARY VALUE PROBLEMS',
          date: '25-NOV-2026',
          session: 'AN',
          time: '02:00-05:00',
          date_session: '25-NOV-2026 AN  (02:00-05:00)',
          hall: 'LH1314THIRTEENTH FLOORTech Park 2',
          seat: '17',
          scheduled: true,
        },
        {
          semester: 'III',
          month: 'November -2026',
          course_code: '21LEM201T',
          course_name: 'PROFESSIONAL ETHICS',
          date: '',
          session: '',
          time: '',
          date_session: 'TBA',
          hall: '',
          seat: '',
          scheduled: false,
        },
      ],
    });

    const parsed = parseExamImportText(campusWebJson);
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.exams).toHaveLength(2);
    expect(parsed.exams[0].examDate).toBe('2026-11-25');
    expect(parsed.exams[0].seat).toBe('17');
    expect(parsed.exams[1].scheduled).toBe(false);
    expect(parsed.exams[1].examDate).toBe('');

    // Merge seating update without wiping backlog exam
    const existing: ExamTimetableItem[] = [
      normalizeCampusWebExamItem({
        semester: 'II',
        course_code: '21CYB101J',
        course_name: 'CHEMISTRY',
        date: '16-DEC-2026',
        session: 'AN',
        time: '02:00-05:00',
        hall: '',
        seat: '',
        scheduled: true,
      }, '3'),
    ];
    const seatingUpdate: ExamTimetableItem[] = [
      normalizeCampusWebExamItem({
        semester: 'II',
        course_code: '21CYB101J',
        course_name: 'CHEMISTRY',
        date: '16-DEC-2026',
        session: 'AN',
        time: '02:00-05:00',
        hall: 'UB-402',
        seat: '24',
        scheduled: true,
      }, '3'),
    ];
    const merged = mergeExamSchedules([...existing, parsed.exams[1]], seatingUpdate);
    expect(merged).toHaveLength(2);
    const chem = merged.find((e) => e.courseCode === '21CYB101J');
    expect(chem?.venue).toBe('UB-402');
    expect(chem?.seat).toBe('24');
    expect(chem?.isBacklog).toBe(true);
    expect(merged.some((e) => e.courseCode === '21LEM201T')).toBe(true);
  });

  it('parses TSV exam imports and preserves Arrear examType, unique keys, and per-student storage keys', () => {
    const tsv = [
      'code\ttitle\tsemester\tdate\tsession\ttype\thall\tseat',
      '21CYB101J\tChemistry\tII\t16-DEC-2026\tAN\tArrear\tTP-201\t9',
    ].join('\n');
    const res = parseExamImportText(tsv);
    expect(res.exams).toHaveLength(1);
    expect(res.exams[0].examType).toBe('Arrear');
    expect(res.exams[0].examDate).toBe('2026-12-16');
    expect(res.exams[0].seat).toBe('9');

    const k1 = getExamKey({ courseCode: '21CYB101J', semester: 'II', examDate: '2026-12-16', session: 'AN', examType: 'Arrear' });
    const k2 = getExamKey({ courseCode: '21CYB101J', semester: 'II', examDate: '', session: '', examType: 'Practical' });
    expect(k1).not.toBe(k2);

    expect(getExamStorageKey('RA2511033010043')).not.toBe(getExamStorageKey('RA2511033010099'));
  });
});

describe('notesProgress helpers', () => {
  it('toggles progress ids and generates stable fallback ids', () => {
    expect(toggleProgressItem([], 'u1')).toEqual(['u1']);
    expect(toggleProgressItem(['u1', 'u2'], 'u1')).toEqual(['u2']);
    expect(getResourceProgressId('os', 'https://example.com/a.pdf', 'Unit 1')).toBe('https://example.com/a.pdf');
    expect(getResourceProgressId('os', '', 'Unit 1 Notes')).toBe('os::unit 1 notes');
  });
});
