import React, {
  createContext,
  useContext,
  useRef,
  useLayoutEffect,
  useCallback,
  useEffect,
} from 'react';
import { motion, useMotionValue, animate, useReducedMotion } from 'framer-motion';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface TabMeasurement {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

interface GlidingTabContextValue {
  activeKey: string;
  registerTab: (key: string, el: HTMLElement | null) => void;
}

const GlidingTabContext = createContext<GlidingTabContextValue | null>(null);

// Asymmetric edge springs: the front (leading) edge shoots ahead,
// while the back (trailing) edge catches up smoothly behind it.
const FRONT_EDGE_SPRING = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 32,
  mass: 0.6,
};

const BACK_EDGE_SPRING = {
  type: 'spring' as const,
  stiffness: 250,
  damping: 26,
  mass: 0.9,
};

const CROSS_AXIS_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.75,
};

export interface GlidingTabGroupProps {
  activeKey: string;
  children: React.ReactNode;
  className?: string;
  pillClassName?: string;
  pillStyle?: React.CSSProperties;
  role?: React.AriaRole;
  ariaLabel?: string;
  /** Optional key to hide the pill when no item in this group is active */
  showPill?: boolean;
}

/**
 * Container that renders a single gliding indicator pill behind the active tab.
 * When `activeKey` changes, the front edge moves first and the back edge catches up,
 * producing an elastic directional glide while preserving crisp borders and radii.
 */
