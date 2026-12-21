import {
  AttendanceItem,
  CampusWebRawExamItem,
  ExamTimetableItem,
  TimetableResponse,
} from '../api/types';

export interface ExamCountdown {
  label: string;
  daysRemaining: number;
  isPast: boolean;
  isToday: boolean;
}

export interface ExamImportResult {
  exams: ExamTimetableItem[];
  warnings: string[];
}

export interface ExamVenueNote {
  venue?: string;
  seat?: string;
}

export type ExamSeatState =
  | 'published'
  | 'expected'
  | 'missing'
  | 'pending'
  | 'tba'
  | 'past_unpublished';

export interface ExamSeatStatus {
  state: ExamSeatState;
  label: string;
  hint: string;
  hall: string;
  formattedHall: string;
  seat: string;
  isPublished: boolean;
  isActionable: boolean;
}

export interface ExamSyncMeta {
  lastCheckedAt: number;
  source: 'campusweb' | 'manual' | 'import' | 'default';
}

export const EXAM_STORAGE_KEY_BASE = 'academia_plus_exam_schedule_v4';
export const LEGACY_EXAM_STORAGE_KEY = 'academia_plus_exam_schedule_v3';
export const EXAM_VENUE_NOTES_KEY = 'academia_plus_exam_venue_notes_v1';
export const EXAM_SYNC_META_KEY_BASE = 'academia_plus_exam_meta_v1';

const MONTH_MAP: Record<string, string> = {
  JAN: '01', JANUARY: '01',
  FEB: '02', FEBRUARY: '02',
  MAR: '03', MARCH: '03',
  APR: '04', APRIL: '04',
  MAY: '05',
  JUN: '06', JUNE: '06',
  JUL: '07', JULY: '07',
  AUG: '08', AUGUST: '08',
  SEP: '09', SEPT: '09', SEPTEMBER: '09',
  OCT: '10', OCTOBER: '10',
  NOV: '11', NOVEMBER: '11',
  DEC: '12', DECEMBER: '12',
};

const ROMAN_MAP: Record<string, number> = {
  I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6,
  VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12,
};

