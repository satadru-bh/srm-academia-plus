import React, { useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { SessionProvider, useSession, type AppTab } from './context/SessionContext';
import { useScrollSpy } from './hooks/useScrollSpy';
import { NotificationProvider } from './context/NotificationContext';
import { AppLayout } from './components/layout/AppLayout';
import { SignInBentoView } from './components/views/SignInBentoView';
import { AtAGlanceView } from './components/views/AtAGlanceView';
import { AttendanceBentoView } from './components/views/AttendanceBentoView';
import { TimetableBentoView } from './components/views/TimetableBentoView';
import { MarksBentoView } from './components/views/MarksBentoView';
import { CalendarBentoView } from './components/views/CalendarBentoView';
import { ExamTimetableBentoView } from './components/views/ExamTimetableBentoView';
import { ProfileBentoView } from './components/views/ProfileBentoView';
import { NotesBentoView } from './components/views/NotesBentoView';
import { FacultyFinderBentoView } from './components/views/FacultyFinderBentoView';
import { DataPrivacyFooter } from './components/common/DataPrivacyFooter';

export const ORDERED_TABS = [
  'overview',
  'attendance',
  'timetable',
  'marks',
  'notes',
  'faculty',
  'exam-timetable',
  'calendar',
  'profile'
] as const;

const SECTION_LABELS: Record<AppTab, string> = {
  overview: 'at a glance',
  attendance: 'attendance',
  timetable: 'timetable',
  marks: 'marks',
  notes: 'notes & pyqs',
  faculty: 'faculty finder',
  'exam-timetable': 'exam timetable',
  calendar: 'academic calendar',
  profile: 'profile',
};

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('App render error caught by ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center p-6 bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
          <div className="max-w-md w-full bento-card p-8 text-center space-y-4">
            <h2 className="text-xl font-semibold tracking-tight lowercase">something went wrong</h2>
            <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
              {this.state.error?.message || 'an unexpected rendering error occurred.'}
            </p>
            <button
              onClick={() => {
                window.location.reload();
              }}
              className="px-4 py-2 rounded-2xl bg-[#111111] text-[#FAFAFA] dark:bg-[#FAFAFA] dark:text-[#09090B] text-xs lowercase transition-opacity hover:opacity-90"
            >
              reload application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const MainApp: React.FC = () => {
  const { user, activeTab, setActiveTabFromScroll, navRequest, isLoading } = useSession();
  const lastHandledSeqRef = useRef<number>(0);

  const { lockToSection } = useScrollSpy<AppTab>({
    sectionIds: ORDERED_TABS,
    activeId: activeTab,
    onActiveChange: setActiveTabFromScroll,
    enabled: Boolean(user && !isLoading),
  });

  // Smoothly scroll to the requested section when navigating via navbar or in-page shortcuts
  useEffect(() => {
    if (!navRequest || navRequest.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = navRequest.seq;

    lockToSection(navRequest.tab);

    if (navRequest.skipSectionScroll || typeof document === 'undefined') {
      return;
    }

    const sectionEl = document.getElementById(`section-${navRequest.tab}`);
    if (!sectionEl) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    sectionEl.scrollIntoView({
      behavior: prefersReducedMotion ? 'instant' : 'smooth',
      block: 'start',
    });
  }, [navRequest, lockToSection]);

  if (isLoading && !user) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#FAFAFA] dark:bg-[#09090B]">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-8 h-8 border-2 border-black/20 dark:border-white/20 border-t-black dark:border-t-white rounded-full animate-spin" />
          <div className="text-xs text-[#71717A] dark:text-[#A1A1AA] lowercase">
            hydrating academia workspace...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInBentoView />;
  }

  return (
    <AppLayout>
      <div className="w-full overflow-x-clip">
        <section
          id="section-overview"
          data-section="overview"
          tabIndex={-1}
          aria-label={SECTION_LABELS.overview}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <AtAGlanceView />
        </section>

        <section
          id="section-attendance"
          data-section="attendance"
          tabIndex={-1}
          aria-label={SECTION_LABELS.attendance}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <AttendanceBentoView />
        </section>

        <section
          id="section-timetable"
          data-section="timetable"
          tabIndex={-1}
          aria-label={SECTION_LABELS.timetable}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <TimetableBentoView />
        </section>

        <section
          id="section-marks"
          data-section="marks"
          tabIndex={-1}
          aria-label={SECTION_LABELS.marks}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <MarksBentoView />
        </section>

        <section
          id="section-notes"
          data-section="notes"
          tabIndex={-1}
          aria-label={SECTION_LABELS.notes}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <NotesBentoView />
        </section>

        <section
          id="section-faculty"
          data-section="faculty"
          tabIndex={-1}
          aria-label={SECTION_LABELS.faculty}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <FacultyFinderBentoView />
        </section>

        <section
          id="section-exam-timetable"
          data-section="exam-timetable"
          tabIndex={-1}
          aria-label={SECTION_LABELS['exam-timetable']}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <ExamTimetableBentoView />
        </section>

        <section
          id="section-calendar"
          data-section="calendar"
          tabIndex={-1}
          aria-label={SECTION_LABELS.calendar}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <CalendarBentoView />
        </section>

        <section
          id="section-profile"
          data-section="profile"
          tabIndex={-1}
          aria-label={SECTION_LABELS.profile}
          className="w-full scroll-mt-16 focus:outline-none"
        >
          <ProfileBentoView />
        </section>

        <DataPrivacyFooter />
      </div>
    </AppLayout>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <SessionProvider>
          <NotificationProvider>
            <MainApp />
          </NotificationProvider>
        </SessionProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
