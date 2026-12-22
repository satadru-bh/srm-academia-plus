import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { CommandPaletteModal, computeSearchMorphTargets } from '../CommandPaletteModal';
import { Keycap } from '../../common/Keycap';
import { SessionProvider } from '../../../context/SessionContext';

describe('Keycap and CommandPaletteModal', () => {
  it('renders realistic tactile keycap with proper styling and glyph', () => {
    const html = renderToString(
      React.createElement(Keycap, { size: 'sm' }, '⌘')
    );
    expect(html).toContain('kbd');
    expect(html).toContain('⌘');
    expect(html).toContain('font-mono');
    expect(html).toContain('border-b');
  });

  it('renders command palette with input, keycaps, actions including sign out and navigation hints when open', () => {
    // Populate a recent action in localStorage to verify "recent actions" rendering
    const recentActionId = 'theme_blue_ice';
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('srm_recent_command_ids', JSON.stringify([recentActionId]));
    }

    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(CommandPaletteModal, {
          isOpen: true,
          onClose: () => {}
        })
      )
    );

    expect(html).toContain('search subjects');
    expect(html).toContain('esc');
    expect(html).toContain('faculty finder');
    expect(html).not.toContain('campusweb');
    // Ensure "recent actions" header has NO clock icon (Clock icon was removed)
    expect(html).not.toContain('lucide-clock');
    // Ensure selected item contrast helper is present
    expect(html).toContain('palette-icon-box');
  });

  it('renders null when isOpen is false', () => {
    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(CommandPaletteModal, {
          isOpen: false,
          onClose: () => {}
        })
      )
    );

    expect(html).not.toContain('search subjects');
  });

  it('computes seamless morph origin and target coordinates for desktop and mobile', () => {
    const desktopAnchor = { top: 14, left: 1008, width: 240, height: 32 };
    const desktop = computeSearchMorphTargets(desktopAnchor, 1280, 800);
    expect(desktop.origin).toEqual({
      top: 14,
      left: 1008,
      width: 240,
      height: 32,
      borderRadius: 12,
    });
    expect(desktop.target.width).toBe(640);
    expect(desktop.target.left).toBe(320);
    expect(desktop.target.top).toBe(14);
    expect(desktop.target.borderRadius).toBe(22);

    const mobileAnchor = { top: 14, left: 196, width: 178, height: 32 };
    const mobile = computeSearchMorphTargets(mobileAnchor, 390, 844);
    expect(mobile.origin.left).toBe(196);
    expect(mobile.target.left).toBe(12);
    expect(mobile.target.width).toBe(366);
    expect(mobile.target.top).toBe(14);
    expect(mobile.target.borderRadius).toBe(22);
  });

  it('uses compositor-friendly transform and opacity animation without clip-path on mobile', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const src = fs.readFileSync(path.resolve(__dirname, '../CommandPaletteModal.tsx'), 'utf-8');
    expect(src).toContain('isMobileViewport');
    expect(src).toContain('transformOrigin');
    expect(src).toContain("willChange: isMobileViewport ? 'transform, opacity' : 'transform, clip-path, opacity'");
    expect(src).toContain('overscroll-contain');
  });

  it('exposes themeable semantic classes and CSS hooks for editorial & tactile themes', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const modalSrc = fs.readFileSync(path.resolve(__dirname, '../CommandPaletteModal.tsx'), 'utf-8');
    const globalsCss = fs.readFileSync(path.resolve(__dirname, '../../../styles/globals.css'), 'utf-8');

    expect(modalSrc).toContain('command-palette-shadow');
    expect(modalSrc).toContain('command-palette-sheet');
    expect(modalSrc).toContain('command-palette-header');
    expect(modalSrc).toContain('command-palette-input');
    expect(modalSrc).toContain('command-palette-fade');
    expect(modalSrc).toContain('command-palette-footer');
    expect(modalSrc).toContain('command-palette-row');
    expect(modalSrc).toContain('var(--color-bento-card)');

    expect(globalsCss).toContain('.command-palette-sheet');
    expect(globalsCss).toContain('.command-palette-shadow');
    expect(globalsCss).toContain('.command-palette-input');
    expect(globalsCss).toContain('.command-palette-footer');
    expect(globalsCss).toContain('.command-palette-row');
  });
});