function sanitizeStudentScope(studentId?: string | null): string {
  const cleaned = String(studentId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned || 'default';
}

export function getExamStorageKey(studentId?: string | null): string {
  return `${EXAM_STORAGE_KEY_BASE}__${sanitizeStudentScope(studentId)}`;
}

export function getExamVenueNotesKey(studentId?: string | null): string {
  return `${EXAM_VENUE_NOTES_KEY}__${sanitizeStudentScope(studentId)}`;
}

export function getExamSyncMetaKey(studentId?: string | null): string {
  return `${EXAM_SYNC_META_KEY_BASE}__${sanitizeStudentScope(studentId)}`;
}

/**
 * Generates a collision-free key so duplicate course codes (e.g. Theory + Practical, or Regular + Arrear) never overwrite each other.
 */
export function getExamKey(exam: Pick<ExamTimetableItem, 'courseCode' | 'semester' | 'examDate' | 'session' | 'examType'>): string {
  const code = (exam.courseCode || '').trim().toUpperCase();
  const sem = String(exam.semester ?? '').trim().toUpperCase();
  const date = (exam.examDate || '').trim() || 'TBA';
  const session = (exam.session || '').trim().toUpperCase();
  return `${code}::${sem}::${date}::${session}`;
}

/**
 * Parses Roman numerals ("III", "II", "IV") or numeric semester labels ("3", "Sem 3") into a number.
 */
export function parseSemesterNumber(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  const str = String(raw ?? '').trim().toUpperCase();
  if (!str) return null;

  const stripped = str.replace(/\b(SEMESTER|SEM|YEAR|TRIM|TRIMESTER)\b/g, '').trim();
  if (stripped in ROMAN_MAP) {
    return ROMAN_MAP[stripped];
  }
  const digits = stripped.match(/(\d{1,2})/);
  if (digits) {
    const n = parseInt(digits[1], 10);
    if (n >= 1 && n <= 12) return n;
  }
  const romanMatch = stripped.match(/\b(XII|XI|IX|VIII|VII|VI|IV|V|III|II|I|X)\b/);
  if (romanMatch && romanMatch[1] in ROMAN_MAP) {
    return ROMAN_MAP[romanMatch[1]];
  }
  return null;
}

/**
 * Detects whether an exam row is a backlog / arrear exam based on:
 * - explicit isBacklog / Arrear / regnType flags
 * - courseCode present in the student's arrear/backlog attendance set
 * - exam semester < student's current semester (e.g. "II" exam for a "3" / "III" student)
 */
export function isBacklogExam(
  exam: Partial<Pick<ExamTimetableItem, 'courseCode' | 'semester' | 'isBacklog' | 'regnType' | 'examType'>>,
  currentSemester?: string | number | null,
  backlogCourseCodes?: Set<string>
): boolean {
  if (exam.isBacklog === true) return true;
  if (exam.examType === 'Arrear') return true;
  if (exam.regnType && /arrear|backlog|repeat|supp|reappear|improvement/i.test(exam.regnType)) {
    return true;
  }
  const code = (exam.courseCode || '').trim().toUpperCase();
  if (code && backlogCourseCodes?.has(code)) {
    return true;
  }
  const currentSemNum = parseSemesterNumber(currentSemester);
  const examSemNum = parseSemesterNumber(exam.semester);
  if (currentSemNum !== null && examSemNum !== null && examSemNum < currentSemNum) {
    return true;
  }
  return false;
}

/**
 * Normalizes SRM slot strings so "A", "slot a", "A+A", "a/b" match reliably.
 */
export function normalizeSlotTokens(slot: string | undefined): string[] {
  if (!slot) return [];
  const cleaned = slot
    .toUpperCase()
    .replace(/\bSLOT\b/g, '')
    .replace(/[^A-Z0-9+/,\s-]/g, ' ')
    .trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/[/,+\s-]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== 'NA' && p !== 'TBD' && p !== 'TBA');
  return Array.from(new Set(parts));
}

function getDayOfWeekName(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) return 'TBA';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

function parseLocalDateMs(dateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return null;
  return d.getTime();
}

/**
 * Normalizes diverse exam date formats into YYYY-MM-DD, returning '' for TBA/unscheduled values.
 * Supports: YYYY-MM-DD, YYYY/MM/DD, DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY, DD-MMM-YYYY, DD MMM YYYY, MMM DD, YYYY.
 */
export function normalizeExamDate(raw: string | undefined | null): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^(tba|tbd|n\/?a|-+|none|unscheduled)$/i.test(s)) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // YYYY/MM/DD or YYYY.MM.DD
  const ymd = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(s);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
  const dmy = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. "25-NOV-2026", "16 Dec 2026")
  const dMonY = /^(\d{1,2})[\s\-/.]([A-Za-z]+)[\s\-/.](\d{4})$/.exec(s);
  if (dMonY) {
    const month = MONTH_MAP[dMonY[2].toUpperCase()];
    if (month) {
      return `${dMonY[3]}-${month}-${dMonY[1].padStart(2, '0')}`;
    }
  }

  // MMM DD, YYYY (e.g. "Nov 25, 2026")
  const monDY = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (monDY) {
    const month = MONTH_MAP[monDY[1].toUpperCase()];
    if (month) {
      return `${monDY[3]}-${month}-${monDY[2].padStart(2, '0')}`;
    }
  }

  return s;
}

/**
 * Cleans CampusWeb concatenated hall strings like:
 *   "LH1314THIRTEENTH FLOORTech Park 2" -> "LH1314 · Thirteenth Floor · Tech Park 2"
 * Leaves already-formatted values like "TP-401" intact.
 */
export function formatExamHall(raw: string | undefined | null): string {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s || /^(tba|tbd|n\/?a|-+)$/i.test(s)) return '';

  const concatMatch = /^([A-Z0-9-]+?)([A-Z]+(?:\s+[A-Z]+)?\s+FLOOR)(.+)$/i.exec(s);
  if (concatMatch) {
    const room = concatMatch[1].trim();
    const floorRaw = concatMatch[2].trim().toLowerCase();
    const floor = floorRaw.replace(/\b\w/g, (ch) => ch.toUpperCase());
    const building = concatMatch[3].trim();
    return [room, floor, building].filter(Boolean).join(' · ');
  }

  return s;
}

