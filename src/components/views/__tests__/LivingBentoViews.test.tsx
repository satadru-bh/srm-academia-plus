import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { AtAGlanceView } from '../AtAGlanceView';
import { AttendanceBentoView } from '../AttendanceBentoView';
import { TimetableBentoView } from '../TimetableBentoView';
import { MarksBentoView } from '../MarksBentoView';
import { ExamTimetableBentoView } from '../ExamTimetableBentoView';
import { REAL_STUDENT_DATA, REAL_TIMETABLE_DATA } from '../../../__tests__/fixtures/studentData';

let mockAttendanceTarget = 75;
let mockStudentData = REAL_STUDENT_DATA;
let mockIsHoliday = false;
let mockHolidayName: string | undefined = undefined;

vi.mock('../../../context/SessionContext', () => ({
  useSession: () => ({
    user: mockStudentData,
    timetable: REAL_TIMETABLE_DATA,
    currentDayOrder: mockIsHoliday ? 0 : 2,
    isHoliday: mockIsHoliday,
    holidayName: mockHolidayName,
    activeTab: 'overview',
    setActiveTab: vi.fn(),
    lastSyncedAt: new Date(),
    openCourseAttendance: vi.fn(),
    openCourseMarks: vi.fn(),
    todayDateStr: '2026-11-24',
    currentTime: { hours: 10, minutes: 0, formattedTime: '10:00' },
    simulatedDate: null,
    setSimulatedDate: vi.fn(),
    simulatedTime: null,
    setSimulatedTime: vi.fn(),
    resetSimulation: vi.fn(),
    isSimulated: false,
    focusedCourseCode: null,
    setFocusedCourseCode: vi.fn(),
    attendanceTargetPercent: mockAttendanceTarget,
    setAttendanceTargetPercent: vi.fn(),
    savedAccounts: [],
    isAccountManagerOpen: false,
    setIsAccountManagerOpen: vi.fn(),
    switchAccount: vi.fn(),
    removeAccount: vi.fn(),
    addAccountLogin: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('Living Overview, Attendance, Timetable & Marks Bento Views Suite', () => {
  describe('AtAGlanceView Living Motion', () => {
    it('renders with living motion primitives and spotlight bento cards', () => {
      const html = renderToString(React.createElement(AtAGlanceView));

      // Bento cards with spotlight class
      expect(html).toContain('bento-card');
      expect(html).toContain('card-spotlight');

      // Student name button opens account manager
      expect(html).toContain('open account manager');

      // Tabular numbers for animated attendance & GPA
      expect(html).toContain('tabular-nums');

      // Progress bars rendered for metrics
      expect(html).toContain('role="progressbar"');

      // Quick action cards
      expect(html).toContain('study material &amp; past papers');
      expect(html).toContain('faculty finder');
      expect(html).toContain('academic milestones');

      // Combined side-by-side spotlight card without glow or thin outlines
      const spotlightIdx = html.indexOf('data-testid="combined-spotlight-card"');
      expect(spotlightIdx).toBeGreaterThan(-1);
      const spotlightHtml = html.slice(spotlightIdx);
      expect(spotlightHtml).toContain('attendance margin spotlight');
      expect(spotlightHtml).toContain('internal marks spotlight');
      expect(spotlightHtml).toContain('lg:grid-cols-2');
      expect(spotlightHtml).not.toContain('glow-amber');
      expect(spotlightHtml).not.toContain('glow-rose');
      expect(spotlightHtml).not.toContain('border-amber-500/20');
      expect(spotlightHtml).not.toContain('border-rose-500/20');
    });

    it('renders a clean minimalist holiday illustration when today is a holiday', () => {
      mockIsHoliday = true;
      mockHolidayName = 'pongal - holiday';
      const html = renderToString(React.createElement(AtAGlanceView));
      mockIsHoliday = false;
      mockHolidayName = undefined;

      expect(html).toContain('data-testid="holiday-empty-illustration"');
      expect(html).toContain('day-off-svg');
      expect(html).toContain('day-off-hammock');
      expect(html).toContain('day-off-sun');
      expect(html).toContain('pongal - holiday');
      expect(html).toContain('no lectures scheduled — take it easy today');
    });
  });

  describe('AttendanceBentoView Living Motion', () => {
    it('renders with motion primitives, interactive cards, and action buttons', () => {
      const html = renderToString(React.createElement(AttendanceBentoView));

      // Core action buttons with SpringPress
      expect(html).toContain('attendance predictor');
      expect(html).toContain('target:');
      expect(html).toMatch(/target:.*75.*%/);

      // Course cards with id and card-spotlight
      expect(html).toContain('id="attendance-card-21MAB201T"');
      expect(html).toContain('card-spotlight');

      // Animated numbers for percentages and margins
      expect(html).toContain('tabular-nums');

      // Search bar
      expect(html).toContain('filter courses...');
    });

    it('highlights courses below attendance target with rotating dotted perimeter warning and faint red fill', () => {
      mockAttendanceTarget = 80;
      const html = renderToString(React.createElement(AttendanceBentoView));
      mockAttendanceTarget = 75; // reset

      expect(html).toContain('animate-perimeter-spin');
      expect(html).toContain('bg-rose-500/');
    });
  });

  describe('TimetableBentoView Living Motion', () => {
    it('renders with living motion primitives, interactive bento cards, and tactile mode switches', () => {
      const html = renderToString(React.createElement(TimetableBentoView));

      // Bento cards with spotlight class
      expect(html).toContain('bento-card');
      expect(html).toContain('card-spotlight');

      // Uniform rounding on period cards inside timetable matching Image 2
      expect(html).toContain('rounded-xl');
      expect(html).toContain('timetable-period-card');

      // Tactile view mode buttons
      expect(html).toContain('grid layout');
      expect(html).toContain('day cards');

      // Combo batch badge removed
      expect(html).not.toContain('combo batch');

      // Timetable grid layout with day orders
      expect(html).toContain('day order');
      expect(html).toContain('day 1');
      expect(html).toContain('day 2');

      // Live pill removed from period cards
      expect(html).not.toContain('>live<');
    });
  });

  describe('MarksBentoView Living Motion', () => {
    it('renders with interactive bento cards, animated numbers, and tactile buttons', () => {
      const html = renderToString(React.createElement(MarksBentoView));

      // Bento cards with spotlight class
      expect(html).toContain('bento-card');
      expect(html).toContain('card-spotlight');

      // Header and grid integrity
      expect(html).toContain('internal marks &amp; projected grades');
      expect(html).toContain('items-start');

      // Interactive course cards and animated numbers
      expect(html).toContain('id="marks-card-21MAB201T"');
      expect(html).toContain('tabular-nums');

      // GPA predictor button and details toggle
      expect(html).toContain('gpa predictor');
      expect(html).toContain('view details');
    });

    it('prioritizes and highlights courses with marks below 50% with rotating dotted perimeter warning', () => {
      const originalMarks = mockStudentData.marks;
      mockStudentData = {
        ...mockStudentData,
        marks: [
          ...originalMarks,
          {
            courseCode: '21TEST101',
            courseTitle: 'critical test course',
            credit: 3,
            totalScore: 12,
            maxTotalScore: 50,
            marks: [
              { testName: 'cycle test 1', score: 12, maxScore: 50 }
            ]
          }
        ]
      };

      const html = renderToString(React.createElement(MarksBentoView));
      mockStudentData = { ...mockStudentData, marks: originalMarks }; // reset

      expect(html).toContain('animate-perimeter-spin');
      expect(html).toContain('bg-rose-500/');
    });
  });

  describe('ExamTimetableBentoView Living Motion', () => {
    it('renders with interactive bento cards, next exam hero, and edit schedule trigger', () => {
      const html = renderToString(React.createElement(ExamTimetableBentoView));

      expect(html).toContain('bento-card');
      expect(html).toContain('card-spotlight');
      expect(html).toContain('exam timetable');
      expect(html).toContain('edit / sync dates');
    });
  });
});
