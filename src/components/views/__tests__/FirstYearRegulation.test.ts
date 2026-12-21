import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MarksBentoView } from '../MarksBentoView';
import { NotesBentoView } from '../NotesBentoView';
import { GpaPredictorModal } from '../../modals/GpaPredictorModal';

const FIRST_YEAR_USER = {
  profile: {
    name: 'Aarav Sharma',
    regNo: 'RA2611003010123',
    department: 'CSE',
    program: 'B.Tech',
    semester: '1'
  },
  attendance: [
    {
      courseCode: '26EEE1001T',
      courseTitle: 'Basic Electrical and Electronics Engineering',
      facultyName: 'Dr. Test',
      hoursConducted: 20,
      hoursPresent: 18,
      hoursAbsent: 2,
      attendancePercent: 90,
      credit: 3
    }
  ],
  marks: [
    {
      courseCode: '26EEE1001T',
      courseTitle: 'Basic Electrical and Electronics Engineering',
      totalScore: 42,
      maxTotalScore: 50,
      credit: 3,
      marks: []
    }
  ]
};

vi.mock('../../../context/SessionContext', () => ({
  useSession: () => ({
    user: FIRST_YEAR_USER,
    activeTab: 'marks',
    setActiveTab: () => {},
    focusedCourseCode: null,
    setFocusedCourseCode: () => {},
    inspectedNotesSubjectId: null,
    setInspectedNotesSubjectId: () => {},
    isDarkMode: true,
    toggleDarkMode: () => {},
    isLoading: false,
    isSyncing: false,
    lastSyncedAt: new Date(),
    error: null,
    isAcademiaActive: true,
    isStudentPortalActive: true,
    login: async () => ({ success: true }),
    loginStudentPortal: async () => ({ success: true }),
    logout: () => {},
    refreshData: async () => {},
    currentDayOrder: 1,
    isHoliday: false,
    holidayName: ''
  })
}));

describe('First-year (RA26 / sem 1-2) defaults and marks calculation', () => {
  it('renders MarksBentoView with 50 internal + 50 end sem (out of 100) scale', () => {
    const html = renderToString(React.createElement(MarksBentoView)).replace(/<!-- -->/g, '');
    expect(html).toContain('50 internal + 50 end sem');
    expect(html).toContain('needs 98 / 100 in end sem');
    expect(html).not.toContain('60 internal + 40 end sem');
    expect(html).not.toContain('/ 75 in end sem');
  });

  it('defaults NotesBentoView to 2026 regulation materials (55 subjects)', () => {
    const html = renderToString(React.createElement(NotesBentoView)).replace(/<!-- -->/g, '');
    expect(html).toContain('55 subjects found');
    expect(html).toContain('26EEE1001T');
  });

  it('renders GpaPredictorModal with 50/50 (out of 100) scale for first-year students', () => {
    const html = renderToString(
      React.createElement(GpaPredictorModal, { isOpen: true, onClose: () => {} })
    ).replace(/<!-- -->/g, '');
    expect(html).toContain('10.00');
    expect(html).toContain('needs 98 / 100 in end sem');
    expect(html).toContain('(49/50 converted)');
    expect(html).not.toContain('/ 75 in end sem');
    expect(html).not.toContain('/40 converted');
  });
});
