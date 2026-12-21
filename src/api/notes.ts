import notesData from '../data/notesCatalogue.json';
import { getPapersForCourse, getPaperFiles, getDownloadUrl, type PyqPaper } from './pyqClient';

export interface NoteResource {
  name: string;
  fileId: string;
  url: string;
  unit?: number;
  isLive?: boolean;
  examYear?: number | null;
  examMonth?: number | null;
  examTerm?: string | null;
  sessionLabel?: string | null;
  paperId?: string;
  publisher?: string | null;
}

export type ResourceKind = 'note' | 'paper' | 'syllabus' | 'strategy';

export interface SubjectCatalogue {
  id: string;
  name: string;
  semester: number | null;
  regulation?: '2026' | 'legacy';
  courseCode?: string;
  isElective?: boolean;
  notes: NoteResource[];
  papers: NoteResource[];
  syllabus: NoteResource[];
  strategies?: NoteResource[];
  counts: {
    notes: number;
    papers: number;
    syllabus: number;
    strategies?: number;
    total: number;
  };
}

export interface NotesCatalogueData {
  updatedAt: string;
  source?: string;
  totalSubjects: number;
  totalFiles?: number;
  uniqueFiles?: number;
  reg26Subjects?: number;
  electiveSubjects?: number;
  subjects: SubjectCatalogue[];
}

const catalogue: NotesCatalogueData = notesData as NotesCatalogueData;

/**
 * Returns aggregate catalogue statistics computed from the loaded dataset
 */
export function getCatalogueStats() {
  const subjects = catalogue.subjects || [];
  const totalFiles =
    catalogue.totalFiles ??
    subjects.reduce((acc, s) => acc + (s.counts?.total || 0), 0);
  const reg26Subjects =
    catalogue.reg26Subjects ??
    subjects.filter((s) => s.regulation === '2026').length;
  const electiveSubjects =
    catalogue.electiveSubjects ??
    subjects.filter((s) => s.isElective).length;
  return {
    totalSubjects: subjects.length,
    totalFiles,
    uniqueFiles: catalogue.uniqueFiles ?? totalFiles,
    reg26Subjects,
    electiveSubjects,
    updatedAt: catalogue.updatedAt,
  };
}

/**
 * Returns all catalogued subjects across all semesters
 */
export function getAllSubjects(): SubjectCatalogue[] {
  return catalogue.subjects || [];
}

/**
 * Find subject by unique slug/id
 */
export function getSubjectById(id: string): SubjectCatalogue | undefined {
  return catalogue.subjects.find((s) => s.id === id);
}

/**
 * Normalizes text for search and matching
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Search subjects and resources by query tokens and filters
 */
export function searchNotes(
  query: string,
  semester?: number | 'all' | 'electives',
  category?: 'all' | 'notes' | 'papers' | 'syllabus' | 'strategies',
  regulation?: 'all' | '2026' | 'legacy'
): SubjectCatalogue[] {
  const normQuery = normalizeText(query);
  const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];

  return catalogue.subjects.filter((subject) => {
    // 1. Filter by regulation
    if (regulation && regulation !== 'all') {
      const subReg = subject.regulation || 'legacy';
      if (subReg !== regulation) return false;
    }

    // 2. Filter by semester or electives
    if (semester === 'electives') {
      if (!subject.isElective) return false;
    } else if (typeof semester === 'number') {
      if (subject.semester !== semester) return false;
    }

    // 3. Filter by category
    if (category && category !== 'all') {
      if (category === 'notes' && subject.counts.notes === 0) return false;
      if (category === 'papers' && subject.counts.papers === 0) return false;
      if (category === 'syllabus' && subject.counts.syllabus === 0) return false;
      if (category === 'strategies' && (subject.counts.strategies || 0) === 0) return false;
    }

    // 4. Match query tokens against subject name, code, regulation, and resource titles
    if (tokens.length === 0) return true;

    const subjectNormName = normalizeText(
      [
        subject.name,
        subject.courseCode || '',
        subject.regulation === '2026' ? '2026 regulation reg26' : '',
        subject.isElective ? 'elective electives' : '',
      ].join(' ')
    );
    const allMatches = tokens.every((token) => {
      if (subjectNormName.includes(token)) return true;
      if (subject.notes.some((n) => normalizeText(n.name).includes(token))) return true;
      if (subject.papers.some((p) => normalizeText(p.name).includes(token))) return true;
      if ((subject.strategies || []).some((st) => normalizeText(st.name).includes(token))) return true;
      return false;
    });

    return allMatches;
  });
}

/**
 * Maps known course acronyms and titles to catalogue subject names
 */
