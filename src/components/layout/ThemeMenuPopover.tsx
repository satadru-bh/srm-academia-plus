import React from 'react';
import { motion } from 'framer-motion';
import { Check, RotateCw } from 'lucide-react';
import { THEME_LIST, THEME_DETAILS, type ThemeMode } from '../../context/SessionContext';

const LUXURY_EASE = [0.22, 1, 0.36, 1] as const;

export interface ThemeMenuContentProps {
  activeTheme: ThemeMode;
  onSelectTheme: (theme: ThemeMode, originEl?: HTMLElement | null) => void;
  onCycleTheme: (originEl?: HTMLElement | null) => void;
}

export const ThemeMenuContent: React.FC<ThemeMenuContentProps> = ({
  activeTheme,
  onSelectTheme,
  onCycleTheme,
}) => {
  const darkThemes = THEME_LIST.filter((id) => THEME_DETAILS[id].isDark);
  const lightThemes = THEME_LIST.filter((id) => !THEME_DETAILS[id].isDark);

  const renderGroup = (label: string, ids: ThemeMode[]) => (
    <div>
      <div className="px-2 pb-1.5 text-[10px] font-semibold lowercase tracking-tight text-[#71717A] dark:text-[#A1A1AA] flex items-center justify-between">
        <span>{label}</span>
        <span className="tabular-nums opacity-70">{ids.length}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {ids.map((id) => {
          const info = THEME_DETAILS[id];
          const isSelected = activeTheme === id;
          return (
            <motion.button
              key={id}
              type="button"
              data-theme-option={id}
              aria-pressed={isSelected}
              title={info.desc}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.14, ease: LUXURY_EASE }}
              onClick={(e) => onSelectTheme(id, e.currentTarget)}
              style={
                isSelected
                  ? {
                      backgroundColor: 'var(--color-accent)',
                      color: 'var(--color-accent-text)',
                    }
                  : undefined
              }
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer min-w-0 ${
                isSelected
                  ? 'dock-item-selected font-semibold shadow-sm'
                  : 'hover:bg-black/5 dark:hover:bg-white/5 text-[#111111] dark:text-[#FAFAFA]'
              }`}
            >
              <span
                aria-hidden="true"
                className="w-[18px] h-[18px] rounded-full shrink-0 flex items-center justify-center border shadow-xs"
                style={{
                  backgroundColor: info.previewBg,
                  borderColor: info.isDark ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.16)',
                }}
              >
                <span
                  className="w-[7px] h-[7px] rounded-full"
                  style={{ backgroundColor: info.accent }}
                />
              </span>
              <span className="text-[11px] font-medium lowercase truncate flex-1 leading-tight">
                {info.name}
              </span>
              {isSelected && (
                <Check className="w-3 h-3 shrink-0 opacity-90" strokeWidth={2.5} />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="px-2 pt-0.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold lowercase tracking-tight text-[#111111] dark:text-[#FAFAFA]">
            themes
          </div>
          <div className="text-[10px] lowercase truncate text-[#71717A] dark:text-[#A1A1AA]">
            {THEME_DETAILS[activeTheme]?.name ?? activeTheme}
          </div>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          transition={{ duration: 0.14, ease: LUXURY_EASE }}
          onClick={(e) => onCycleTheme(e.currentTarget)}
          title="cycle to next theme"
          aria-label="cycle to next theme"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold lowercase bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[#111111] dark:text-[#FAFAFA] transition-colors cursor-pointer shrink-0"
        >
          <RotateCw className="w-3 h-3" strokeWidth={2} />
          <span>cycle</span>
        </motion.button>
      </div>

      {renderGroup('dark', darkThemes)}

      <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
        {renderGroup('light', lightThemes)}
      </div>
    </div>
  );
};