export const GlidingTabGroup: React.FC<GlidingTabGroupProps> = ({
  activeKey,
  children,
  className = '',
  pillClassName = '',
  pillStyle,
  role,
  ariaLabel,
  showPill = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const prevMeasurementRef = useRef<TabMeasurement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const leftMv = useMotionValue(0);
  const rightMv = useMotionValue(0);
  const topMv = useMotionValue(0);
  const bottomMv = useMotionValue(0);
  const opacityMv = useMotionValue(0);

  const registerTab = useCallback((key: string, el: HTMLElement | null) => {
    if (el) {
      tabElementsRef.current.set(key, el);
    } else {
      tabElementsRef.current.delete(key);
    }
  }, []);

  const measureActiveTab = useCallback((): TabMeasurement | null => {
    const container = containerRef.current;
    const activeEl = tabElementsRef.current.get(activeKey);
    if (!container || !activeEl) return null;

    const containerRect = container.getBoundingClientRect();
    const tabRect = activeEl.getBoundingClientRect();
    const borderLeft = container.clientLeft || 0;
    const borderTop = container.clientTop || 0;

    // Derive total bounds from the container's own inner box and registered tabs only,
    // so overflowing absolute children (like popovers or tooltips) never distort the pill.
    let maxTabRight = container.clientWidth;
    let maxTabBottom = container.clientHeight;
    tabElementsRef.current.forEach((el) => {
      const r = el.getBoundingClientRect();
      const relRight = r.right - containerRect.left - borderLeft + container.scrollLeft;
      const relBottom = r.bottom - containerRect.top - borderTop + container.scrollTop;
      if (relRight > maxTabRight) maxTabRight = relRight;
      if (relBottom > maxTabBottom) maxTabBottom = relBottom;
    });

    const left = Math.max(0, tabRect.left - containerRect.left - borderLeft + container.scrollLeft);
    const top = Math.max(0, tabRect.top - containerRect.top - borderTop + container.scrollTop);
    const width = tabRect.width;
    const height = tabRect.height;
    const totalWidth = Math.max(maxTabRight, left + width);
    const totalHeight = Math.max(maxTabBottom, top + height);

    return {
      left,
      right: Math.max(0, totalWidth - (left + width)),
      top,
      bottom: Math.max(0, totalHeight - (top + height)),
      width,
      height,
    };
  }, [activeKey]);

  const snapTo = useCallback(
    (m: TabMeasurement, visible: boolean) => {
      leftMv.set(m.left);
      rightMv.set(m.right);
      topMv.set(m.top);
      bottomMv.set(m.bottom);
      opacityMv.set(visible ? 1 : 0);
      prevMeasurementRef.current = m;
    },
    [bottomMv, leftMv, opacityMv, rightMv, topMv]
  );

  useIsomorphicLayoutEffect(() => {
    if (!showPill) {
      animate(opacityMv, 0, { duration: 0.14 });
      return;
    }

    const next = measureActiveTab();
    if (!next || next.width <= 0 || next.height <= 0) {
      return;
    }

    const prev = prevMeasurementRef.current;

    if (!prev || shouldReduceMotion) {
      snapTo(next, true);
      return;
    }

    const movingRight = next.left > prev.left + 0.5;
    const movingLeft = next.left < prev.left - 0.5;
    const movingRow = Math.abs(next.top - prev.top) > 4;

    if (movingRow) {
      // Multi-row wrapped filter bars: glide crisply to the new row
      animate(leftMv, next.left, CROSS_AXIS_SPRING);
      animate(rightMv, next.right, CROSS_AXIS_SPRING);
      animate(topMv, next.top, CROSS_AXIS_SPRING);
      animate(bottomMv, next.bottom, CROSS_AXIS_SPRING);
    } else if (movingRight) {
      // Moving right: right (front) edge shoots first, left (back) catches up
      animate(rightMv, next.right, FRONT_EDGE_SPRING);
      animate(leftMv, next.left, BACK_EDGE_SPRING);
      animate(topMv, next.top, CROSS_AXIS_SPRING);
      animate(bottomMv, next.bottom, CROSS_AXIS_SPRING);
    } else if (movingLeft) {
      // Moving left: left (front) edge shoots first, right (back) catches up
      animate(leftMv, next.left, FRONT_EDGE_SPRING);
      animate(rightMv, next.right, BACK_EDGE_SPRING);
      animate(topMv, next.top, CROSS_AXIS_SPRING);
      animate(bottomMv, next.bottom, CROSS_AXIS_SPRING);
    } else {
      // Same horizontal start (e.g. label width changed): settle smoothly
      animate(leftMv, next.left, CROSS_AXIS_SPRING);
      animate(rightMv, next.right, CROSS_AXIS_SPRING);
      animate(topMv, next.top, CROSS_AXIS_SPRING);
      animate(bottomMv, next.bottom, CROSS_AXIS_SPRING);
    }

    animate(opacityMv, 1, { duration: 0.14 });
    prevMeasurementRef.current = next;
  }, [activeKey, bottomMv, leftMv, measureActiveTab, opacityMv, rightMv, shouldReduceMotion, showPill, snapTo, topMv]);

  // Keep pill snapped on container resize or font/viewport shifts
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const container = containerRef.current;
    if (!container) return;

    const handleResize = () => {
      if (!showPill) return;
      const m = measureActiveTab();
      if (m && m.width > 0 && m.height > 0) {
        snapTo(m, true);
      }
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(handleResize);
      ro.observe(container);
    }
    window.addEventListener('resize', handleResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [measureActiveTab, showPill, snapTo]);

  return (
    <GlidingTabContext.Provider value={{ activeKey, registerTab }}>
      <div
        ref={containerRef}
        role={role}
        aria-label={ariaLabel}
        className={`relative ${className}`}
      >
        {/* Gliding background pill: front edge leads, back edge catches up */}
        <motion.div
          aria-hidden="true"
          data-tab-pill-glide="true"
          style={{
            left: leftMv,
            right: rightMv,
            top: topMv,
            bottom: bottomMv,
            opacity: opacityMv,
            pointerEvents: 'none',
            willChange: 'left, right, top, bottom',
            ...pillStyle,
          }}
          className={`absolute z-0 ${pillClassName}`}
        />
        {children}
      </div>
    </GlidingTabContext.Provider>
  );
};

export interface GlidingTabItemProps {
  tabKey: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Registers a tab element's DOM geometry inside a parent `GlidingTabGroup`.
 * Kept lightweight so any button or motion element can sit inside it seamlessly.
 */
export const GlidingTabItem: React.FC<GlidingTabItemProps> = ({
  tabKey,
  children,
  className = '',
}) => {
  const ctx = useContext(GlidingTabContext);
  const ref = useRef<HTMLDivElement>(null);

  useIsomorphicLayoutEffect(() => {
    if (!ctx) return;
    ctx.registerTab(tabKey, ref.current);
    return () => {
      ctx.registerTab(tabKey, null);
    };
  }, [ctx, tabKey]);

  return (
    <div ref={ref} className={`relative z-10 inline-flex shrink-0 ${className}`}>
      {children}
    </div>
  );
};

export { FRONT_EDGE_SPRING, BACK_EDGE_SPRING, CROSS_AXIS_SPRING };
