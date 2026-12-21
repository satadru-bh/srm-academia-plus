import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { CalendarBentoView } from '../CalendarBentoView';

let mockTodayDateStr = '2027-01-10';

vi.mock('../../../context/SessionContext', () => ({
  useSession: () => ({
    timetable: null,
    todayDateStr: mockTodayDateStr,
  }),
}));

describe('CalendarBentoView day-type shading & bounds', () => {
  it('applies subtle diagonal-line shading classes by day type and renders matching legend swatches without cell dots', () => {
    mockTodayDateStr = '2027-01-10';
    const html = renderToString(React.createElement(CalendarBentoView));

    // Hatched cell classes for Even 2026-27 January
    expect(html).toContain('calendar-cell-holiday');
    expect(html).toContain('calendar-cell-milestone');
    expect(html).toContain('calendar-cell-off');

    // No colored dot indicators inside calendar day buttons
    expect(html).not.toContain('bg-amber-400');
    expect(html).not.toContain('bg-rose-400');
    expect(html).not.toContain('bg-indigo-400');
    expect(html).not.toContain('bg-emerald-400');

    // Legend swatches match the cell shading classes
    expect(html).toContain('calendar-swatch calendar-cell-exam');
    expect(html).toContain('calendar-swatch calendar-cell-holiday');
    expect(html).toContain('calendar-swatch calendar-cell-milestone');
    expect(html).toContain('calendar-swatch calendar-cell-cultural');
    expect(html).toContain('calendar-swatch calendar-cell-off');
    expect(html).toContain('weekend / off');
  });

  it('clamps initial view to January 2027 and disables previous month button when today is before planner start', () => {
    mockTodayDateStr = '2026-12-21';
    const html = renderToString(React.createElement(CalendarBentoView)).replace(/<!--.*?-->/g, '');

    expect(html).toContain('january 2027');
    expect(html).toMatch(/disabled=""[^>]*aria-label="previous month"|aria-label="previous month"[^>]*disabled=""/);
    expect(html).toMatch(/aria-label="next month"/);
  });

  it('clamps view to June 2027 and disables next month button when today is after planner end', () => {
    mockTodayDateStr = '2027-08-15';
    const html = renderToString(React.createElement(CalendarBentoView)).replace(/<!--.*?-->/g, '');

    expect(html).toContain('june 2027');
    expect(html).toMatch(/disabled=""[^>]*aria-label="next month"|aria-label="next month"[^>]*disabled=""/);
  });

  it('colors Enrolment Day (Jan 6) as an indigo milestone rather than a rose holiday', () => {
    mockTodayDateStr = '2027-01-10';
    const html = renderToString(React.createElement(CalendarBentoView));

    const day6Match = html.match(/<button[^>]*calendar-cell-milestone[^>]*>[\s\S]*?>6<[\s\S]*?<\/button>/);
    expect(day6Match).not.toBeNull();
    expect(day6Match![0]).toContain('text-indigo-600');
    expect(day6Match![0]).not.toContain('text-rose-600');
  });
});
