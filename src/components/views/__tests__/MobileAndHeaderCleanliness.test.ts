import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Header Cleanliness and Design Verification', () => {
  it('AttendancePredictorModal has clean header without ± symbol box, subtitle, delta pill, or mode tab icons', () => {
    const fileContent = fs.readFileSync(
      path.resolve(__dirname, '../../common/AttendancePredictorModal.tsx'),
      'utf-8'
    );
    expect(fileContent).not.toContain('forecast how attending or missing future classes impacts your 75% margin');
    expect(fileContent).toContain('attendance predictor');
    expect(fileContent).not.toContain('TrendingUp');
    expect(fileContent).not.toContain('TrendingDown');
    expect(fileContent).not.toContain('<Calendar');
    expect(fileContent).not.toContain('<Layers');
  });

  it('GpaPredictorModal has clean header without SRM simulation eyebrow or auto credit weighted badge', () => {
    const fileContent = fs.readFileSync(
      path.resolve(__dirname, '../../modals/GpaPredictorModal.tsx'),
      'utf-8'
    );
    expect(fileContent).not.toContain('srm academic simulation');
    expect(fileContent).not.toContain('auto credit weighted');
    expect(fileContent).toContain('gpa predictor & end-sem targets');
  });

  it('AppLayout header has removed student metadata text strip', () => {
    const fileContent = fs.readFileSync(
      path.resolve(__dirname, '../../layout/AppLayout.tsx'),
      'utf-8'
    );
    expect(fileContent).not.toContain('user.profile.comboBatch');
    expect(fileContent).not.toContain('user.profile.regNo');
  });

  it('AccountManagerModal stays clean with zero icons, zero pills, and biometric switch up to 5 accounts', () => {
    const fileContent = fs.readFileSync(
      path.resolve(__dirname, '../../modals/AccountManagerModal.tsx'),
      'utf-8'
    );
    expect(fileContent).toContain('account manager');
    expect(fileContent).toContain('MAX_SAVED_ACCOUNTS');
    expect(fileContent).not.toContain('lucide-react');
    expect(fileContent).not.toContain('<svg');
    expect(fileContent).not.toContain('rounded-full');
  });

  it('FacultyFinderBentoView keeps card preview minimal with inline copy email/phone and profile actions', () => {
    const fileContent = fs.readFileSync(
      path.resolve(__dirname, '../FacultyFinderBentoView.tsx'),
      'utf-8'
    );
    expect(fileContent).not.toContain('courses taught:');
    expect(fileContent).not.toContain('specialization: {f.specialization}');
    expect(fileContent).toContain('`email:${f.id}`');
    expect(fileContent).toContain('`phone:${f.id}`');
    expect(fileContent).toContain('{f.email}');
    expect(fileContent).toContain('{f.phone}');
  });

  it('PWA manifest exists and is configured for standalone installation with versioned icons', () => {
    const manifestPath = path.resolve(__dirname, '../../../../public/manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.name).toBe('academia plus');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    expect(manifest.icons[0].src).toContain('?v=');
  });

  it('New logo asset exists and is rendered in AppLayout and SignInBentoView', () => {
    const logoPath = path.resolve(__dirname, '../../../../public/logo.png');
    expect(fs.existsSync(logoPath)).toBe(true);

    const appLayout = fs.readFileSync(path.resolve(__dirname, '../../layout/AppLayout.tsx'), 'utf-8');
    expect(appLayout).toContain('src="/logo.png"');

    const signIn = fs.readFileSync(path.resolve(__dirname, '../SignInBentoView.tsx'), 'utf-8');
    expect(signIn).toContain('src="/logo.png"');
  });

  it('App renders all sections continuously in order with scrollspy and smooth section navigation', () => {
    const appTsx = fs.readFileSync(path.resolve(__dirname, '../../../App.tsx'), 'utf-8');
    expect(appTsx).toContain('useScrollSpy');
    expect(appTsx).toContain('id="section-overview"');
    expect(appTsx).toContain('id="section-attendance"');
    expect(appTsx).toContain('id="section-timetable"');
    expect(appTsx).toContain('id="section-marks"');
    expect(appTsx).toContain('id="section-notes"');
    expect(appTsx).toContain('id="section-faculty"');
    expect(appTsx).toContain('id="section-exam-timetable"');
    expect(appTsx).toContain('id="section-calendar"');
    expect(appTsx).not.toContain('id="section-profile"');
    expect(appTsx).toContain('scrollIntoView');
    expect(appTsx).not.toContain('mode="popLayout"');
  });

  it('index.html uses versioned cache-busting on favicon and manifest links', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../../../index.html'), 'utf-8');
    expect(html).toContain('href="/favicon.svg?v=');
    expect(html).toContain('href="/manifest.json?v=');
    expect(html).toContain('href="/icon-192.png?v=');
  });

  it('TimetableBentoView has completely removed export options as requested', () => {
    const timetable = fs.readFileSync(path.resolve(__dirname, '../TimetableBentoView.tsx'), 'utf-8');
    expect(timetable).not.toContain('export timetable');
    expect(timetable).not.toContain('handleExport');
    expect(timetable).not.toContain('isExporting');

    const commandPalette = fs.readFileSync(path.resolve(__dirname, '../../modals/CommandPaletteModal.tsx'), 'utf-8');
    expect(commandPalette).not.toContain('action-export-timetable');
  });

  it('sw.js employs network-first navigation strategy and vercel.json enforces no-cache on index.html and sw.js', () => {
    const sw = fs.readFileSync(path.resolve(__dirname, '../../../../public/sw.js'), 'utf-8');
    expect(sw).toContain("event.request.mode === 'navigate'");
    expect(sw).toContain('Network-First strategy');

    const vercel = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../vercel.json'), 'utf-8'));
    const indexHeader = vercel.headers.find((h: any) => h.source === '/index.html' || h.source === '/');
    expect(indexHeader).toBeDefined();
    expect(indexHeader.headers[0].value).toContain('no-cache');
  });

  it('FloatingDock popover menu is explicitly anchored with fixed bottom-20 directly above the dock', () => {
    const dock = fs.readFileSync(path.resolve(__dirname, '../../layout/FloatingDock.tsx'), 'utf-8');
    expect(dock).toContain('fixed bottom-20 left-1/2 -translate-x-1/2');
    expect(dock).toContain('w-[calc(100vw-32px)]');
  });

  it('SessionContext clears focusedCourseCode on tab navigation to prevent auto-opening subject details', () => {
    const session = fs.readFileSync(path.resolve(__dirname, '../../../context/SessionContext.tsx'), 'utf-8');
    expect(session).toContain('setFocusedCourseCode(null)');
    expect(session).toContain('setActiveTabState(tab)');
  });

  it('globals.css avoids body overflow-x hidden to preserve mobile position fixed coordinates', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../../styles/globals.css'), 'utf-8');
    expect(css).toContain('overflow-x: clip;');
    expect(css).not.toMatch(/body\s*\{[^}]*overflow-x:\s*hidden/);
  });

  it('App preserves ORDERED_TABS and jitter-free overflow-x-clip in continuous scroll layout', () => {
    const appTsx = fs.readFileSync(path.resolve(__dirname, '../../../App.tsx'), 'utf-8');
    expect(appTsx).toContain('ORDERED_TABS');
    expect(appTsx).toContain('overflow-x-clip');
    expect(appTsx).toContain('scroll-mt-16');
    expect(appTsx).toContain('tabIndex={-1}');
  });

  it('purges all user-facing references to campusweb', () => {
    const signIn = fs.readFileSync(path.resolve(__dirname, '../SignInBentoView.tsx'), 'utf-8');
    const client = fs.readFileSync(path.resolve(__dirname, '../../../api/client.ts'), 'utf-8');
    const examView = fs.readFileSync(path.resolve(__dirname, '../ExamTimetableBentoView.tsx'), 'utf-8');
    const examUtils = fs.readFileSync(path.resolve(__dirname, '../../../utils/examSchedule.ts'), 'utf-8');
    const sessionCtx = fs.readFileSync(path.resolve(__dirname, '../../../context/SessionContext.tsx'), 'utf-8');
    expect(signIn.toLowerCase()).not.toContain('campusweb gateway');
    expect(client).not.toContain('from CampusWeb servers');
    expect(examView.toLowerCase()).not.toContain('from campusweb');
    expect(examView.toLowerCase()).not.toContain('campusweb json');
    expect(examView.toLowerCase()).not.toContain('campusweb-ready');
    expect(examView).not.toContain('viewportReveal');
    expect(examUtils.toLowerCase()).not.toContain('from campusweb');
    expect(sessionCtx.toLowerCase()).not.toContain('from campusweb');
    expect(sessionCtx.toLowerCase()).not.toContain('on campusweb');
  });

  it('FloatingDock more menu is centered and never clipped on mobile', () => {
    const dock = fs.readFileSync(path.resolve(__dirname, '../../layout/FloatingDock.tsx'), 'utf-8');
    expect(dock).toContain('left-1/2 -translate-x-1/2');
    expect(dock).toContain('w-[calc(100vw-32px)]');
  });

  it('NotesBentoView portals subject file browser to document.body with fixed height and no Layers icon', () => {
    const notes = fs.readFileSync(path.resolve(__dirname, '../NotesBentoView.tsx'), 'utf-8');
    expect(notes).toContain('createPortal');
    expect(notes).toContain('document.body');
    expect(notes).not.toContain('<Layers');
    expect(notes).not.toContain('academic intelligence');
    expect(notes).not.toContain('<BookOpen');
    expect(notes).toContain('electives');
    expect(notes).toContain('h-[min(640px,84vh)]');
    expect(notes).toContain('flex-1 min-h-0');
  });

  it('FacultyFinderBentoView has removed university directory eyebrow text and icon', () => {
    const faculty = fs.readFileSync(path.resolve(__dirname, '../FacultyFinderBentoView.tsx'), 'utf-8');
    expect(faculty).not.toContain('university directory');
    expect(faculty).not.toContain('<Users');
  });

  it('AtAGlanceView has removed synced pill and holiday text next to no lectures scheduled', () => {
    const glance = fs.readFileSync(path.resolve(__dirname, '../AtAGlanceView.tsx'), 'utf-8');
    expect(glance).not.toContain("{lastSyncedAt ? 'synced' : 'live'}");
    expect(glance).not.toContain('no lectures scheduled today • holiday');
    expect(glance).not.toContain('no lectures scheduled for today • holiday');
    expect(glance).toContain("'no lectures scheduled today'");
  });
});