export const COURSE_ALIASES: Record<string, string> = {
  '21mab201t': 'Transforms And Boundary Value Problems',
  '21csc201j': 'Data Structures And Algorithm',
  '21csc202j': 'Operating Systems',
  '21css201t': 'Computer Organization And Architecture',
  '21csc203p': 'Advanced Programming Practice',
  '21lem202t': 'Universal Human Values',
  '21lem201t': 'Professional Ethics'
};

/**
 * Finds the canonical course code for a subject name or catalogue entry
 */
export function getCourseCodeForSubject(subjectIdOrName: string): string | undefined {
  if (!subjectIdOrName) return undefined;
  const norm = normalizeText(subjectIdOrName);

  // 1. Direct catalogue courseCode match (e.g. 2026 regulation subjects)
  const exactCodeSubject = catalogue.subjects.find(
    (s) =>
      s.courseCode &&
      (s.courseCode.toLowerCase() === subjectIdOrName.trim().toLowerCase() ||
        s.id === subjectIdOrName ||
        normalizeText(s.name) === norm)
  );
  if (exactCodeSubject?.courseCode) {
    return exactCodeSubject.courseCode.toUpperCase();
  }

  // 2. Check direct code match in alias keys
  const upper = subjectIdOrName.trim().toUpperCase();
  if (COURSE_ALIASES[upper.toLowerCase()]) {
    return upper;
  }

  // 3. Match against alias values
  for (const [code, alias] of Object.entries(COURSE_ALIASES)) {
    const normAlias = normalizeText(alias);
    if (normAlias.includes(norm) || norm.includes(normAlias)) {
      return code.toUpperCase();
    }
  }

  // 4. Fallback: match by subject name in catalogue
  const subject = catalogue.subjects.find(
    (s) => s.id === subjectIdOrName || normalizeText(s.name) === norm
  );
  if (subject) {
    const normSub = normalizeText(subject.name);
    for (const [code, alias] of Object.entries(COURSE_ALIASES)) {
      if (normalizeText(alias).includes(normSub) || normSub.includes(normalizeText(alias))) {
        return code.toUpperCase();
      }
    }
  }

  return undefined;
}

/**
 * Intelligently matches an enrolled course (by code or title) to a catalogue subject entry
 */
export function findNotesForCourse(courseCode: string, courseTitle: string): SubjectCatalogue | undefined {
  const codeNorm = courseCode.trim().toLowerCase();

  // 1. Exact courseCode match (covers all 55 Regulation 2026 courses)
  if (codeNorm) {
    const codeMatch = catalogue.subjects.find(
      (s) => s.courseCode && s.courseCode.toLowerCase() === codeNorm
    );
    if (codeMatch) return codeMatch;
  }

  // 2. Check direct alias (prefer entry with most files if duplicates exist across semesters)
  const aliasTarget = COURSE_ALIASES[codeNorm];
  if (aliasTarget) {
    const normTarget = normalizeText(aliasTarget);
    const aliasMatches = catalogue.subjects
      .filter((s) => normalizeText(s.name) === normTarget)
      .sort((a, b) => b.counts.total - a.counts.total);
    if (aliasMatches.length > 0) return aliasMatches[0];
  }

  // 3. Match by course title tokens (tie-break by total files)
  const cleanTitle = normalizeText(courseTitle);
  if (!cleanTitle) return undefined;

  const titleTokens = cleanTitle.split(' ').filter((t) => t.length > 2);

  let bestScore = 0;
  let bestCount = -1;
  let bestMatch: SubjectCatalogue | undefined = undefined;

  for (const subject of catalogue.subjects) {
    const subjectNorm = normalizeText(subject.name);
    let matchedTokens = 0;

    for (const token of titleTokens) {
      if (subjectNorm.includes(token)) {
        matchedTokens++;
      }
    }

    const score = matchedTokens / (titleTokens.length || 1);
    if (
      score > 0.5 &&
      (score > bestScore || (score === bestScore && subject.counts.total > bestCount))
    ) {
      bestScore = score;
      bestCount = subject.counts.total;
      bestMatch = subject;
    }
  }

  return bestMatch;
}

/**
 * Generates an embeddable preview URL from a Drive fileId or preserves direct PDF/Docs/Slides URLs
 */
export function extractGoogleDrivePreviewUrl(urlOrFileId: string): string {
  if (!urlOrFileId) return '';

  const trimmed = urlOrFileId.trim();

  // Preserve direct PDF / R2 / thehelpers / official syllabus / Google Docs & Slides preview URLs
  if (
    trimmed.includes('files.thehelpers.tech') ||
    trimmed.includes('webstor.srmist.edu.in') ||
    trimmed.includes('docs.google.com/') ||
    trimmed.includes('.pdf') ||
    trimmed.includes('r2.dev') ||
    trimmed.includes('r2.cloudflarestorage.com')
  ) {
    return trimmed;
  }

  // Extract ID if raw fileId or Google Drive URL with /d/{id} or id={id}
  let fileId = trimmed;

  const idMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    fileId = idMatch[1];
  } else {
    const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (queryMatch) {
      fileId = queryMatch[1];
    }
  }

  return `https://drive.google.com/file/d/${fileId}/preview`;
}

