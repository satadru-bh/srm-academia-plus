import { describe, it, expect } from 'vitest';
import { computeAnchoredPopoverPosition } from '../useAnchoredPopover';

describe('computeAnchoredPopoverPosition', () => {
  it('opens above trigger and clamps horizontally to right viewport edge', () => {
    const pos = computeAnchoredPopoverPosition({
      anchor: { top: 720, bottom: 756, left: 1200, right: 1264, width: 64, height: 36 },
      popoverWidth: 320,
      popoverHeight: 340,
      viewportWidth: 1280,
      viewportHeight: 800,
      preferredSide: 'top',
      align: 'center',
      offset: 14,
      margin: 16,
    });

    expect(pos.side).toBe('top');
    // 1280 - 16 - 320 = 944 (clamped instead of overflowing past 1280)
    expect(pos.left).toBe(944);
    expect(pos.bottom).toBe(94); // 800 - 720 + 14
    expect(pos.transformOrigin).toContain('bottom');
  });

  it('clamps horizontally to left viewport edge when trigger is near start', () => {
    const pos = computeAnchoredPopoverPosition({
      anchor: { top: 720, bottom: 756, left: 12, right: 60, width: 48, height: 36 },
      popoverWidth: 320,
      popoverHeight: 280,
      viewportWidth: 1280,
      viewportHeight: 800,
      preferredSide: 'top',
      align: 'center',
      offset: 12,
      margin: 16,
    });

    expect(pos.left).toBe(16);
    expect(pos.side).toBe('top');
  });

  it('flips from top to bottom when insufficient space above and more space below', () => {
    const pos = computeAnchoredPopoverPosition({
      anchor: { top: 40, bottom: 76, left: 500, right: 560, width: 60, height: 36 },
      popoverWidth: 320,
      popoverHeight: 300,
      viewportWidth: 1280,
      viewportHeight: 800,
      preferredSide: 'top',
      align: 'center',
      offset: 12,
      margin: 16,
    });

    expect(pos.side).toBe('bottom');
    expect(pos.top).toBe(88);
    expect(pos.transformOrigin).toContain('top');
  });

  it('flips from bottom to top when insufficient space below and caps maxHeight', () => {
    const pos = computeAnchoredPopoverPosition({
      anchor: { top: 680, bottom: 716, left: 900, right: 940, width: 40, height: 36 },
      popoverWidth: 384,
      popoverHeight: 360,
      viewportWidth: 1280,
      viewportHeight: 740,
      preferredSide: 'bottom',
      align: 'end',
      offset: 10,
      margin: 12,
    });

    expect(pos.side).toBe('top');
    expect(pos.left).toBe(940 - 384);
    expect(pos.maxHeight).toBe(658); // 680 - 10 - 12
  });

  it('caps maxWidth cleanly on narrow mobile viewports', () => {
    const pos = computeAnchoredPopoverPosition({
      anchor: { top: 16, bottom: 52, left: 310, right: 346, width: 36, height: 36 },
      popoverWidth: 384,
      popoverHeight: 320,
      viewportWidth: 360,
      viewportHeight: 700,
      preferredSide: 'bottom',
      align: 'end',
      offset: 10,
      margin: 12,
    });

    expect(pos.maxWidth).toBe(336); // 360 - 24
    expect(pos.left).toBe(12);
  });
});
