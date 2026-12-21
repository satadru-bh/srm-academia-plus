export interface FacultyProfileDetails {
  email?: string;
  phone?: string;
  department?: string;
  school?: string;
  campus?: string;
  experience?: string;
  specialization?: string;
  researchInterest?: string;
  courses?: string[];
}

const HELPLINE_DIGITS = new Set([
  '7026452645',
  '7026472647',
  '4427417000',
  '917026452645',
  '917026472647',
  '914427417000',
]);

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&#038;/g, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8217;/g, '’')
    .replace(/&#8211;/g, '–')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractFacultySlug(profileUrl?: string | null): string | null {
  if (!profileUrl) return null;
  try {
    const parsed = new URL(profileUrl);
    if (!/(^|\.)srmist\.edu\.in$/i.test(parsed.hostname)) return null;
    const match = parsed.pathname.match(/^\/faculty\/([a-z0-9-]+)\/?$/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

export function isValidFacultySlug(slug?: string | null): slug is string {
  return typeof slug === 'string' && /^[a-z0-9-]{2,120}$/i.test(slug);
}

function normalizePhoneCandidate(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return undefined;
  if (HELPLINE_DIGITS.has(digits)) return undefined;
  const last10 = digits.slice(-10);
  if (HELPLINE_DIGITS.has(last10)) return undefined;
  return raw.trim();
}

/**
 * Extracts structured profile details from an official SRMIST faculty HTML page.
 * Strictly scopes parsing to <main> to avoid picking up site-wide header/footer contacts.
 */
export function parseFacultyProfileHtml(html: string): FacultyProfileDetails {
  const result: FacultyProfileDetails = {};
  if (!html) return result;

  const mainMatch = html.match(/<main[\s\S]*?<\/main>/i);
  const main = mainMatch ? mainMatch[0] : '';

  // 1. Parse Elementor hero icon list items inside <main>
  const iconTexts = main
    ? [...main.matchAll(/<span class="elementor-icon-list-text">([\s\S]*?)<\/span>/gi)]
        .map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ')))
        .filter(Boolean)
    : [];

  for (const item of iconTexts) {
    if (!result.email && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(item)) {
      result.email = item.toLowerCase();
      continue;
    }
    if (!result.phone && /^[\d+\s()-]{10,18}$/.test(item)) {
      const normalized = normalizePhoneCandidate(item);
      if (normalized) {
        result.phone = normalized;
        continue;
      }
    }
  }

  // Fallback for specialization (usually 2nd item after designation when not email/phone)
  if (iconTexts.length >= 2) {
    const second = iconTexts[1];
    if (
      !/@/.test(second) &&
      !/^[\d+\s()-]{8,}$/.test(second) &&
      second.length > 2 &&
      second.length < 180
    ) {
      result.specialization = second;
    }
  }

  // 2. Fallback email inside <main>, then <meta name="author">
  if (!result.email && main) {
    const emailInMain = main.match(/[a-z0-9._%+-]+@srmist\.edu\.in/i);
    if (emailInMain) result.email = emailInMain[0].toLowerCase();
  }
  if (!result.email) {
    const authorMatch = html.match(/<meta\s+name=["']author["']\s+content=["']([^"']+@srmist\.edu\.in)["']/i);
    if (authorMatch) result.email = authorMatch[1].trim().toLowerCase();
  }

  // 3. Extract labeled sections from clean <main> text lines
  if (main) {
    const rawLines = main
      .replace(/<script[\s\S]*?<\/script>/gi, '\n')
      .replace(/<style[\s\S]*?<\/style>/gi, '\n')
      .replace(/<svg[\s\S]*?<\/svg>/gi, '\n')
      .replace(/<[^>]+>/g, '\n')
      .split('\n')
      .map((l) => decodeHtmlEntities(l))
      .filter((l) => l && l !== ',' && l.length < 240);

    const findIdx = (re: RegExp, from = 0) =>
      rawLines.findIndex((l, i) => i >= from && re.test(l));

    const campusIdx = findIdx(/^CAMPUS\s*:?$/i);
    if (campusIdx !== -1) {
      const stopIdx = findIdx(/^(EXPERIENCE|RESEARCH INTEREST|COURSES|EDUCATION)\s*:?$/i, campusIdx + 1);
      const slice = rawLines.slice(campusIdx + 1, stopIdx !== -1 ? stopIdx : campusIdx + 5);
      if (slice[0]) result.department = slice[0].replace(/,\s*$/, '').trim();
      if (slice[1]) result.school = slice[1].replace(/,\s*$/, '').trim();
      if (slice[2]) result.campus = slice[2].replace(/,\s*$/, '').trim();
    }

    const expIdx = findIdx(/^EXPERIENCE\s*:?$/i);
    if (expIdx !== -1 && rawLines[expIdx + 1] && !/^(RESEARCH|COURSES|EDUCATION)/i.test(rawLines[expIdx + 1])) {
      result.experience = rawLines[expIdx + 1].replace(/\b(years?)\s+\1\b/gi, '$1').trim();
    }

    const resIdx = findIdx(/^RESEARCH INTEREST\s*:?$/i);
    if (resIdx !== -1) {
      const stopIdx = findIdx(/^(COURSES|EDUCATION|PUBLICATIONS)\s*:?$/i, resIdx + 1);
      const slice = rawLines.slice(resIdx + 1, stopIdx !== -1 ? stopIdx : resIdx + 3);
      const text = slice.join(' ').trim();
      if (text && !/^Name of the project:/i.test(text) && text.length <= 260) {
        result.researchInterest = text;
      }
    }

    const coursesIdx = findIdx(/^COURSES\s*:?$/i);
    if (coursesIdx !== -1) {
      const stopIdx = findIdx(/^(EDUCATION|PUBLICATIONS|AWARDS)/i, coursesIdx + 1);
      const slice = rawLines
        .slice(coursesIdx + 1, stopIdx !== -1 ? stopIdx : coursesIdx + 10)
        .filter((l) => l.length > 2 && l.length < 100 && !/^(education|publications)$/i.test(l));
      if (slice.length > 0) {
        result.courses = [...new Set(slice)].slice(0, 8);
      }
    }
  }

  return result;
}
