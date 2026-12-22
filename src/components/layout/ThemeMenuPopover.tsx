import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import {
  THEME_LIST,
  THEME_DETAILS,
  type ThemeGroup,
  type ThemeMode,
} from '../../context/SessionContext';

const LUXURY_EASE = [0.22, 1, 0.36, 1] as const;

interface ThemeSwatchSpec {
  canvas: string;
  card: string;
  sub: string;
  ink: string;
  muted: string;
  accent: string;
  border: string;
  radius: string;
  shadow: string;
  pattern?: string;
  patternSize?: string;
}

const SWATCH_SPECS: Record<ThemeMode, ThemeSwatchSpec> = {
  // Dark
  oled: {
    canvas: '#000000',
    card: '#111114',
    sub: '#1A1A1F',
    ink: '#FFFFFF',
    muted: 'rgba(255,255,255,0.28)',
    accent: '#FFFFFF',
    border: '1px solid rgba(255,255,255,0.12)',
    radius: '5px',
    shadow: '0 2px 6px rgba(0,0,0,0.6)',
  },
  batman: {
    canvas: '#050506',
    card: '#141417',
    sub: '#202024',
    ink: '#E4E4E7',
    muted: 'rgba(228,228,231,0.24)',
    accent: '#71717A',
    border: '1px solid rgba(255,255,255,0.10)',
    radius: '5px',
    shadow: '0 2px 6px rgba(0,0,0,0.65)',
  },
  slate: {
    canvas: '#121214',
    card: '#1E1E24',
    sub: '#2A2A32',
    ink: '#F4F4F5',
    muted: 'rgba(244,244,245,0.26)',
    accent: '#E4E4E7',
    border: '1px solid rgba(255,255,255,0.08)',
    radius: '5px',
    shadow: '0 2px 5px rgba(0,0,0,0.45)',
  },
  espresso: {
    canvas: '#140F0C',
    card: '#211914',
    sub: '#30251D',
    ink: '#F5ECE3',
    muted: 'rgba(196,176,157,0.34)',
    accent: '#D4A373',
    border: '1px solid rgba(212,163,115,0.20)',
    radius: '5px',
    shadow: '0 2px 6px rgba(0,0,0,0.55)',
  },
  nordic: {
    canvas: '#0D1422',
    card: '#152136',
    sub: '#1E2F4C',
    ink: '#E6EEF8',
    muted: 'rgba(159,180,207,0.34)',
    accent: '#38BDF8',
    border: '1px solid rgba(56,189,248,0.22)',
    radius: '5px',
    shadow: '0 2px 6px rgba(3,7,18,0.55)',
  },
  'forest-ink': {
    canvas: '#0B130F',
    card: '#13201A',
    sub: '#1D3027',
    ink: '#E8F0EB',
    muted: 'rgba(161,184,170,0.34)',
    accent: '#9AC495',
    border: '1px solid rgba(154,196,149,0.22)',
    radius: '5px',
    shadow: '0 2px 6px rgba(0,0,0,0.55)',
  },
  'midnight-plum': {
    canvas: '#130C16',
    card: '#201526',
    sub: '#2F2038',
    ink: '#F4EAF0',
    muted: 'rgba(196,173,192,0.34)',
    accent: '#E08DA6',
    border: '1px solid rgba(224,141,166,0.22)',
    radius: '5px',
    shadow: '0 2px 6px rgba(6,2,10,0.55)',
  },

  // Light
  light: {
    canvas: '#F4F4F5',
    card: '#FFFFFF',
    sub: '#EBEBEF',
    ink: '#111111',
    muted: 'rgba(17,17,17,0.18)',
    accent: '#111111',
    border: '1px solid rgba(0,0,0,0.06)',
    radius: '5px',
    shadow: '0 2px 6px rgba(0,0,0,0.07)',
  },
  barbie: {
    canvas: '#FCE7F3',
    card: '#FFF5F9',
    sub: '#FBCFE8',
    ink: '#4A042A',
    muted: 'rgba(157,23,77,0.24)',
    accent: '#EC4899',
    border: '1px solid rgba(236,72,153,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(236,72,153,0.14)',
  },
  tropicana: {
    canvas: '#FFEDD5',
    card: '#FFF9F2',
    sub: '#FED7AA',
    ink: '#431407',
    muted: 'rgba(154,52,18,0.24)',
    accent: '#F97316',
    border: '1px solid rgba(249,115,22,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(249,115,22,0.14)',
  },
  matcha: {
    canvas: '#DCFCE7',
    card: '#F4FEF7',
    sub: '#BBF7D0',
    ink: '#052E16',
    muted: 'rgba(22,101,52,0.24)',
    accent: '#16A34A',
    border: '1px solid rgba(22,163,74,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(22,163,74,0.14)',
  },
  'blue-ice': {
    canvas: '#E0F2FE',
    card: '#F4FAFF',
    sub: '#BAE6FD',
    ink: '#082F49',
    muted: 'rgba(7,89,133,0.24)',
    accent: '#0EA5E9',
    border: '1px solid rgba(14,165,233,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(14,165,233,0.14)',
  },
  banana: {
    canvas: '#FEF9C3',
    card: '#FFFEF2',
    sub: '#FEF08A',
    ink: '#422006',
    muted: 'rgba(133,77,14,0.24)',
    accent: '#EAB308',
    border: '1px solid rgba(202,138,4,0.20)',
    radius: '6px',
    shadow: '0 2px 6px rgba(202,138,4,0.14)',
  },
  lavender: {
    canvas: '#F3E8FF',
    card: '#FCF9FF',
    sub: '#E9D5FF',
    ink: '#2E1065',
    muted: 'rgba(107,33,168,0.24)',
    accent: '#7C3AED',
    border: '1px solid rgba(124,58,237,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(124,58,237,0.14)',
  },
  'oat-milk': {
    canvas: '#F2ECE2',
    card: '#FCF9F3',
    sub: '#E7DED0',
    ink: '#2B2118',
    muted: 'rgba(107,84,64,0.25)',
    accent: '#B25634',
    border: '1px solid rgba(107,84,64,0.16)',
    radius: '6px',
    shadow: '0 2px 6px rgba(107,84,64,0.12)',
  },
  'sage-clay': {
    canvas: '#E6EBE3',
    card: '#F7F9F5',
    sub: '#D7DFD2',
    ink: '#1E2B22',
    muted: 'rgba(72,96,80,0.26)',
    accent: '#B05E3E',
    border: '1px solid rgba(72,96,80,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(72,96,80,0.12)',
  },
  sakura: {
    canvas: '#F7ECEF',
    card: '#FFF9FA',
    sub: '#EEDAE0',
    ink: '#381A24',
    muted: 'rgba(122,66,84,0.25)',
    accent: '#BE4B6E',
    border: '1px solid rgba(190,75,110,0.18)',
    radius: '6px',
    shadow: '0 2px 6px rgba(190,75,110,0.12)',
  },

  // Editorial (Group 3)
  'editorial-brutalist': {
    canvas: '#F2ECE0',
    card: '#FFFFFF',
    sub: '#E6DFCE',
    ink: '#0A0A0A',
    muted: 'rgba(10,10,10,0.28)',
    accent: '#2563EB',
    border: '2px solid #0A0A0A',
    radius: '3px',
    shadow: '3px 3px 0 0 #0A0A0A',
  },
  'swiss-grid': {
    canvas: '#E8E8E4',
    card: '#FFFFFF',
    sub: '#DCDCD6',
    ink: '#0A0A0A',
    muted: 'rgba(10,10,10,0.28)',
    accent: '#D93200',
    border: '1.5px solid #0A0A0A',
    radius: '0px',
    shadow: 'none',
  },
  'dark-zine': {
    canvas: '#0C0C0E',
    card: '#161619',
    sub: '#242429',
    ink: '#F4F4F0',
    muted: 'rgba(244,244,240,0.28)',
    accent: '#CCFF00',
    border: '1.5px solid #45454C',
    radius: '3px',
    shadow: '2.5px 2.5px 0 0 #CCFF00',
  },
  broadsheet: {
    canvas: '#F1E9DA',
    card: '#FAF6EE',
    sub: '#E6DCCA',
    ink: '#1B1917',
    muted: 'rgba(27,25,23,0.26)',
    accent: '#7F1D1D',
    border: '1px solid #A89D8A',
    radius: '0px',
    shadow: 'inset 0 2.5px 0 0 #1B1917',
  },

  // Tactile (Group 4)
  blueprint: {
    canvas: '#09215E',
    card: '#103282',
    sub: '#1941A0',
    ink: '#F0F6FF',
    muted: 'rgba(181,206,245,0.36)',
    accent: '#38BDF8',
    border: '1px solid rgba(219,234,254,0.52)',
    radius: '1px',
    shadow: 'none',
    pattern:
      'linear-gradient(to right, rgba(219,234,254,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(219,234,254,0.16) 1px, transparent 1px)',
    patternSize: '8px 8px',
  },
  'graph-paper': {
    canvas: '#F7F3E6',
    card: '#FFFFFF',
    sub: '#FEF08A',
    ink: '#1E3A8A',
    muted: 'rgba(37,99,235,0.28)',
    accent: '#1D4ED8',
    border: '1.25px solid #2563EB',
    radius: '3px',
    shadow: 'inset 2.5px 0 0 0 #E11D48',
    pattern:
      'linear-gradient(to right, rgba(59,130,246,0.20) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.20) 1px, transparent 1px)',
    patternSize: '7px 7px',
  },
  risograph: {
    canvas: '#FAF3E6',
    card: '#FFFDF8',
    sub: '#FCE7F3',
    ink: '#1B2056',
    muted: 'rgba(27,32,86,0.28)',
    accent: '#C82274',
    border: '1.5px solid #1B2056',
    radius: '4px',
    shadow: '3px 3px 0 0 rgba(230,59,140,0.48)',
  },
  'amber-crt': {
    canvas: '#0B0906',
    card: '#16120C',
    sub: '#241D14',
    ink: '#FDE6B8',
    muted: 'rgba(245,158,11,0.36)',
    accent: '#F59E0B',
    border: '1px solid rgba(245,158,11,0.58)',
    radius: '1px',
    shadow: 'inset 0 0 10px rgba(245,158,11,0.16)',
    pattern:
      'repeating-linear-gradient(to bottom, transparent, transparent 2px, rgba(255,180,0,0.10) 2px, rgba(255,180,0,0.10) 3px)',
    patternSize: '100% 3px',
  },
  'e-ink': {
    canvas: '#DCD8CE',
    card: '#EAE6DC',
    sub: '#D4CFC3',
    ink: '#181818',
    muted: 'rgba(24,24,24,0.32)',
    accent: '#181818',
    border: '1.5px solid #1C1C1C',
    radius: '2px',
    shadow: 'none',
    pattern: 'radial-gradient(rgba(24,24,24,0.12) 0.7px, transparent 0.7px)',
    patternSize: '4px 4px',
  },
};