/**
 * Computes human-readable countdown label for an exam date relative to todayDateStr (YYYY-MM-DD).
 */
export function getExamCountdown(examDate: string, todayDateStr: string): ExamCountdown {
  const normalized = normalizeExamDate(examDate);
  const examMs = parseLocalDateMs(normalized);
  const todayMs = parseLocalDateMs(todayDateStr);

  if (!normalized || examMs === null || todayMs === null) {
    return { label: 'tba', daysRemaining: 999, isPast: false, isToday: false };
  }

  const diffDays = Math.round((examMs - todayMs) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) {
    return { label: 'today', daysRemaining: 0, isPast: false, isToday: true };
  }
  if (diffDays === 1) {
    return { label: 'tomorrow', daysRemaining: 1, isPast: false, isToday: false };
  }
  if (diffDays > 1) {
    return { label: `in ${diffDays}d`, daysRemaining: diffDays, isPast: false, isToday: false };
  }
  return {
    label: diffDays === -1 ? 'yesterday' : `${Math.abs(diffDays)}d ago`,
    daysRemaining: diffDays,
    isPast: true,
    isToday: false,
  };
}

/**
 * Evaluates seat publication state for an exam (accounting for SRM publishing seats 1–2 days before each exam).
 */
export function getExamSeatStatus(
  exam: ExamTimetableItem,
  venueNote: ExamVenueNote | undefined,
  todayDateStr: string
): ExamSeatStatus {
  const hall = (venueNote?.venue ?? exam.venue ?? '').trim();
  const seat = (venueNote?.seat ?? exam.seat ?? '').trim();
  const formattedHall = formatExamHall(hall);

  if (hall || seat) {
    return {
      state: 'published',
      label: 'seat published',
      hint: '',
      hall,
      formattedHall,
      seat,
      isPublished: true,
      isActionable: false,
    };
  }

  const normalizedDate = normalizeExamDate(exam.examDate);
  if (exam.scheduled === false || !normalizedDate || parseLocalDateMs(normalizedDate) === null) {
    return {
      state: 'tba',
      label: 'date & seat tba',
      hint: 'seat is usually published 1–2 days before the scheduled exam date',
      hall: '',
      formattedHall: '',
      seat: '',
      isPublished: false,
      isActionable: false,
    };
  }

  const countdown = getExamCountdown(normalizedDate, todayDateStr);
  if (countdown.isToday) {
    return {
      state: 'missing',
      label: 'seat missing',
      hint: 'exam is today — refresh from campusweb or check exam cell',
      hall: '',
      formattedHall: '',
      seat: '',
      isPublished: false,
      isActionable: true,
    };
  }

  if (countdown.daysRemaining === 1 || countdown.daysRemaining === 2) {
    return {
      state: 'expected',
      label: 'seat expected',
      hint: 'seats are published 1–2 days before exam — refresh to check',
      hall: '',
      formattedHall: '',
      seat: '',
      isPublished: false,
      isActionable: true,
    };
  }

  if (countdown.daysRemaining > 2) {
    return {
      state: 'pending',
      label: 'seat not out yet',
      hint: 'usually published 1–2 days before exam',
      hall: '',
      formattedHall: '',
      seat: '',
      isPublished: false,
      isActionable: false,
    };
  }

  return {
    state: 'past_unpublished',
    label: 'no seat recorded',
    hint: '',
    hall: '',
    formattedHall: '',
    seat: '',
    isPublished: false,
    isActionable: false,
  };
}

/**
 * Matches exams to a student's enrolled courses using courseCode first, then slot tokens (A-G).
 */
