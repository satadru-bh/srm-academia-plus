import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  THEME_LIST,
  THEME_DETAILS,
  DARK_THEMES,
  applyThemeToDOM,
  SessionProvider,
} from '../../context/SessionContext';
import { CommandPaletteModal } from '../../components/modals/CommandPaletteModal';

const GROUP_1_THEMES = ['lavender', 'oat-milk', 'sage-clay', 'sakura'] as const;
const GROUP_2_THEMES = ['espresso', 'nordic', 'forest-ink', 'midnight-plum'] as const;
const NEW_THEMES = [...GROUP_1_THEMES, ...GROUP_2_THEMES] as const;

const REQUIRED_TOKENS = [
  '--color-canvas',
  '--color-bento-card',
  '--color-bento-sub',
  '--color-text-primary',
  '--color-text-secondary',
  '--color-text-tertiary',
  '--color-dock-bg',
  '--color-dock-border',
  '--color-accent',
  '--color-accent-text',
  '--color-accent-sub',
  '--color-selection-bg',
  '--color-selection-text',
  '--color-card-shadow',
  '--color-card-shadow-hover',
] as const;

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function extractThemeBlock(css: string, themeId: string): string | null {
  const escaped = themeId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`\\.theme-${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  return match ? match[1] : null;
}

function readToken(block: string, token: string): string | null {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`${escaped}:\\s*([^;]+);`));
  return match ? match[1].trim() : null;
}

describe('Group 1 & Group 2 themes', () => {
  const originalDocument = (globalThis as { document?: unknown }).document;

  afterEach(() => {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = originalDocument;
    }
  });

  it('registers all Group 1 (light) and Group 2 (dark) themes in SessionContext metadata', () => {
    for (const id of GROUP_1_THEMES) {
      expect(THEME_LIST).toContain(id);
      expect(DARK_THEMES).not.toContain(id);
      expect(THEME_DETAILS[id]).toBeDefined();
      expect(THEME_DETAILS[id].id).toBe(id);
      expect(THEME_DETAILS[id].isDark).toBe(false);
    }

    for (const id of GROUP_2_THEMES) {
      expect(THEME_LIST).toContain(id);
      expect(DARK_THEMES).toContain(id);
      expect(THEME_DETAILS[id]).toBeDefined();
      expect(THEME_DETAILS[id].id).toBe(id);
      expect(THEME_DETAILS[id].isDark).toBe(true);
    }
  });

  it('defines complete CSS variables and WCAG AA contrast for every Group 1 & 2 theme', () => {
    const cssPath = path.resolve(__dirname, '../design-tokens.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    for (const id of NEW_THEMES) {
      const block = extractThemeBlock(css, id);
      expect(block, `Missing .theme-${id} block in design-tokens.css`).not.toBeNull();

      for (const token of REQUIRED_TOKENS) {
        expect(readToken(block!, token), `Missing ${token} in .theme-${id}`).not.toBeNull();
      }

      const card = readToken(block!, '--color-bento-card')!;
      const primary = readToken(block!, '--color-text-primary')!;
      const secondary = readToken(block!, '--color-text-secondary')!;
      const accent = readToken(block!, '--color-accent')!;
      const accentText = readToken(block!, '--color-accent-text')!;

      expect(
        contrastRatio(primary, card),
        `${id} primary text contrast on card (${primary} on ${card})`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(secondary, card),
        `${id} secondary text contrast on card (${secondary} on ${card})`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(accentText, accent),
        `${id} accent text contrast on accent (${accentText} on ${accent})`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('includes surface overrides in design-tokens.css for Group 1 and Group 2 themes', () => {
    const cssPath = path.resolve(__dirname, '../design-tokens.css');
    const css = fs.readFileSync(cssPath, 'utf-8');

    for (const id of GROUP_1_THEMES) {
      expect(css).toContain(`.theme-${id} .bento-card`);
      expect(css).toContain(`.theme-${id} .bg-white`);
      expect(css).toContain(`.theme-${id} .glass-dock`);
    }

    for (const id of GROUP_2_THEMES) {
      expect(css).toContain(`.theme-${id} .bento-card`);
      expect(css).toContain(`.theme-${id} .dark\\:bg-\\[\\#131316\\]`);
      expect(css).toContain(`.theme-${id} .glass-dock`);
    }
  });

  it('toggles .dark and .theme-<id> classes accurately via applyThemeToDOM', () => {
    const classes = new Set<string>();
    const metaAttrs: Record<string, string> = {};
    (globalThis as { document?: unknown }).document = {
      documentElement: {
        classList: {
          add: (c: string) => classes.add(c),
          remove: (c: string) => classes.delete(c),
        },
      },
      querySelector: (sel: string) => {
        if (sel === 'meta[name="theme-color"]') {
          return {
            setAttribute: (k: string, v: string) => {
              metaAttrs[k] = v;
            },
          };
        }
        return null;
      },
    };

    applyThemeToDOM('espresso');
    expect(classes.has('dark')).toBe(true);
    expect(classes.has('theme-espresso')).toBe(true);
    expect(metaAttrs.content).toBe(THEME_DETAILS['espresso'].previewBg);

    applyThemeToDOM('oat-milk');
    expect(classes.has('dark')).toBe(false);
    expect(classes.has('theme-espresso')).toBe(false);
    expect(classes.has('theme-oat-milk')).toBe(true);
    expect(metaAttrs.content).toBe(THEME_DETAILS['oat-milk'].previewBg);
  });

  it('surfaces all Group 1 & 2 themes inside CommandPaletteModal', () => {
    const html = renderToString(
      React.createElement(
        SessionProvider,
        null,
        React.createElement(CommandPaletteModal, {
          isOpen: true,
          onClose: () => {},
        })
      )
    );

    const decodedHtml = html.replace(/&amp;/g, '&').toLowerCase();
    for (const id of NEW_THEMES) {
      const name = THEME_DETAILS[id]?.name;
      expect(name, `Missing THEME_DETAILS name for ${id}`).toBeTruthy();
      expect(decodedHtml).toContain(name.toLowerCase());
    }
  });
});