const GROUPS: { key: ThemeGroup; label: string }[] = [
  { key: 'editorial', label: 'editorial' },
  { key: 'tactile', label: 'tactile' },
  { key: 'light', label: 'light' },
  { key: 'dark', label: 'dark' },
];

export interface ThemeMenuContentProps {
  activeTheme: ThemeMode;
  onSelectTheme: (theme: ThemeMode, originEl?: HTMLElement | null) => void;
}

export const ThemeMenuContent: React.FC<ThemeMenuContentProps> = ({
  activeTheme,
  onSelectTheme,
}) => {
  const renderGroup = (key: ThemeGroup, label: string) => {
    const ids = THEME_LIST.filter((id) => THEME_DETAILS[id].group === key);
    if (ids.length === 0) return null;

    return (
      <div key={key} className="space-y-1.5">
        <div className="px-1 text-[10px] font-semibold lowercase tracking-tight text-[#71717A] dark:text-[#A1A1AA] flex items-center justify-between">
          <span>{label}</span>
          <span className="tabular-nums opacity-60">{ids.length}</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {ids.map((id) => {
            const info = THEME_DETAILS[id];
            const swatch = SWATCH_SPECS[id];
            const isSelected = activeTheme === id;

            return (
              <motion.button
                key={id}
                type="button"
                data-theme-option={id}
                aria-pressed={isSelected}
                title={info.desc}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.14, ease: LUXURY_EASE }}
                onClick={(e) => onSelectTheme(id, e.currentTarget)}
                className="group flex flex-col gap-1 text-left cursor-pointer focus:outline-none min-w-0"
              >
                {/* Miniature UI Card Preview */}
                <div
                  data-theme-swatch={id}
                  className="relative w-full h-[46px] rounded-[8px] p-1.5 flex items-stretch gap-1 overflow-hidden transition-transform duration-150 group-hover:-translate-y-[1px]"
                  style={{
                    backgroundColor: swatch.canvas,
                    backgroundImage: swatch.pattern,
                    backgroundSize: swatch.patternSize,
                    boxShadow: isSelected
                      ? '0 0 0 2px var(--color-accent), inset 0 0 0 1px rgba(128,128,128,0.18)'
                      : info.isDark
                        ? 'inset 0 0 0 1px rgba(255,255,255,0.12)'
                        : 'inset 0 0 0 1px rgba(0,0,0,0.09)',
                  }}
                >
                  {/* Primary mini bento card */}
                  <div
                    className="flex-1 flex flex-col justify-between p-[5px] min-w-0"
                    style={{
                      backgroundColor: swatch.card,
                      border: swatch.border,
                      borderRadius: swatch.radius,
                      boxShadow: swatch.shadow,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="h-[3.5px] w-[58%] rounded-full"
                        style={{ backgroundColor: swatch.ink }}
                      />
                      <span
                        className="w-[5px] h-[5px] rounded-full shrink-0"
                        style={{ backgroundColor: swatch.accent }}
                      />
                    </div>
                    <div className="space-y-[2.5px]">
                      <span
                        className="block h-[2.5px] w-[82%] rounded-full"
                        style={{ backgroundColor: swatch.muted }}
                      />
                      <span
                        className="block h-[3.5px] w-[42%] rounded-full"
                        style={{ backgroundColor: swatch.accent }}
                      />
                    </div>
                  </div>

                  {/* Secondary mini column card */}
                  <div
                    className="w-[22%] shrink-0"
                    style={{
                      backgroundColor: swatch.sub,
                      border: swatch.border,
                      borderRadius: swatch.radius,
                    }}
                  />

                  {/* Active corner check badge */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center shadow-sm"
                      style={{
                        backgroundColor: 'var(--color-accent)',
                        color: 'var(--color-accent-text)',
                      }}
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </div>

                {/* Label */}
                <span
                  className={`px-0.5 text-[10.5px] lowercase truncate leading-tight transition-colors ${
                    isSelected
                      ? 'font-bold text-[#111111] dark:text-[#FAFAFA]'
                      : 'font-medium text-[#71717A] dark:text-[#A1A1AA] group-hover:text-[#111111] dark:group-hover:text-[#FAFAFA]'
                  }`}
                >
                  {info.name}
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      <div className="px-1 pt-0.5 flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold lowercase tracking-tight text-[#111111] dark:text-[#FAFAFA]">
          themes
        </span>
        <span className="text-[10px] lowercase truncate text-[#71717A] dark:text-[#A1A1AA]">
          {THEME_DETAILS[activeTheme]?.name ?? activeTheme}
        </span>
      </div>

      {GROUPS.map((group, idx) => (
        <div
          key={group.key}
          className={idx > 0 ? 'pt-2.5 border-t border-black/[0.06] dark:border-white/[0.06]' : undefined}
        >
          {renderGroup(group.key, group.label)}
        </div>
      ))}
    </div>
  );
};
