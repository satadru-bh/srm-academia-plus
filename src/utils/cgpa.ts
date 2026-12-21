export interface PastSemesterRecord {
  id: string;
  semester: string;
  credits: number;
  sgpa: number;
}

export interface CumulativeGpaResult {
  cgpa: number;
  totalCredits: number;
  pastCredits: number;
  pastGpa: number;
  hasPastSemesters: boolean;
}

export function normalizeCreditValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(20, Math.round(value * 2) / 2));
}

export function normalizeSemesterCredits(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(60, Math.round(value * 2) / 2));
}

export function normalizeSgpaValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(10, Math.round(value * 100) / 100));
}

/**
 * Calculates cumulative GPA combining optional previous semesters and the active semester prediction.
 */
export function calculateCumulativeGpa(
  pastSemesters: PastSemesterRecord[],
  currentSemGpa: number,
  currentSemCredits: number
): CumulativeGpaResult {
  let pastWeighted = 0;
  let pastCredits = 0;

  for (const sem of pastSemesters) {
    const credits = normalizeSemesterCredits(sem.credits);
    const sgpa = normalizeSgpaValue(sem.sgpa);
    if (credits > 0) {
      pastWeighted += credits * sgpa;
      pastCredits += credits;
    }
  }

  const pastGpa = pastCredits > 0 ? Math.round((pastWeighted / pastCredits) * 100) / 100 : 0;
  const safeCurCredits = Math.max(0, currentSemCredits);
  const safeCurGpa = normalizeSgpaValue(currentSemGpa);

  const totalCredits = pastCredits + safeCurCredits;
  const totalWeighted = pastWeighted + safeCurCredits * safeCurGpa;
  const cgpa = totalCredits > 0 ? Math.round((totalWeighted / totalCredits) * 100) / 100 : 0;

  return {
    cgpa,
    totalCredits,
    pastCredits,
    pastGpa,
    hasPastSemesters: pastCredits > 0,
  };
}

export function getCgpaStorageKeys(userKey: string) {
  const safeKey = userKey.trim().toLowerCase() || 'anonymous';
  return {
    pastSemestersKey: `srm_cgpa_past_v1:${safeKey}`,
    creditOverridesKey: `srm_credit_overrides_v1:${safeKey}`,
  };
}

export function loadPastSemesters(storageKey: string): PastSemesterRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PastSemesterRecord =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.semester === 'string' &&
          typeof item.credits === 'number' &&
          typeof item.sgpa === 'number'
      )
      .map((item) => ({
        id: item.id,
        semester: item.semester,
        credits: normalizeSemesterCredits(item.credits),
        sgpa: normalizeSgpaValue(item.sgpa),
      }));
  } catch {
    return [];
  }
}

export function savePastSemesters(storageKey: string, records: PastSemesterRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

export function loadCreditOverrides(storageKey: string): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, number> = {};
    Object.entries(parsed).forEach(([code, value]) => {
      if (typeof value === 'number' && Number.isFinite(value)) {
        clean[code] = normalizeCreditValue(value);
      }
    });
    return clean;
  } catch {
    return {};
  }
}

export function saveCreditOverrides(storageKey: string, overrides: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(overrides).length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(overrides));
    }
  } catch {
    // ignore storage errors
  }
}
