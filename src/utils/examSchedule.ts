import { AttendanceItem, ExamTimetableItem, TimetableResponse } from '../api/types';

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

export const EXAM_VENUE_NOTES_KEY = 'academia_plus_exam_venue_notes_v1';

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
    .filter((p) => p.length > 0 && p !== 'NA' && p !== 'TBD');
  return Array.from(new Set(parts));
}

function getDayOfWeekName(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return 'TBD';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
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
 * Computes human-readable countdown label for an exam date relative to todayDateStr (YYYY-MM-DD).
 */
export function getExamCountdown(examDate: string, todayDateStr: string): ExamCountdown {
  const examMs = parseLocalDateMs(examDate);
  const todayMs = parseLocalDateMs(todayDateStr);

  if (examMs === null || todayMs === null) {
    return { label: 'tbd', daysRemaining: 999, isPast: false, isToday: false };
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
 * Matches exams to a student's enrolled courses using courseCode first, then slot tokens (A-G).
 */
export function matchExamsToEnrolled(
  exams: ExamTimetableItem[],
  attendance: AttendanceItem[] = [],
  timetable: TimetableResponse | null = null
): Array<{ exam: ExamTimetableItem; isEnrolled: boolean; matchedBy?: 'code' | 'slot'; matchedCourseCode?: string }> {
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

function splitCsvLine(line: string): string[] {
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
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeSession(raw: string | undefined): 'FN' | 'AN' {
  const s = (raw || '').trim().toUpperCase();
  if (s.startsWith('FN') || s.includes('10:') || s.includes('FORE') || s.includes('AM')) {
    return 'FN';
  }
  return 'AN';
}

function normalizeExamType(raw: string | undefined): 'Theory' | 'Practical' | 'Online' {
  const t = (raw || '').trim().toLowerCase();
  if (t.includes('prac') || t.includes('lab')) return 'Practical';
  if (t.includes('online')) return 'Online';
  return 'Theory';
}

function normalizeDateInput(raw: string | undefined): string {
  const s = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Support DD-MM-YYYY or DD/MM/YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

/**
 * Parses either JSON array or CSV text into ExamTimetableItem[] plus extracted seat/venue hints.
 */
export function parseExamImportText(rawText: string): ExamImportResult & {
  venueNotes: Record<string, ExamVenueNote>;
} {
  const trimmed = (rawText || '').trim();
  const warnings: string[] = [];
  const exams: ExamTimetableItem[] = [];
  const venueNotes: Record<string, ExamVenueNote> = {};

  if (!trimmed) {
    return { exams, warnings: ['paste json or csv content before importing.'], venueNotes };
  }

  // Try JSON first when input starts with '[' or '{'
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.exams)
          ? parsed.exams
          : null;

      if (!list) {
        return { exams, warnings: ['json must be an array of exams or an object with an "exams" array.'], venueNotes };
      }

      list.forEach((row: Record<string, unknown>, idx: number) => {
        const courseCode = String(row.courseCode ?? row.code ?? '').trim().toUpperCase();
        const courseTitle = String(row.courseTitle ?? row.title ?? row.course ?? courseCode).trim();
        const examDate = normalizeDateInput(String(row.examDate ?? row.date ?? ''));
        if (!courseCode || !examDate) {
          warnings.push(`row ${idx + 1} skipped (missing courseCode or examDate).`);
          return;
        }
        const session = normalizeSession(String(row.session ?? 'AN'));
        const timeRange = String(
          row.timeRange ?? (session === 'FN' ? '10:00 AM – 01:00 PM' : '02:00 PM – 05:00 PM')
        ).trim();
        const venue = String(row.venue ?? row.hall ?? row.room ?? '').trim();
        const seat = String(row.seat ?? row.seatNo ?? '').trim();

        exams.push({
          courseCode,
          courseTitle: courseTitle || courseCode,
          slot: String(row.slot ?? '-').trim().toUpperCase() || '-',
          semester: String(row.semester ?? ''),
          examDate,
          dayOfWeek: String(row.dayOfWeek ?? getDayOfWeekName(examDate)),
          session,
          timeRange,
          venue: venue || undefined,
          examType: normalizeExamType(String(row.examType ?? row.type ?? 'Theory')),
        });

        if (venue || seat) {
          venueNotes[courseCode] = { venue: venue || undefined, seat: seat || undefined };
        }
      });

      return { exams, warnings, venueNotes };
    } catch {
      return { exams, warnings: ['invalid json syntax. check brackets, quotes, and commas.'], venueNotes };
    }
  }

  // Fallback: CSV parsing
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { exams, warnings: ['no rows found in csv input.'], venueNotes };
  }

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes('code') ||
      c.includes('course') ||
      c.includes('date') ||
      c.includes('slot') ||
      c.includes('venue')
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
    const cells = splitCsvLine(line);
    const courseCode = findCol(cells, ['coursecode', 'code', 'subjectcode'], 0).trim().toUpperCase();
    const courseTitle = findCol(cells, ['coursetitle', 'title', 'course', 'subject'], 1).trim();
    const slot = findCol(cells, ['slot'], 2).trim().toUpperCase() || '-';
    const examDate = normalizeDateInput(findCol(cells, ['examdate', 'date'], 3));
    const session = normalizeSession(findCol(cells, ['session', 'time'], 4));
    const venue = findCol(cells, ['venue', 'hall', 'room'], 5).trim();
    const seat = findCol(cells, ['seat', 'seatno', 'seatnumber'], 6).trim();
    const examType = normalizeExamType(findCol(cells, ['examtype', 'type']));

    if (!courseCode || !examDate) {
      warnings.push(`line ${idx + (hasHeader ? 2 : 1)} skipped (missing code or date).`);
      return;
    }

    exams.push({
      courseCode,
      courseTitle: courseTitle || courseCode,
      slot,
      semester: '',
      examDate,
      dayOfWeek: getDayOfWeekName(examDate),
      session,
      timeRange: session === 'FN' ? '10:00 AM – 01:00 PM' : '02:00 PM – 05:00 PM',
      venue: venue || undefined,
      examType,
    });

    if (venue || seat) {
      venueNotes[courseCode] = { venue: venue || undefined, seat: seat || undefined };
    }
  });

  if (exams.length === 0 && warnings.length === 0) {
    warnings.push('no valid exams could be parsed from the input.');
  }

  return { exams, warnings, venueNotes };
}

export function loadExamVenueNotes(): Record<string, ExamVenueNote> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(EXAM_VENUE_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, ExamVenueNote>;
  } catch {
    return {};
  }
}

export function saveExamVenueNotes(notes: Record<string, ExamVenueNote>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EXAM_VENUE_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage errors
  }
}
