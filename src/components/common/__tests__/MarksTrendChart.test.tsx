import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MarksTrendChart } from '../MarksTrendChart';

describe('MarksTrendChart', () => {
  it('renders a smooth SVG line and area trend chart with average guide and no vertical bars', () => {
    const html = renderToString(
      React.createElement(MarksTrendChart, {
        marks: [
          { testName: 'FJ-I', score: 9, maxScore: 15.8 },
          { testName: 'FJ-II', score: 10, maxScore: 14.7 },
          { testName: 'FJ-III', score: 7, maxScore: 14.3 },
          { testName: 'LLJ-I', score: 4, maxScore: 7.4 },
          { testName: 'LLJ-II', score: 6, maxScore: 7.7 },
        ],
      })
    ).replace(/<!--.*?-->/g, '');

    expect(html).toContain('aria-label="score trend line chart"');
    expect(html).toContain('<linearGradient');
    expect(html).toContain('<path');
    expect(html).toContain('upward trend');
    expect(html).toContain('avg 61%');
    expect(html).toContain('hi 78%');
    expect(html).toContain('lo 49%');
    expect(html).toContain('fj-i');
    expect(html).toContain('llj-ii');
    // Must not render legacy capsule vertical bar containers
    expect(html).not.toContain('max-w-[32px]');
  });

  it('handles a single test gracefully without errors', () => {
    const html = renderToString(
      React.createElement(MarksTrendChart, {
        marks: [{ testName: 'CT-1', score: 42, maxScore: 50 }],
      })
    ).replace(/<!--.*?-->/g, '');

    expect(html).toContain('steady performance');
    expect(html).toContain('84%');
    expect(html).toContain('ct-1');
  });
});
