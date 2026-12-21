import React, { useState, useEffect, useRef } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { useSession } from '../../context/SessionContext';
import { FloatingDock } from './FloatingDock';
import { Search } from 'lucide-react';
import { CommandPaletteModal } from '../modals/CommandPaletteModal';
import { GpaPredictorModal } from '../modals/GpaPredictorModal';
import { Keycap, useIsMac } from '../common/Keycap';
import { SpringPress } from '../common/motion/SpringPress';
import { WindowScrollResistance } from '../common/motion/ScrollResistance';
import { DevConsole } from '../common/DevConsole';
import { NotificationBell } from '../notifications/NotificationBell';
import { DynamicIslandToast } from '../notifications/DynamicIslandToast';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { activeTab, setActiveTab, user } = useSession();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isGpaPredictorOpen, setIsGpaPredictorOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const isMac = useIsMac();
  const { scrollYProgress } = useScroll();
  const progressScaleX = useSpring(scrollYProgress, {
    stiffness: 320,
    damping: 36,
    restDelta: 0.001,
  });

  // Track subtle header border/shadow depth once scrolled past top
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 12;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="min-h-screen w-full bg-[var(--color-canvas)] text-[var(--color-text-primary)] antialiased">
      {/* Floating Dynamic Island Notification Toast */}
      <DynamicIslandToast />

      {/* Subtle Minimal Top Bar */}
      <header
        className={`sticky top-0 z-40 w-full px-4 sm:px-8 py-3.5 flex items-center justify-between border-b backdrop-blur-md gap-4 transition-[border-color,box-shadow] duration-200 ${
          isScrolled
            ? 'border-black/[0.08] dark:border-white/[0.08] shadow-[0_6px_24px_-12px_rgba(0,0,0,0.12)] dark:shadow-[0_6px_24px_-12px_rgba(0,0,0,0.65)]'
            : 'border-black/[0.04] dark:border-white/[0.04]'
        }`}
        style={{ backgroundColor: 'color-mix(in srgb, var(--color-canvas) 82%, transparent)' }}
      >
        {/* Compositor-only scroll progress hairline */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: progressScaleX, transformOrigin: '0% 50%' }}
          className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[var(--color-accent)] opacity-35 pointer-events-none"
        />
        {/* Left: Clean Brand Logo and Name */}
        <div className="flex items-center space-x-3 shrink-0">
          <img
            src="/logo.png"
            alt="academia plus"
            className="w-7 h-7 rounded-xl object-contain shadow-xs shrink-0 select-none"
            loading="eager"
          />
          <span className="font-bold tracking-tight text-sm lowercase text-[#111111] dark:text-[#FAFAFA] whitespace-nowrap">
            academia plus
          </span>
        </div>

        {/* Right Side: Notification Bell & Expanded search bar */}
        <div className="flex items-center space-x-2 sm:space-x-3 ml-auto flex-1 justify-end max-w-xs sm:max-w-sm">
          {/* Notification Bell */}
          {user && <NotificationBell />}

          {/* Command Palette Trigger Button (Ctrl + K / Cmd + K) */}
          <SpringPress
            ref={searchTriggerRef}
            onClick={() => setIsCommandPaletteOpen(true)}
            scaleHover={1.02}
            scaleTap={0.97}
            className={`w-full max-w-[210px] sm:max-w-[240px] flex items-center justify-between px-3 py-1.5 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-[#71717A] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#FAFAFA] transition-[background-color,color,opacity] duration-200 border border-black/[0.04] dark:border-white/[0.04] cursor-pointer group shadow-2xs ${
              isCommandPaletteOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
            title={`Search courses, views & actions (${isMac ? '⌘K' : 'Ctrl+K'})`}
            aria-expanded={isCommandPaletteOpen}
          >
            <div className="flex items-center space-x-2 min-w-0">
              <Search className="w-3.5 h-3.5 shrink-0 group-hover:text-[#111111] dark:group-hover:text-[#FAFAFA] transition-colors" />
              <span className="text-xs lowercase truncate">search...</span>
            </div>
            <div className="hidden sm:inline-flex items-center space-x-1 pl-1 shrink-0">
              {isMac ? (
                <>
                  <Keycap size="sm">⌘</Keycap>
                  <Keycap size="sm">K</Keycap>
                </>
              ) : (
                <>
                  <Keycap size="sm">Ctrl</Keycap>
                  <Keycap size="sm">K</Keycap>
                </>
              )}
            </div>
          </SpringPress>
        </div>
      </header>

      {/* Main Page Content with Physical Spring Resistance at Limits */}
      <main className="w-full pb-32 sm:pb-28">
        <WindowScrollResistance>
          {children}
        </WindowScrollResistance>
      </main>

      {/* Floating Bottom Glass Pill Dock */}
      {user && (
        <FloatingDock activeTab={activeTab} setActiveTab={setActiveTab} />
      )}

      {/* Global Command Palette (Ctrl+K) - kept mounted so reverse morph exit plays smoothly */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        anchorRef={searchTriggerRef}
        onClose={() => setIsCommandPaletteOpen(false)}
        onOpenGpaPredictor={() => {
          setIsCommandPaletteOpen(false);
          setIsGpaPredictorOpen(true);
        }}
      />

      {/* Global GPA Predictor Modal (kept mounted so AnimatePresence exit plays cleanly) */}
      <GpaPredictorModal
        isOpen={isGpaPredictorOpen}
        onClose={() => setIsGpaPredictorOpen(false)}
      />

      {/* Localhost Scenario Dev Console */}
      <DevConsole />
    </div>
  );
};
