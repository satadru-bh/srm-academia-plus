export interface NotesProgressState {
  bookmarks: string[];
  read: string[];
}

export function getNotesProgressKey(userKey: string): string {
  const safe = userKey.trim().toLowerCase() || 'anonymous';
  return `srm_notes_progress_v1:${safe}`;
}

export function loadNotesProgress(storageKey: string): NotesProgressState {
  if (typeof window === 'undefined') return { bookmarks: [], read: [] };
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { bookmarks: [], read: [] };
    const parsed = JSON.parse(raw);
    return {
      bookmarks: Array.isArray(parsed?.bookmarks)
        ? parsed.bookmarks.filter((x: unknown): x is string => typeof x === 'string')
        : [],
      read: Array.isArray(parsed?.read)
        ? parsed.read.filter((x: unknown): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { bookmarks: [], read: [] };
  }
}

export function saveNotesProgress(storageKey: string, state: NotesProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function toggleProgressItem(list: string[], id: string): string[] {
  if (!id) return list;
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

export function getResourceProgressId(subjectId: string, url: string, name: string): string {
  const normalizedUrl = (url || '').trim();
  if (normalizedUrl) return normalizedUrl;
  return `${subjectId}::${(name || '').trim().toLowerCase()}`;
}
