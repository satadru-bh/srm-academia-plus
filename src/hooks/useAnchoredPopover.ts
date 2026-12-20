import { useState, useEffect, useLayoutEffect, useCallback, type RefObject } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type PopoverSide = 'top' | 'bottom';
export type PopoverAlign = 'start' | 'center' | 'end';

export interface RectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface PopoverLayoutInput {
  anchor: RectLike;
  popoverWidth: number;
  popoverHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  preferredSide: PopoverSide;
  align: PopoverAlign;
  offset?: number;
  margin?: number;
}

export interface PopoverLayoutResult {
  side: PopoverSide;
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  maxWidth: number;
  transformOrigin: string;
}

/**
 * Pure geometry solver for viewport-aware anchored popovers.
 * Automatically flips vertical placement when space is tighter on the preferred side,
 * clamps horizontal position inside safe viewport margins, and caps maxHeight so menus
 * never clip outside the viewport.
 */
export function computeAnchoredPopoverPosition(input: PopoverLayoutInput): PopoverLayoutResult {
  const {
    anchor,
    popoverWidth,
    popoverHeight,
    viewportWidth,
    viewportHeight,
    preferredSide,
    align,
    offset = 10,
    margin = 12,
  } = input;

  const safeMargin = Math.max(8, margin);
  const maxWidth = Math.max(160, viewportWidth - safeMargin * 2);
  const effectiveWidth = Math.min(popoverWidth, maxWidth);

  // Horizontal alignment relative to trigger
  let desiredLeft = anchor.left;
  if (align === 'center') {
    desiredLeft = anchor.left + anchor.width / 2 - effectiveWidth / 2;
  } else if (align === 'end') {
    desiredLeft = anchor.right - effectiveWidth;
  }

  // Clamp strictly inside viewport horizontal safe area
  const maxLeft = Math.max(safeMargin, viewportWidth - safeMargin - effectiveWidth);
  const left = Math.round(Math.min(Math.max(desiredLeft, safeMargin), maxLeft));

  // Vertical space available on each side of the trigger
  const spaceAbove = Math.max(0, anchor.top - offset - safeMargin);
  const spaceBelow = Math.max(0, viewportHeight - anchor.bottom - offset - safeMargin);

  let side: PopoverSide = preferredSide;
  if (preferredSide === 'top' && spaceAbove < popoverHeight && spaceBelow > spaceAbove) {
    side = 'bottom';
  } else if (preferredSide === 'bottom' && spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
    side = 'top';
  }

  const availableVertical = side === 'top' ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(120, Math.floor(availableVertical));

  // Compute transform-origin pointing back toward the anchor center for crisp spring scaling
  const anchorCenterX = anchor.left + anchor.width / 2;
  const originX = Math.max(0, Math.min(effectiveWidth, anchorCenterX - left));
  const originY = side === 'top' ? 'bottom' : 'top';
  const transformOrigin = `${Math.round(originX)}px ${originY}`;

  if (side === 'top') {
    const bottom = Math.round(Math.max(safeMargin, viewportHeight - anchor.top + offset));
    return { side, left, bottom, maxHeight, maxWidth, transformOrigin };
  }

  const top = Math.round(Math.max(safeMargin, anchor.bottom + offset));
  return { side, left, top, maxHeight, maxWidth, transformOrigin };
}

export interface UseAnchoredPopoverOptions {
  isOpen: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  popoverRef: RefObject<HTMLElement | null>;
  preferredSide?: PopoverSide;
  align?: PopoverAlign;
  offset?: number;
  margin?: number;
  /** Initial width estimate before the popover DOM is first measured */
  estimatedWidth?: number;
  /** Initial height estimate before the popover DOM is first measured */
  estimatedHeight?: number;
}

export function useAnchoredPopover({
  isOpen,
  triggerRef,
  popoverRef,
  preferredSide = 'bottom',
  align = 'end',
  offset = 10,
  margin = 12,
  estimatedWidth = 320,
  estimatedHeight = 320,
}: UseAnchoredPopoverOptions): PopoverLayoutResult | null {
  const [position, setPosition] = useState<PopoverLayoutResult | null>(null);

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const anchor = triggerEl.getBoundingClientRect();
    const popEl = popoverRef.current;
    const popoverWidth = popEl ? popEl.offsetWidth || estimatedWidth : estimatedWidth;
    const popoverHeight = popEl ? popEl.scrollHeight || popEl.offsetHeight || estimatedHeight : estimatedHeight;

    setPosition(
      computeAnchoredPopoverPosition({
        anchor,
        popoverWidth,
        popoverHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        preferredSide,
        align,
        offset,
        margin,
      })
    );
  }, [align, estimatedHeight, estimatedWidth, margin, offset, popoverRef, preferredSide, triggerRef]);

  useIsomorphicLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    updatePosition();
    const rafId = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(updatePosition)
      : undefined;

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      if (rafId !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  return position;
}
