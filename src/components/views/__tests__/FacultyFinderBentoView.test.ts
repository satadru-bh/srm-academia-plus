import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { FacultyFinderBentoView, FACULTY_PAGE_SIZE } from '../FacultyFinderBentoView';
import { FacultyProfileModal, getFacultyThumbnailUrl } from '../../modals/FacultyProfileModal';
import { SessionProvider, useSession } from '../../../context/SessionContext';
import { FACULTY_DIRECTORY } from '../../../data/facultyDirectory';
import { defaultCache } from '../../../api/cache';
import { REAL_STUDENT_DATA } from '../../../__tests__/fixtures/studentData';

describe('FacultyFinderBentoView', () => {
  afterEach(() => {
    defaultCache.clear();
  });
  it('renders faculty finder header, search input and filter categories', () => {
    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(FacultyFinderBentoView, null)
      )
    );

    const lower = html.toLowerCase();
    expect(lower).toContain('faculty finder');
    expect(lower).not.toContain('campusweb');
    expect(lower).toContain('search by professor name');
    expect(lower).toContain('my teachers &amp; advisors');
  });

  it('renders student course instructors and faculty advisors', () => {
    defaultCache.set('user_snapshot', REAL_STUDENT_DATA);
    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(FacultyFinderBentoView, null)
      )
    );

    const lower = html.toLowerCase();
    // Dr. Thenmozhi S (Transforms & Boundary Value Problems teacher)
    expect(lower).toContain('dr. thenmozhi s');
    // Courses taught removed from card preview (shown inside FacultyProfileModal)
    expect(lower).not.toContain('courses taught:');

    // Beena Godbin A (Student Advisor)
    expect(lower).toContain('beena godbin a');
    expect(lower).toContain('faculty advisor');
    expect(lower).toContain('beenagoa@srmist.edu.in');

    // Dr. Vidhya S & Dr. Vidhya B (Course Instructors)
    expect(lower).toContain('dr. vidhya s');
    expect(lower).toContain('dr. vidhya b');
  });

  it('strictly excludes false positive substring faculty such as Dr. Srividhya S and Dr. Srividhya B', () => {
    defaultCache.set('user_snapshot', REAL_STUDENT_DATA);
    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(FacultyFinderBentoView, null)
      )
    );

    const lower = html.toLowerCase();
    // The "my faculty" hero stat badge and filter pill must reflect strictly 8
    expect(lower).toContain('>8</span><span class="text-[10px] text-[#71717a] dark:text-[#a1a1aa] lowercase">my faculty</span>');
    expect(lower).toContain('my teachers &amp; advisors (<!-- -->8<!-- -->)');
  });

  it('provides thousands of official faculty members from the university directory', () => {
    expect(FACULTY_DIRECTORY.length).toBeGreaterThanOrEqual(2000);
    FACULTY_DIRECTORY.forEach((faculty) => {
      expect(faculty.name).toBeTruthy();
      expect(faculty.designation).toBeTruthy();
    });
  });

  it('supports initial search query from session context when faculty is opened from another view', () => {
    defaultCache.set('user_snapshot', REAL_STUDENT_DATA);

    const TestConsumer = () => {
      const { openFaculty } = useSession();
      React.useEffect(() => {
        openFaculty('Dr. Thenmozhi S');
      }, [openFaculty]);
      return React.createElement(FacultyFinderBentoView);
    };

    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(TestConsumer)
      )
    );

    const lower = html.toLowerCase();
    expect(lower).toContain('dr. thenmozhi s');
  });

  it('defaults to showing 30 faculty members instead of 60 and loads 30 more per click', () => {
    expect(FACULTY_PAGE_SIZE).toBe(30);
    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(FacultyFinderBentoView, null)
      )
    );

    const lower = html.toLowerCase();
    expect(lower).toContain('showing <!-- -->30<!-- --> of');
    expect(lower).toContain('load more (<!-- -->30<!-- --> more)');
  });

  it('does not trap Load More cards inside viewportReveal StaggerContainer in Faculty and Notes views', () => {
    const facultySrc = fs.readFileSync(path.resolve(__dirname, '../FacultyFinderBentoView.tsx'), 'utf-8');
    const notesSrc = fs.readFileSync(path.resolve(__dirname, '../NotesBentoView.tsx'), 'utf-8');
    expect(facultySrc).not.toContain('viewportReveal');
    expect(notesSrc).not.toContain('viewportReveal');
  });

  it('renders in-app FacultyProfileModal with basic details instead of redirecting', () => {
    const html = renderToString(
      React.createElement(FacultyProfileModal, {
        faculty: {
          id: 'fac-test-1',
          name: 'Dr. Thenmozhi S',
          empId: '102939',
          designation: 'Associate Professor',
          department: 'Department of Mathematics',
          cabin: 'UB 612',
          building: 'University Building',
          specialization: 'Differential Equations',
          email: 'thenmozs@srmist.edu.in',
          phone: '9876543210',
          roleBadge: 'Course Instructor',
          coursesTaught: [{ code: '21MAB201T', title: 'Transforms and Boundary Value Problems', slot: 'A' }],
          profileUrl: 'https://www.srmist.edu.in/faculty/dr-thenmozhi-s/',
        },
        isOpen: true,
        onClose: () => {},
      })
    );

    const lower = html.toLowerCase();
    expect(lower).toContain('dr. thenmozhi s');
    expect(lower).toContain('associate professor');
    expect(lower).toContain('department of mathematics');
    expect(lower).toContain('102939');
    expect(lower).toContain('ub 612');
    expect(lower).toContain('differential equations');
    expect(lower).toContain('21mab201t');
    expect(lower).toContain('thenmozs@srmist.edu.in');
    expect(lower).toContain('9876543210');
    expect(lower).toContain('open on srmist');

    // Zero pills or decorative icons inside FacultyProfileModal
    const modalSrc = fs.readFileSync(path.resolve(__dirname, '../../modals/FacultyProfileModal.tsx'), 'utf-8');
    expect(modalSrc).not.toContain('rounded-full');
    expect(modalSrc).not.toMatch(/\b(IdCard|Building2|MapPin|Sparkles|BookOpen|ExternalLink|Mail|Phone|Copy|Check)\b/);
  });

  it('uses 150x150 SRMIST WordPress thumbnails for fast avatar loading and removes course pills on cards', () => {
    expect(
      getFacultyThumbnailUrl('https://www.srmist.edu.in/wp-content/uploads/2026/09/Dr.-Hari-Singh-1.png')
    ).toBe('https://www.srmist.edu.in/wp-content/uploads/2026/09/Dr.-Hari-Singh-1-150x150.png');
    expect(
      getFacultyThumbnailUrl('https://www.srmist.edu.in/wp-content/uploads/2024/04/Vidhya-S-150x150.jpg')
    ).toBe('https://www.srmist.edu.in/wp-content/uploads/2024/04/Vidhya-S-150x150.jpg');
    expect(getFacultyThumbnailUrl('https://example.com/avatar.jpg')).toBe('https://example.com/avatar.jpg');

    const facultySrc = fs.readFileSync(path.resolve(__dirname, '../FacultyFinderBentoView.tsx'), 'utf-8');
    expect(facultySrc).not.toContain('px-2.5 py-1 rounded-xl bg-black/5');
    expect(facultySrc).not.toContain('courses taught:');
    expect(facultySrc).not.toContain('specialization: {f.specialization}');
    expect(facultySrc).not.toContain('id: {f.empId}');
    expect(facultySrc.toLowerCase()).toContain('copy phone');
    expect(facultySrc).toContain('fetchFacultyProfile');
    expect(facultySrc).toContain('priority={idx < 6}');
  });
});