/**
 * Returns the external "open in new tab" URL for a resource
 */
export function getExternalResourceUrl(url: string): string {
  if (!url) return '';
  if (url.includes('drive.google.com/file/d/')) {
    return url.replace('/preview', '/view');
  }
  return url;
}

/**
 * Returns a human-readable external link label for a resource host
 */
export function getExternalResourceLabel(url: string): string {
  if (!url) return 'open link';
  if (url.includes('drive.google.com')) return 'open in drive';
  if (url.includes('docs.google.com')) return 'open in docs';
  return 'open pdf';
}

/**
 * Formats raw resource filenames into clean, readable titles
 */
export function formatResourceTitle(rawName: string, kind?: ResourceKind): string {
  if (!rawName) return 'untitled resource';

  const cleaned = rawName
    .replace(/\|\|/g, ' – ')
    .replace(/_/g, ' ')
    .replace(/(\s*[–—-]\s*untitled)+\s*$/gi, '')
    .trim();

  // If question paper like "2024 Nov" or "2023 May"
  const pyqMatch = cleaned.match(/^(\d{4})\s+([a-zA-Z]+)$/);
  if (pyqMatch) {
    const year = pyqMatch[1];
    const month = pyqMatch[2];
    return `${month} ${year} exam paper`.toLowerCase();
  }

  if (
    kind === 'paper' &&
    !/\b(paper|exam|pyq|ct\d|ft\d|question|qb|mcq|set|key|important|topics|bank)\b/i.test(cleaned)
  ) {
    return `${cleaned} exam paper`.toLowerCase();
  }

  if (kind === 'syllabus' && cleaned.toLowerCase() === 'syllabus') {
    return 'official course syllabus';
  }

  return cleaned.toLowerCase();
}

/**
 * Formats a PyqPaper from the live SRM PYQ API into a consistent human-readable title
 */
export function formatPyqPaperTitle(paper: PyqPaper): string {
  const parts: string[] = [];

  if (paper.session_label) {
    parts.push(paper.session_label.trim());
  } else if (paper.exam_month) {
    const monthNames = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    if (paper.exam_month >= 1 && paper.exam_month <= 12) {
      parts.push(monthNames[paper.exam_month]);
    }
  }

  if (paper.exam_year) {
    parts.push(String(paper.exam_year));
  }

  if (parts.length > 0) {
    return `${parts.join(' ')} exam paper`.toLowerCase();
  }

  if (paper.title) {
    let t = paper.title.toLowerCase();
    if (!t.includes('exam') && !t.includes('paper')) {
      t = `${t} exam paper`;
    }
    return t;
  }

  return 'university exam paper';
}

/**
 * Fetches real, live exam question papers from the SRM PYQ API and resolves their primary R2 PDF files
 */
export async function fetchLivePapersForCourse(courseCode: string): Promise<NoteResource[]> {
  if (!courseCode) return [];

  try {
    const papersResult = await getPapersForCourse(courseCode, { limit: 20 });
    if (!papersResult.data || papersResult.data.length === 0) {
      return [];
    }

    const resources: NoteResource[] = await Promise.all(
      papersResult.data.map(async (paper) => {
        let fileUrl = '';
        let fileId = paper.id;

        try {
          const files = await getPaperFiles(paper.id);
          const primary = files.find((f) => f.is_primary) || files[0];
          if (primary) {
            fileId = primary.id;
            fileUrl = primary.public_url || '';
          }
        } catch {
          // File URL will be lazily resolved on click if needed
        }

        return {
          name: formatPyqPaperTitle(paper),
          fileId,
          url: fileUrl,
          isLive: true,
          examYear: paper.exam_year,
          examMonth: paper.exam_month,
          examTerm: paper.exam_term,
          sessionLabel: paper.session_label,
          paperId: paper.id,
          publisher: paper.publisher
        };
      })
    );

    return resources;
  } catch (err) {
    console.warn('[notes] fetchLivePapersForCourse error:', err);
    return [];
  }
}

/**
 * Resolves a paper's file download / public streaming link on demand
 */
export async function resolvePaperFileUrl(paperId: string, fileId?: string): Promise<string | null> {
  if (fileId) {
    const url = await getDownloadUrl(fileId);
    if (url) return url;
  }
  if (paperId) {
    const files = await getPaperFiles(paperId);
    const primary = files.find((f) => f.is_primary) || files[0];
    if (primary) {
      if (primary.public_url) return primary.public_url;
      return await getDownloadUrl(primary.id);
    }
  }
  return null;
}
