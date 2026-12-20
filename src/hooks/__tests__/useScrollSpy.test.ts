import { describe, it, expect } from 'vitest';
import { resolveActiveSection } from '../useScrollSpy';

const SECTIONS = [
  { id: 'overview', top: 0, bottom: 900 },
  { id: 'attendance', top: 900, bottom: 1800 },
  { id: 'timetable', top: 1800, bottom: 2600 },
  { id: 'marks', top: 2600, bottom: 3500 },
  { id: 'profile', top: 3500, bottom: 3900 },
];

function shiftSections(scrollY: number) {
  return SECTIONS.map((s) => ({
    id: s.id,
    top: s.top - scrollY,
    bottom: s.bottom - scrollY,
  }));
}

describe('resolveActiveSection', () => {
  it('returns null when there are no sections', () => {
    expect(
      resolveActiveSection([], {
        scrollY: 0,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBeNull();
  });

  it('always highlights the first section near the top of the page', () => {
    expect(
      resolveActiveSection(shiftSections(0), {
        scrollY: 0,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('overview');

    expect(
      resolveActiveSection(shiftSections(10), {
        scrollY: 10,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('overview');
  });

  it('switches active section as each section crosses the activation line', () => {
    expect(
      resolveActiveSection(shiftSections(750), {
        scrollY: 750,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('attendance');

    expect(
      resolveActiveSection(shiftSections(1700), {
        scrollY: 1700,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('timetable');

    expect(
      resolveActiveSection(shiftSections(2460), {
        scrollY: 2460,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('marks');
  });

  it('always highlights the last section at the bottom even if it is short', () => {
    expect(
      resolveActiveSection(shiftSections(3100), {
        scrollY: 3100,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('profile');

    expect(
      resolveActiveSection(shiftSections(3090), {
        scrollY: 3090,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('profile');
  });

  it('tracks backward scrolling accurately', () => {
    expect(
      resolveActiveSection(shiftSections(600), {
        scrollY: 600,
        innerHeight: 800,
        scrollHeight: 3900,
        activationLine: 200,
      })
    ).toBe('overview');
  });
});
