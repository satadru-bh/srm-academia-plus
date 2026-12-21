import { describe, it, expect } from 'vitest';
import { 
  getAllSubjects,
  getCatalogueStats,
  searchNotes, 
  findNotesForCourse,
  extractGoogleDrivePreviewUrl,
  getExternalResourceUrl,
  getExternalResourceLabel,
  formatPyqPaperTitle,
  getCourseCodeForSubject
} from '../notes';

describe('Notes Query Engine', () => {
  it('loads the full thehelpers.tech catalogue with no legacy r2.dev URLs', () => {
    const subjects = getAllSubjects();
    const stats = getCatalogueStats();
    expect(subjects.length).toBeGreaterThan(800);
    expect(stats.totalSubjects).toBe(subjects.length);
    expect(stats.reg26Subjects).toBe(55);
    expect(stats.totalFiles).toBeGreaterThan(2800);
    expect(subjects.some((s) => s.name.toLowerCase().includes('transforms'))).toBe(true);

    const hasLegacyR2 = subjects.some((s) =>
      [...s.notes, ...s.papers, ...s.syllabus, ...(s.strategies || [])].some(
        (item) => item.url.includes('r2.dev') || item.url.includes('pub-5b7cf09755')
      )
    );
    expect(hasLegacyR2).toBe(false);
  });

  it('includes all 55 Regulation 2026 courses with direct study packs and official syllabi', () => {
    const reg26 = searchNotes('', 'all', 'all', '2026');
    expect(reg26.length).toBe(55);

    const featured = reg26.filter((s) => s.counts.notes > 0 || s.counts.papers > 0);
    expect(featured.length).toBe(17);

    const beee = findNotesForCourse('26EEE1001T', 'Basic Electrical and Electronics Engineering');
    expect(beee?.regulation).toBe('2026');
    expect(beee?.courseCode).toBe('26EEE1001T');
    expect(beee?.counts.papers).toBeGreaterThan(0);
    expect(beee?.counts.notes).toBeGreaterThan(0);

    const aero = findNotesForCourse('26ASC1001T', 'Fundamentals of Aerospace Engineering');
    expect(aero?.regulation).toBe('2026');
    expect(aero?.syllabus[0]?.url).toContain('webstor.srmist.edu.in');
  });

  it('searches subjects by query tokens, course code, and strategies category', () => {
    const results = searchNotes('data structures');
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.some((r) => r.name.toLowerCase().includes('data structures') && r.notes.length > 0)).toBe(true);

    const byCode = searchNotes('26cyb1002j');
    expect(byCode.length).toBe(1);
    expect(byCode[0].courseCode).toBe('26CYB1002J');

    const withStrategies = searchNotes('', 'all', 'strategies');
    expect(withStrategies.length).toBeGreaterThan(0);
  });

  it('filters by semester and electives correctly', () => {
    const sem3Results = searchNotes('', 3);
    expect(sem3Results.length).toBeGreaterThan(0);
    sem3Results.forEach((s) => {
      expect(s.semester).toBe(3);
    });

    const electives = searchNotes('', 'electives');
    expect(electives.length).toBe(438);
    expect(getCatalogueStats().electiveSubjects).toBe(438);
    electives.forEach((s) => {
      expect(s.isElective).toBe(true);
    });
  });

  it('accurately matches enrolled student course codes to rich catalogue entries', () => {
    // 21MAB201T -> Transforms and Boundary Value Problems (Sem 3, not 1-file Sem 1)
    const tbvp = findNotesForCourse('21MAB201T', 'transforms and boundary value problems');
    expect(tbvp).toBeDefined();
    expect(tbvp?.name.toLowerCase()).toContain('transforms');
    expect(tbvp?.semester).toBe(3);
    expect(tbvp?.notes.length).toBeGreaterThan(0);
    expect(tbvp?.papers.length).toBeGreaterThan(0);

    // 21CSC201J -> Data Structures and Algorithms
    const dsa = findNotesForCourse('21CSC201J', 'data structures and algorithms');
    expect(dsa).toBeDefined();
    expect(dsa?.name.toLowerCase()).toContain('data structures');
    expect(dsa?.semester).toBe(3);

    // 21CSC202J -> Operating Systems
    const os = findNotesForCourse('21CSC202J', 'operating systems');
    expect(os).toBeDefined();
    expect(os?.name.toLowerCase()).toContain('operating systems');

    // 21CSS201T -> Computer Organization and Architecture
    const coa = findNotesForCourse('21CSS201T', 'computer organization and architecture');
    expect(coa).toBeDefined();
    expect(coa?.name.toLowerCase()).toContain('computer organization');

    // 21CSC203P -> Advanced Programming Practice
    const app = findNotesForCourse('21CSC203P', 'advanced programming practice');
    expect(app).toBeDefined();
    expect(app?.name.toLowerCase()).toContain('advanced programming');
  });

  it('preserves thehelpers.tech, Docs/Slides, and syllabus PDF URLs while supporting Drive IDs', () => {
    const fromId = extractGoogleDrivePreviewUrl('1yB4vRF4qjKsyvb24tzt0lYYvA96CEUqC');
    expect(fromId).toBe('https://drive.google.com/file/d/1yB4vRF4qjKsyvb24tzt0lYYvA96CEUqC/preview');

    const fromUrl = extractGoogleDrivePreviewUrl('https://drive.google.com/file/d/1OBnc8BsJYTNGutwGYpC1ov7QqtFeWQ-J/view');
    expect(fromUrl).toBe('https://drive.google.com/file/d/1OBnc8BsJYTNGutwGYpC1ov7QqtFeWQ-J/preview');

    const helpersUrl = 'https://files.thehelpers.tech/Semester%201/BEEE%20(2026%20Regulation)/PYQs/CT2%202026%20Set%20A.pdf';
    expect(extractGoogleDrivePreviewUrl(helpersUrl)).toBe(helpersUrl);
    expect(getExternalResourceUrl(helpersUrl)).toBe(helpersUrl);
    expect(getExternalResourceLabel(helpersUrl)).toBe('open pdf');

    const docsUrl = 'https://docs.google.com/presentation/d/abc123/preview';
    expect(extractGoogleDrivePreviewUrl(docsUrl)).toBe(docsUrl);
    expect(getExternalResourceLabel(docsUrl)).toBe('open in docs');

    const srmPdf = 'https://webstor.srmist.edu.in/web_assets/downloads/2026/first-year-syllabus-all-programmes-2026.pdf#page=81';
    expect(extractGoogleDrivePreviewUrl(srmPdf)).toBe(srmPdf);
  });

  it('formats live PYQ paper titles with session and year', () => {
    expect(formatPyqPaperTitle({
      id: '1',
      course_id: 'c1',
      title: 'DSA',
      exam_year: 2025,
      exam_month: 7,
      exam_term: 'may_june',
      session_label: 'May-June',
      source_subject_url: null,
      source_item_url: '',
      publisher: null,
      created_at: ''
    })).toBe('may-june 2025 exam paper');

    expect(formatPyqPaperTitle({
      id: '2',
      course_id: 'c1',
      title: 'Data Structures and Algorithms',
      exam_year: 2024,
      exam_month: null,
      exam_term: null,
      session_label: null,
      source_subject_url: null,
      source_item_url: '',
      publisher: null,
      created_at: ''
    })).toBe('2024 exam paper');
  });

  it('finds course codes for catalogued subjects via courseCode and aliases', () => {
    expect(getCourseCodeForSubject('Data Structures And Algorithm')).toBe('21CSC201J');
    expect(getCourseCodeForSubject('26EEE1001T')).toBe('26EEE1001T');
  });
});
