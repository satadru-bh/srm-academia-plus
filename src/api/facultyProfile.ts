import { extractFacultySlug, type FacultyProfileDetails } from '../utils/facultyProfileParser';

const SESSION_CACHE_PREFIX = 'srm_faculty_profile_v1:';
const memoryCache = new Map<string, FacultyProfileDetails>();

function readCached(slug: string): FacultyProfileDetails | null {
  const mem = memoryCache.get(slug);
  if (mem) return mem;
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FacultyProfileDetails;
    memoryCache.set(slug, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCached(slug: string, data: FacultyProfileDetails): void {
  memoryCache.set(slug, data);
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${slug}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedFacultyProfile(profileUrl?: string | null): FacultyProfileDetails | null {
  const slug = extractFacultySlug(profileUrl);
  if (!slug) return null;
  return readCached(slug);
}

export async function fetchFacultyProfile(
  profileUrl?: string | null,
  signal?: AbortSignal
): Promise<FacultyProfileDetails | null> {
  const slug = extractFacultySlug(profileUrl);
  if (!slug) return null;

  const cached = readCached(slug);
  if (cached) return cached;

  const res = await fetch(`/api/faculty-profile?slug=${encodeURIComponent(slug)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) return null;
  const payload = (await res.json()) as { ok?: boolean; profile?: FacultyProfileDetails };
  const profile = payload?.profile ?? null;
  if (profile) {
    writeCached(slug, profile);
  }
  return profile;
}
