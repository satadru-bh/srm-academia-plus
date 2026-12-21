import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { CalendarBentoView } from '../CalendarBentoView';

vi.mock('../../../context/SessionContext', () => ({
  useSession: () => ({
    timetable: null,
    todayDateStr: '2027-01-10',
  }),
}));

describe('CalendarBentoView day-type shading', () => {
  it('applies subtle diagonal-line shading classes by day type and renders matching legend swatches', () => {
    const html = renderToString(React.createElement(CalendarBentoView));

    // Hatched cell classes for Even 2026-27 January
    expect(html).toContain('calendar-cell-holiday');
    expect(html).toContain('calendar-cell-milestone');
    expect(html).toContain('calendar-cell-off');

    // Legend swatches match the cell shading classes
    expect(html).toContain('calendar-swatch calendar-cell-exam');
    expect(html).toContain('calendar-swatch calendar-cell-holiday');
    expect(html).toContain('calendar-swatch calendar-cell-milestone');
    expect(html).toContain('calendar-swatch calendar-cell-cultural');
    expect(html).toContain('calendar-swatch calendar-cell-off');
    expect(html).toContain('weekend / off');
  });

  it('shows milestone indicator dot (indigo) instead of holiday dot (rose) on non-working Enrolment Day (Jan 6)', () => {
    const html = renderToString(React.createElement(CalendarBentoView));

    // Locate button for day 6 (Enrolment Day - non-working milestone)
    const day6Match = html.match(/<button[^>]*calendar-cell-milestone[^>]*>[\s\S]*?>6<[\s\S]*?<\/button>/);
    expect(day6Match).not.toBeNull();
    expect(day6Match![0]).toContain('bg-indigo-400');
    expect(day6Match![0]).not.toContain('bg-rose-400');
  });
});
