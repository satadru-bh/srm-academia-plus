import { useEffect, useRef, useCallback } from 'react';

export interface SectionOffset {
  id: string;
  top: number;
  bottom: number;
}

export interface ResolveActiveSectionOptions {
  scrollY: number;
  innerHeight: number;
  scrollHeight: number;
  activationLine: number;
}

/**
 * Determines which section is currently active based on viewport-relative
 * positions, clamping cleanly to the first section at the top and the last
 * section at the bottom (even when the last section is shorter than the viewport).
 */
export function resolveActiveSection(
  sections: SectionOffset[],
  options: ResolveActiveSectionOptions
): string | null {
  if (sections.length === 0) return null;

  if (options.scrollY <= 12) {
    return sections[0].id;
  }

  if (options.scrollY + options.innerHeight >= options.scrollHeight - 20) {
    return sections[sections.length - 1].id;
  }

  let current = sections[0].id;
  for (const section of sections) {
    if (section.top <= options.activationLine) {
      current = section.id;
    } else {
      break;
    }
  }
  return current;
}

interface UseScrollSpyOptions<T extends string> {
  sectionIds: readonly T[];
  activeId: T;
  onActiveChange: (id: T) => void;
  enabled?: boolean;
  /** Prefix used for DOM section element IDs (default: "section-") */
  idPrefix?: string;
}

/**
 * Tracks which ordered section is currently visible in the viewport as the user
 * scrolls, and provides `lockToSection` so programmatic smooth scrolls glide the
 * navbar pill directly to the destination without flickering through intermediate tabs.
 */
export function useScrollSpy<T extends string>({
  sectionIds,
  activeId,
  onActiveChange,
  enabled = true,
  idPrefix = 'section-',
}: UseScrollSpyOptions<T>) {
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  const onActiveChangeRef = useRef(onActiveChange);
  onActiveChangeRef.current = onActiveChange;

  const lockRef = useRef<{ id: T; until: number } | null>(null);
  const lockTimerRef = useRef<number | null>(null);

  const clearLock = useCallback(() => {
    lockRef.current = null;
    if (lockTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  }, []);

  const lockToSection = useCallback(
    (id: T, durationMs: number = 1500) => {
      if (typeof window === 'undefined') return;
      clearLock();
      lockRef.current = { id, until: Date.now() + durationMs };
      lockTimerRef.current = window.setTimeout(() => {
        lockRef.current = null;
        lockTimerRef.current = null;
      }, durationMs);
    },
    [clearLock]
  );

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let rafId: number | null = null;

    const computeActive = () => {
      rafId = null;

      if (lockRef.current && Date.now() < lockRef.current.until) {
        return;
      }
      if (lockRef.current) {
        lockRef.current = null;
      }

      const offsets: SectionOffset[] = [];
      for (const id of sectionIds) {
        const el = document.getElementById(`${idPrefix}${id}`);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        offsets.push({ id, top: rect.top, bottom: rect.bottom });
      }

      const header = document.querySelector('header');
      const headerHeight = header ? header.getBoundingClientRect().height : 60;
      const activationLine = headerHeight + Math.min(180, Math.round(window.innerHeight * 0.24));

      const nextId = resolveActiveSection(offsets, {
        scrollY: window.scrollY || window.pageYOffset || 0,
        innerHeight: window.innerHeight,
        scrollHeight: document.documentElement.scrollHeight,
        activationLine,
      }) as T | null;

      if (nextId && nextId !== activeIdRef.current) {
        onActiveChangeRef.current(nextId);
      }
    };

    const scheduleCompute = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(computeActive);
    };

    const handleScrollEnd = () => {
      if (lockRef.current) {
        clearLock();
      }
      scheduleCompute();
    };

    const handleUserInterrupt = () => {
      if (lockRef.current) {
        clearLock();
      }
    };

    const handleKeyInterrupt = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageDown' ||
        e.key === 'PageUp' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === ' '
      ) {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('input, textarea, select, [contenteditable="true"]')) {
          return;
        }
        handleUserInterrupt();
      }
    };

    // Initial sync on mount
    scheduleCompute();

    window.addEventListener('scroll', scheduleCompute, { passive: true });
    window.addEventListener('resize', scheduleCompute, { passive: true });
    window.addEventListener('wheel', handleUserInterrupt, { passive: true });
    window.addEventListener('touchstart', handleUserInterrupt, { passive: true });
    window.addEventListener('keydown', handleKeyInterrupt, { passive: true });
    document.addEventListener('scrollend', handleScrollEnd);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      clearLock();
      window.removeEventListener('scroll', scheduleCompute);
      window.removeEventListener('resize', scheduleCompute);
      window.removeEventListener('wheel', handleUserInterrupt);
      window.removeEventListener('touchstart', handleUserInterrupt);
      window.removeEventListener('keydown', handleKeyInterrupt);
      document.removeEventListener('scrollend', handleScrollEnd);
    };
  }, [enabled, sectionIds, idPrefix, clearLock]);

  return { lockToSection, clearLock };
}
