import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Navigation Motion & Tactile Interactions', () => {
  const floatingDockPath = path.resolve(__dirname, '../FloatingDock.tsx');
  const appLayoutPath = path.resolve(__dirname, '../AppLayout.tsx');
  const bentoCardPath = path.resolve(__dirname, '../../common/motion/InteractiveBentoCard.tsx');
  const animatedNumberPath = path.resolve(__dirname, '../../common/motion/AnimatedNumber.tsx');

  const floatingDockContent = fs.readFileSync(floatingDockPath, 'utf-8');
  const appLayoutContent = fs.readFileSync(appLayoutPath, 'utf-8');
  const bentoCardContent = fs.readFileSync(bentoCardPath, 'utf-8');
  const animatedNumberContent = fs.readFileSync(animatedNumberPath, 'utf-8');

  describe('FloatingDock Motion', () => {
    it('uses GlidingTabGroup with asymmetric front/back edge pill glide', () => {
      expect(floatingDockContent).toContain('GlidingTabGroup');
      expect(floatingDockContent).toContain('GlidingTabItem');
      expect(floatingDockContent).toContain('activeKey={dockActiveKey}');
      expect(floatingDockContent).toContain('tabKey="more"');
      const glidePath = path.resolve(__dirname, '../../common/motion/GlidingTabPill.tsx');
      const glideContent = fs.readFileSync(glidePath, 'utf-8');
      expect(glideContent).toContain('FRONT_EDGE_SPRING');
      expect(glideContent).toContain('BACK_EDGE_SPRING');
      expect(glideContent).toContain('stiffness: 560');
      expect(glideContent).toContain('stiffness: 250');
    });

    it('uses crisp distinct icons with zero vertical hover bounce', () => {
      expect(floatingDockContent).toContain('CheckCircle2');
      expect(floatingDockContent).toContain('GraduationCap');
      expect(floatingDockContent).toContain('Ellipsis');
      expect(floatingDockContent).toContain('strokeWidth={isActive ? 2.15 : 1.65}');
      expect(floatingDockContent).not.toContain('whileHover={{ y: -2');
      expect(floatingDockContent).not.toContain('whileHover={{ x: 3 }}');
    });

    it('uses calm damped press feedback on sync and theme quick controls without overshoot', () => {
      expect(floatingDockContent).toContain('whileTap={isSyncing ? undefined : { scale: 0.94 }}');
      expect(floatingDockContent).toContain('LUXURY_EASE');
      expect(floatingDockContent).not.toContain('scale: 1.15');
    });

    it('configures popover more menu with staggered slide-in animations', () => {
      expect(floatingDockContent).toContain('staggerChildren: 0.025');
      expect(floatingDockContent).toContain('variants={popoverVariants}');
      expect(floatingDockContent).toContain('variants={itemVariants}');
    });
  });

  describe('AppLayout Motion', () => {
    it('uses SpringPress with scaleHover 1.02 and scaleTap 0.97 for search trigger', () => {
      expect(appLayoutContent).toContain('<SpringPress');
      expect(appLayoutContent).toContain('ref={searchTriggerRef}');
      expect(appLayoutContent).toContain('anchorRef={searchTriggerRef}');
      expect(appLayoutContent).toContain('scaleHover={1.02}');
      expect(appLayoutContent).toContain('scaleTap={0.97}');
      expect(appLayoutContent).toContain('setIsCommandPaletteOpen(true)');
    });

    it('renders clean brand title and window scroll resistance without redundant status pill', () => {
      expect(appLayoutContent).toContain('academia plus');
      expect(appLayoutContent).toContain('WindowScrollResistance');
      expect(appLayoutContent).not.toContain("<span>{isHoliday ? 'holiday' : `day order ${currentDayOrder}`}</span>");
    });

    it('expands search bar on mobile while keeping keyboard keys hidden on mobile', () => {
      expect(appLayoutContent).toContain('w-full max-w-[210px] sm:max-w-[240px]');
      expect(appLayoutContent).toContain('hidden sm:inline-flex items-center space-x-1 pl-1');
    });
  });

  describe('FloatingDock Viewport Boundaries', () => {
    it('popover variants include x: -50% to prevent right-hand mobile overflow', () => {
      expect(floatingDockContent).toContain("x: '-50%'");
      expect(floatingDockContent).toContain('max-w-[calc(100vw-32px)]');
    });

    it('anchors popover via createPortal + useAnchoredPopover outside GlidingTabGroup on PC and centered on mobile', () => {
      // Desktop: portaled outside GlidingTabGroup and viewport-clamped via useAnchoredPopover
      expect(floatingDockContent).toContain('createPortal');
      expect(floatingDockContent).toContain('useAnchoredPopover');
      expect(floatingDockContent).not.toContain('absolute bottom-full mb-3.5 left-1/2 w-80');
      const tabGroupCloseIdx = floatingDockContent.indexOf('</GlidingTabGroup>');
      const desktopPortalIdx = floatingDockContent.indexOf('createPortal(');
      expect(desktopPortalIdx).toBeGreaterThan(tabGroupCloseIdx);
      // Mobile: centered in viewport with safe margins
      expect(floatingDockContent).toContain('fixed bottom-20 left-1/2 -translate-x-1/2 w-[calc(100vw-32px)]');
      expect(floatingDockContent).toContain('isMobile');
    });
  });

  describe('Scroll Spring Mobile Exclusivity', () => {
    it('restricts scroll spring resistance strictly to mobile touch and disables on PC', () => {
      const scrollPath = path.resolve(__dirname, '../../common/motion/ScrollResistance.tsx');
      const scrollContent = fs.readFileSync(scrollPath, 'utf-8');
      expect(scrollContent).toContain('MOBILE_SPRING_CONFIG');
      expect(scrollContent).toContain('stiffness: 420');
      expect(scrollContent).toContain('damping: 30');
      expect(scrollContent).toContain('mass: 0.4');
      expect(scrollContent).toContain('isMobile');
      expect(scrollContent).not.toContain("addEventListener('wheel'");
    });
  });

  describe('Task 1 Review Improvements', () => {
    it('InteractiveBentoCard applies transformPerspective: 1000 for true 3D foreshortening', () => {
      expect(bentoCardContent).toContain('transformPerspective: 1000');
    });

    it('AnimatedNumber renders display motion value directly without target flash', () => {
      expect(animatedNumberContent).toContain('{display}');
      expect(animatedNumberContent).not.toContain('spanRef.current.textContent');
    });
  });
});
