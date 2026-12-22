import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { THEME_LIST, THEME_DETAILS } from '../../../context/SessionContext';
import { ThemeMenuContent } from '../ThemeMenuPopover';

describe('ThemeMenuPopover', () => {
  it('renders every theme grouped into dark, light, editorial, and tactile with mini-card swatches and no cycle button', () => {
    const html = renderToString(
      React.createElement(ThemeMenuContent, {
        activeTheme: 'editorial-brutalist',
        onSelectTheme: () => {},
      })
    );

    const decoded = html.replace(/&amp;/g, '&').toLowerCase();
    expect(decoded).toContain('dark');
    expect(decoded).toContain('light');
    expect(decoded).toContain('editorial');
    expect(decoded).toContain('tactile');
    expect(decoded).not.toContain('cycle');
    expect(html).toContain('data-theme-swatch="editorial-brutalist"');

    for (const id of THEME_LIST) {
      const info = THEME_DETAILS[id];
      expect(decoded).toContain(info.name.toLowerCase());
      expect(html).toContain(`data-theme-swatch="${id}"`);
    }
  });

  it('marks the active theme button as pressed', () => {
    const html = renderToString(
      React.createElement(ThemeMenuContent, {
        activeTheme: 'oat-milk',
        onSelectTheme: () => {},
      })
    );

    const pressedMatches = html.match(/aria-pressed="true"/g) ?? [];
    expect(pressedMatches).toHaveLength(1);
    expect(html).toContain('data-theme-option="oat-milk"');
    expect(html).toMatch(/data-theme-option="oat-milk"[^>]*aria-pressed="true"/);
  });

  it('wires the theme menu popover into FloatingDock without a cycle handler', () => {
    const dockPath = path.resolve(__dirname, '../FloatingDock.tsx');
    const src = fs.readFileSync(dockPath, 'utf-8');

    expect(src).toContain('ThemeMenuContent');
    expect(src).toContain('isThemeMenuOpen');
    expect(src).toContain('themeButtonRef');
    expect(src).toContain('themePopoverRef');
    expect(src).toContain('desktopThemePopoverPosition');
    expect(src).toContain('aria-haspopup="menu"');
    expect(src).toContain('aria-expanded={isThemeMenuOpen}');
    expect(src).toContain('setIsThemeMenuOpen(false)');
    expect(src).not.toContain('onCycleTheme');
  });
});