export function matchExamsToEnrolled(
  exams: ExamTimetableItem[],
  attendance: AttendanceItem[] = [],
  timetable: TimetableResponse | null = null
): Array<{
  exam: ExamTimetableItem;
  isEnrolled: boolean;
  matchedBy?: 'code' | 'slot';
  matchedCourseCode?: string;
}> {
  const enrolledCodes = new Set<string>();
  const slotToCode = new Map<string, string>();

  for (const item of attendance) {
    const code = (item.courseCode || '').trim().toUpperCase();
    if (code) enrolledCodes.add(code);
    for (const token of normalizeSlotTokens(item.slot)) {
      if (!slotToCode.has(token) && code) {
        slotToCode.set(token, code);
      }
    }
  }

  if (timetable?.days) {
    Object.values(timetable.days).forEach((slots) => {
      slots.forEach((s) => {
        const code = (s.courseCode || '').trim().toUpperCase();
        if (code && code !== '-') enrolledCodes.add(code);
        for (const token of normalizeSlotTokens(s.slotName)) {
          if (!slotToCode.has(token) && code && code !== '-') {
            slotToCode.set(token, code);
          }
        }
      });
    });
  }

  return exams.map((exam) => {
    const examCode = (exam.courseCode || '').trim().toUpperCase();
    if (examCode && enrolledCodes.has(examCode)) {
      return { exam, isEnrolled: true, matchedBy: 'code', matchedCourseCode: examCode };
    }
    const examSlots = normalizeSlotTokens(exam.slot);
    for (const token of examSlots) {
      const matchedCode = slotToCode.get(token);
      if (matchedCode) {
        return { exam, isEnrolled: true, matchedBy: 'slot', matchedCourseCode: matchedCode };
      }
    }
    return { exam, isEnrolled: false };
  });
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(firstLine: string): string {
  if (firstLine.includes('\t')) return '\t';
  const commas = (firstLine.match(/,/g) || []).length;
  const semis = (firstLine.match(/;/g) || []).length;
  if (semis > commas) return ';';
  return ',';
}

function normalizeSession(raw: string | undefined, allowEmpty = false): 'FN' | 'AN' | '' {
  const s = (raw || '').trim().toUpperCase();
  if (!s || s === 'TBA' || s === 'TBD' || s === '-') {
    return allowEmpty ? '' : 'AN';
  }
  if (s.startsWith('FN') || s.includes('10:') || s.includes('09:') || s.includes('FORE') || s.includes('AM')) {
    return 'FN';
  }
  if (s.startsWith('AN') || s.includes('02:') || s.includes('14:') || s.includes('AFTER') || s.includes('PM')) {
    return 'AN';
  }
  return allowEmpty ? '' : 'AN';
}

function normalizeExamType(raw: string | undefined, courseCode = ''): 'Theory' | 'Practical' | 'Online' | 'Arrear' {
  const t = (raw || '').trim().toLowerCase();
  if (t.includes('arrear') || t.includes('backlog') || t.includes('supp') || t.includes('repeat') || t.includes('reappear')) {
    return 'Arrear';
  }
  if (t.includes('prac') || t.includes('lab') || t.includes('workshop')) return 'Practical';
  if (t.includes('online')) return 'Online';
  const code = courseCode.trim().toUpperCase();
  if (!t && (code.endsWith('P') || code.endsWith('L'))) return 'Practical';
  return 'Theory';
}

/**
 * Normalizes a raw row from CampusWeb's POST /api/student-portal/exam-timetable response.
 * Never drops TBA/unscheduled rows or backlog/previous-semester rows.
 */
export function normalizeCampusWebExamItem(
  raw: CampusWebRawExamItem,
  currentSemester?: string | number | null,
  backlogCourseCodes?: Set<string>
): ExamTimetableItem {
  const courseCode = String(raw.course_code ?? '').trim().toUpperCase();
  const courseTitle = String(raw.course_name ?? courseCode).trim() || courseCode;
  const semester = String(raw.semester ?? '').trim();
  const month = String(raw.month ?? '').trim() || undefined;
  const examDate = normalizeExamDate(raw.date);
  const rawDateSession = String(raw.date_session ?? '').trim();
  const scheduled =
    typeof raw.scheduled === 'boolean'
      ? raw.scheduled && Boolean(examDate)
      : Boolean(examDate);

  const session = scheduled
    ? normalizeSession(raw.session || raw.time || rawDateSession, true)
    : '';
  const rawTime = String(raw.time ?? '').trim();
  const timeRange =
    rawTime ||
    (session === 'FN'
      ? '10:00 AM – 01:00 PM'
      : session === 'AN'
        ? '02:00 PM – 05:00 PM'
        : 'TBA');
  const venue = String(raw.hall ?? '').trim() || undefined;
  const seat = String(raw.seat ?? '').trim() || undefined;
  const baseType = normalizeExamType('', courseCode);
  const backlog = isBacklogExam(
    { courseCode, semester, examType: baseType },
    currentSemester,
    backlogCourseCodes
  );

  return {
    courseCode,
    courseTitle,
    slot: '-',
    semester,
    month,
    examDate: scheduled ? examDate : '',
    dayOfWeek: scheduled ? getDayOfWeekName(examDate) : 'TBA',
    session,
    timeRange,
    dateSession: rawDateSession || (scheduled ? `${examDate}${session ? ` ${session}` : ''} (${timeRange})` : 'TBA'),
    venue,
    seat,
    scheduled,
    isBacklog: backlog,
    source: 'campusweb',
    examType: baseType,
  };
}

/**
 * Merges incoming exam or seating rows into existing schedule WITHOUT deleting existing exams (including backlogs).
 */
export function mergeExamSchedules(
  existing: ExamTimetableItem[],
  incoming: ExamTimetableItem[]
): ExamTimetableItem[] {
  const result = existing.map((ex) => ({ ...ex }));

  const codeCounts = (list: ExamTimetableItem[]) => {
    const counts = new Map<string, number>();
    for (const ex of list) {
      const code = ex.courseCode.trim().toUpperCase();
      counts.set(code, (counts.get(code) || 0) + 1);
    }
    return counts;
  };

  const existingCodeCounts = codeCounts(result);
  const incomingCodeCounts = codeCounts(incoming);

  for (const next of incoming) {
    const nextKey = getExamKey(next);
    const nextCode = next.courseCode.trim().toUpperCase();
    const nextSem = String(next.semester ?? '').trim().toUpperCase();

    let matchIndex = result.findIndex((cur) => getExamKey(cur) === nextKey);

    // Match same course + semester (handles TBA -> scheduled or empty seat -> published seat)
    if (matchIndex === -1 && nextSem) {
      matchIndex = result.findIndex(
        (cur) =>
          cur.courseCode.trim().toUpperCase() === nextCode &&
          String(cur.semester ?? '').trim().toUpperCase() === nextSem
      );
    }

    // Match unique courseCode (handles seating-only CSVs like courseCode,hall,seat)
    if (
      matchIndex === -1 &&
      (existingCodeCounts.get(nextCode) || 0) === 1 &&
      (incomingCodeCounts.get(nextCode) || 0) === 1
    ) {
      matchIndex = result.findIndex((cur) => cur.courseCode.trim().toUpperCase() === nextCode);
    }

    if (matchIndex === -1) {
      result.push({ ...next });
      existingCodeCounts.set(nextCode, (existingCodeCounts.get(nextCode) || 0) + 1);
      continue;
    }

    const cur = result[matchIndex];
    const resolvedDate = next.examDate || cur.examDate;
    const resolvedScheduled = Boolean(next.examDate) ? next.scheduled !== false : Boolean(cur.scheduled && cur.examDate);
    result[matchIndex] = {
      ...cur,
      courseTitle: next.courseTitle && next.courseTitle !== next.courseCode ? next.courseTitle : cur.courseTitle,
      slot: next.slot && next.slot !== '-' ? next.slot : cur.slot,
      semester: next.semester || cur.semester,
      month: next.month || cur.month,
      examDate: resolvedDate,
      dayOfWeek: resolvedDate ? (next.examDate ? next.dayOfWeek : cur.dayOfWeek) : 'TBA',
      session: next.session || cur.session,
      timeRange: next.timeRange && next.timeRange !== 'TBA' ? next.timeRange : cur.timeRange,
      dateSession: next.dateSession || cur.dateSession,
      venue: next.venue || cur.venue,
      seat: next.seat || cur.seat,
      scheduled: resolvedScheduled,
      isBacklog: Boolean(cur.isBacklog || next.isBacklog),
      regnType: next.regnType || cur.regnType,
      source: next.source || cur.source,
      examType: next.examType === 'Arrear' ? 'Arrear' : (next.examType || cur.examType),
    };
  }

  return result;
}

function extractJsonExamArray(parsed: unknown): Record<string, unknown>[] | null {
  if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
  if (!parsed || typeof parsed !== 'object') return null;

  const obj = parsed as Record<string, unknown>;
  for (const key of ['examTimeTable', 'exams', 'seating', 'schedule', 'records', 'data']) {
    if (Array.isArray(obj[key])) return obj[key] as Record<string, unknown>[];
  }
  if (obj.content && typeof obj.content === 'object') {
    const nested = extractJsonExamArray(obj.content);
    if (nested) return nested;
  }
  if (obj.data && typeof obj.data === 'object') {
    const nested = extractJsonExamArray(obj.data);
    if (nested) return nested;
  }
  return null;
}

/**
 * Parses JSON (including CampusWeb's { status, examTimeTable } verbatim), CSV, TSV, or semicolon-delimited text
 * into ExamTimetableItem[] plus extracted seat/venue hints. Never drops TBA rows that contain a course code.
 */
export function parseExamImportText(
  rawText: string,
  currentSemester?: string | number | null
): ExamImportResult & {
  venueNotes: Record<string, ExamVenueNote>;
} {
  const trimmed = (rawText || '').trim();
  const warnings: string[] = [];
  const exams: ExamTimetableItem[] = [];
  const venueNotes: Record<string, ExamVenueNote> = {};

  if (!trimmed) {
    return { exams, warnings: ['paste json, csv, or tsv content before importing.'], venueNotes };
  }

  // Try JSON first when input starts with '[' or '{'
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = extractJsonExamArray(parsed);

      if (!list) {
        return {
          exams,
          warnings: ['json must be an array or contain "examTimeTable" / "exams" / "seating".'],
          venueNotes,
        };
      }

      list.forEach((row: Record<string, unknown>, idx: number) => {
        // CampusWeb exact schema check
        if ('course_code' in row || 'date_session' in row || 'course_name' in row) {
          const item = normalizeCampusWebExamItem(row as CampusWebRawExamItem, currentSemester);
          if (!item.courseCode) {
            warnings.push(`row ${idx + 1} skipped (missing course_code).`);
            return;
          }
          exams.push(item);
          if (item.venue || item.seat) {
            const note = { venue: item.venue, seat: item.seat };
            venueNotes[getExamKey(item)] = note;
            venueNotes[item.courseCode] = note;
          }
          return;
        }

        const courseCode = String(row.courseCode ?? row.code ?? row.subjectCode ?? row.subject_code ?? '')
          .trim()
          .toUpperCase();
        const courseTitle = String(
          row.courseTitle ?? row.title ?? row.course ?? row.courseName ?? row.subject ?? courseCode
        ).trim();
        const rawDate = row.examDate ?? row.date ?? row.exam_date ?? row.date_of_exam ?? '';
        const examDate = normalizeExamDate(String(rawDate));

        if (!courseCode) {
          warnings.push(`row ${idx + 1} skipped (missing courseCode).`);
          return;
        }

        const scheduled =
          typeof row.scheduled === 'boolean'
            ? row.scheduled && Boolean(examDate)
            : Boolean(examDate);
        const session = scheduled
          ? normalizeSession(String(row.session ?? row.time ?? 'AN'), true)
          : '';
        const timeRange = String(
          row.timeRange ??
            row.time_range ??
            row.time ??
            (session === 'FN'
              ? '10:00 AM – 01:00 PM'
              : session === 'AN'
                ? '02:00 PM – 05:00 PM'
                : 'TBA')
        ).trim();
        const venue = String(row.venue ?? row.hall ?? row.room ?? row.hallNo ?? row.hall_no ?? row.roomNo ?? '').trim();
        const seat = String(row.seat ?? row.seatNo ?? row.seat_no ?? row.bench ?? '').trim();
        const semester = String(row.semester ?? row.sem ?? '').trim();
        const regnType = String(row.regnType ?? row.regn_type ?? '').trim() || undefined;
        const examType = normalizeExamType(String(row.examType ?? row.exam_type ?? row.type ?? ''), courseCode);
        const explicitBacklog = Boolean(row.isBacklog ?? row.is_backlog ?? row.backlog ?? row.arrear);
        const item: ExamTimetableItem = {
          courseCode,
          courseTitle: courseTitle || courseCode,
          slot: String(row.slot ?? '-').trim().toUpperCase() || '-',
          semester,
          month: String(row.month ?? '').trim() || undefined,
          examDate: scheduled ? examDate : '',
          dayOfWeek: scheduled ? String(row.dayOfWeek ?? getDayOfWeekName(examDate)) : 'TBA',
          session,
          timeRange,
          dateSession: String(row.dateSession ?? '').trim() || undefined,
          venue: venue || undefined,
          seat: seat || undefined,
          scheduled,
          isBacklog: explicitBacklog || isBacklogExam({ courseCode, semester, regnType, examType }, currentSemester),
          regnType,
          source: 'import',
          examType,
        };

        exams.push(item);

        if (venue || seat) {
          const note = { venue: venue || undefined, seat: seat || undefined };
          venueNotes[getExamKey(item)] = note;
          venueNotes[courseCode] = note;
        }
      });

      return { exams, warnings, venueNotes };
    } catch {
      return { exams, warnings: ['invalid json syntax. check brackets, quotes, and commas.'], venueNotes };
    }
  }

  // Fallback: CSV / TSV / semicolon parsing
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { exams, warnings: ['no rows found in text input.'], venueNotes };
  }

  const delimiter = detectDelimiter(lines[0]);
  const firstCells = splitDelimitedLine(lines[0], delimiter).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes('code') ||
      c.includes('course') ||
      c.includes('subject') ||
      c.includes('date') ||
      c.includes('slot') ||
      c.includes('venue') ||
      c.includes('hall') ||
      c.includes('seat') ||
      c.includes('sem')
  );

  const headerMap: Record<string, number> = {};
  if (hasHeader) {
    firstCells.forEach((col, i) => {
      headerMap[col.replace(/[^a-z0-9]/g, '')] = i;
    });
  }

  const findCol = (cells: string[], aliases: string[], fallbackIndex?: number): string => {
    if (hasHeader) {
      for (const alias of aliases) {
        const key = alias.replace(/[^a-z0-9]/g, '');
        if (key in headerMap) {
          return cells[headerMap[key]] ?? '';
        }
      }
      return '';
    }
    return typeof fallbackIndex === 'number' ? cells[fallbackIndex] ?? '' : '';
  };

  const dataLines = hasHeader ? lines.slice(1) : lines;

  dataLines.forEach((line, idx) => {
    const cells = splitDelimitedLine(line, delimiter);
    const courseCode = findCol(cells, ['coursecode', 'code', 'subjectcode', 'subcode'], 0)
      .trim()
      .toUpperCase();
    const courseTitle = findCol(
      cells,
      ['coursetitle', 'title', 'course', 'coursename', 'subject', 'subjectdescription', 'description'],
      1
    ).trim();
    const semester = findCol(cells, ['semester', 'sem', 'semyeartrim']).trim();
    const slot = findCol(cells, ['slot'], 2).trim().toUpperCase() || '-';
    const rawDate = findCol(cells, ['examdate', 'date', 'datesession'], 3);
    const examDate = normalizeExamDate(rawDate);
    const scheduled = Boolean(examDate);
    const session = scheduled
      ? normalizeSession(findCol(cells, ['session', 'time', 'datesession'], 4), true)
      : '';
    const venue = findCol(cells, ['venue', 'hall', 'hallno', 'room', 'roomno'], 5).trim();
    const seat = findCol(cells, ['seat', 'seatno', 'seatnumber', 'bench'], 6).trim();
    const examType = normalizeExamType(findCol(cells, ['examtype', 'type', 'regntype']), courseCode);
    const regnType = findCol(cells, ['regntype', 'category']).trim() || undefined;

    if (!courseCode) {
      warnings.push(`line ${idx + (hasHeader ? 2 : 1)} skipped (missing course code).`);
      return;
    }

    const item: ExamTimetableItem = {
      courseCode,
      courseTitle: courseTitle || courseCode,
      slot,
      semester,
      examDate: scheduled ? examDate : '',
      dayOfWeek: scheduled ? getDayOfWeekName(examDate) : 'TBA',
      session,
      timeRange:
        session === 'FN'
          ? '10:00 AM – 01:00 PM'
          : session === 'AN'
            ? '02:00 PM – 05:00 PM'
            : 'TBA',
      venue: venue || undefined,
      seat: seat || undefined,
      scheduled,
      isBacklog: isBacklogExam({ courseCode, semester, regnType, examType }, currentSemester),
      regnType,
      source: 'import',
      examType,
    };

    exams.push(item);

    if (venue || seat) {
      const note = { venue: venue || undefined, seat: seat || undefined };
      venueNotes[getExamKey(item)] = note;
      venueNotes[courseCode] = note;
    }
  });

  if (exams.length === 0 && warnings.length === 0) {
    warnings.push('no valid exams could be parsed from the input.');
  }

  return { exams, warnings, venueNotes };
}

