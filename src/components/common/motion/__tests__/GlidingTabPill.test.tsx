import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import {
  GlidingTabGroup,
  GlidingTabItem,
  FRONT_EDGE_SPRING,
  BACK_EDGE_SPRING,
} from '../GlidingTabPill';
import fs from 'fs';
import path from 'path';

describe('GlidingTabPill', () => {
  it('configures front edge faster than back edge so leading edge moves first and back catches up', () => {
    expect(FRONT_EDGE_SPRING.stiffness).toBeGreaterThan(BACK_EDGE_SPRING.stiffness);
    expect(FRONT_EDGE_SPRING.mass).toBeLessThan(BACK_EDGE_SPRING.mass);
  });

  it('renders gliding pill track and registered tab items with ARIA roles', () => {
    const html = renderToString(
      <GlidingTabGroup
        activeKey="b"
        role="tablist"
        ariaLabel="Sample tabs"
        pillClassName="rounded-full bg-black/10"
      >
        <GlidingTabItem tabKey="a">
          <button role="tab" aria-selected={false}>Alpha</button>
        </GlidingTabItem>
        <GlidingTabItem tabKey="b">
          <button role="tab" aria-selected={true}>Beta</button>
        </GlidingTabItem>
      </GlidingTabGroup>
    );

    expect(html).toContain('data-tab-pill-glide="true"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Alpha');
    expect(html).toContain('Beta');
  });

  it('is integrated across all appropriate navigation and filter tab bars', () => {
    const targets = [
      '../../../layout/FloatingDock.tsx',
      '../../../views/TimetableBentoView.tsx',
      '../../../views/CalendarBentoView.tsx',
      '../../../views/FacultyFinderBentoView.tsx',
      '../../../views/MarksBentoView.tsx',
      '../../../views/NotesBentoView.tsx',
      '../../../modals/GpaPredictorModal.tsx',
    ];
    for (const rel of targets) {
      const src = fs.readFileSync(path.resolve(__dirname, rel), 'utf-8');
      expect(src).toContain('GlidingTabGroup');
      expect(src).toContain('GlidingTabItem');
    }
  });
});