export function loadStoredExams(studentId?: string | null): ExamTimetableItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const scopedKey = getExamStorageKey(studentId);
    const raw = window.localStorage.getItem(scopedKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ExamTimetableItem[];
    }
    // Only fall back to legacy global key when no specific student scope is set
    if (!studentId) {
      const legacy = window.localStorage.getItem(LEGACY_EXAM_STORAGE_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) return parsed as ExamTimetableItem[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveStoredExams(
  exams: ExamTimetableItem[],
  studentId?: string | null,
  meta?: Partial<ExamSyncMeta>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getExamStorageKey(studentId), JSON.stringify(exams));
    // Track last active student key so academicCalendar stays in sync automatically
    if (studentId) {
      window.localStorage.setItem(`${EXAM_STORAGE_KEY_BASE}__active_student`, sanitizeStudentScope(studentId));
    }
    if (meta) {
      const syncMeta: ExamSyncMeta = {
        lastCheckedAt: meta.lastCheckedAt ?? Date.now(),
        source: meta.source ?? 'manual',
      };
      window.localStorage.setItem(getExamSyncMetaKey(studentId), JSON.stringify(syncMeta));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadExamSyncMeta(studentId?: string | null): ExamSyncMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getExamSyncMetaKey(studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.lastCheckedAt === 'number') {
      return parsed as ExamSyncMeta;
    }
  } catch {
    // ignore
  }
  return null;
}

export function loadExamVenueNotes(studentId?: string | null): Record<string, ExamVenueNote> {
  if (typeof window === 'undefined') return {};
  try {
    const raw =
      window.localStorage.getItem(getExamVenueNotesKey(studentId)) ??
      (!studentId ? window.localStorage.getItem(EXAM_VENUE_NOTES_KEY) : null);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, ExamVenueNote>;
  } catch {
    return {};
  }
}

export function saveExamVenueNotes(
  notes: Record<string, ExamVenueNote>,
  studentId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getExamVenueNotesKey(studentId), JSON.stringify(notes));
  } catch {
    // ignore storage errors
  }
}

/**
 * Resolves the active student's cached exams for consumers outside React state (e.g. academicCalendar).
 */
export function loadActiveStudentStoredExams(): ExamTimetableItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const activeScope = window.localStorage.getItem(`${EXAM_STORAGE_KEY_BASE}__active_student`);
    if (activeScope) {
      const exams = loadStoredExams(activeScope);
      if (exams.length > 0) return exams;
    }
    return loadStoredExams(null);
  } catch {
    return [];
  }
}
