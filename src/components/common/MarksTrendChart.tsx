import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export interface MarksTrendPoint {
  testName: string;
  score: number;
  maxScore: number;
}

interface MarksTrendChartProps {
  marks: MarksTrendPoint[];
}

interface ComputedPoint {
  idx: number;
  label: string;
  score: number;
  maxScore: number;
  pct: number;
  deltaFromPrev: number | null;
  x: number;
  y: number;
}

const VIEW_W = 360;
const VIEW_H = 128;
const PAD_LEFT = 16;
const PAD_RIGHT = 40;
const PAD_TOP = 16;
const PAD_BOTTOM = 14;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

/**
 * Fritsch-Carlson monotone cubic Hermite spline generator.
 * Produces a smooth continuous curve passing strictly through every point
 * with zero overshoot beyond the data range.
 */
function buildMonotoneSpline(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (n === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dx[i] === 0 ? 0 : dy[i] / dx[i]);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        tangents[i] = t * a * m[i];
        tangents[i + 1] = t * b * m[i];
      }
    }
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const cp1x = pts[i].x + h;
    const cp1y = Math.min(PAD_TOP + PLOT_H, Math.max(PAD_TOP, pts[i].y + tangents[i] * h));
    const cp2x = pts[i + 1].x - h;
    const cp2y = Math.min(PAD_TOP + PLOT_H, Math.max(PAD_TOP, pts[i + 1].y - tangents[i + 1] * h));
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

function getScoreTone(pct: number): { text: string; fill: string } {
  if (pct >= 80) {
    return {
      text: 'text-emerald-600 dark:text-emerald-400',
      fill: '#10b981',
    };
  }
  if (pct >= 60) {
    return {
      text: 'text-amber-600 dark:text-amber-400',
      fill: '#f59e0b',
    };
  }
  return {
    text: 'text-rose-600 dark:text-rose-400',
    fill: '#f43f5e',
  };
}

function formatScore(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
}

export const MarksTrendChart: React.FC<MarksTrendChartProps> = ({ marks }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const gradId = useMemo(
    () => `marks-trend-area-${marks.map((m) => `${m.testName}-${m.score}`).join('').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'x'}`,
    [marks]
  );

  const { points, avgPct, highPct, lowPct, trendDelta, trendDirection, linePath, areaPath, avgY } = useMemo(() => {
    const pcts = marks.map((t) => (t.maxScore > 0 ? Math.round((t.score / t.maxScore) * 1000) / 10 : 0));
    const count = marks.length;
    const avg = count > 0 ? Math.round(pcts.reduce((a, b) => a + b, 0) / count) : 0;
    const high = count > 0 ? Math.round(Math.max(...pcts)) : 0;
    const low = count > 0 ? Math.round(Math.min(...pcts)) : 0;
    const delta = count >= 2 ? Math.round((pcts[count - 1] - pcts[0]) * 10) / 10 : 0;
    const direction: 'up' | 'down' | 'steady' =
      count >= 2 ? (delta >= 3 ? 'up' : delta <= -3 ? 'down' : 'steady') : 'steady';

    // Smart dynamic y-domain with gentle breathing room so curves feel expressive yet honest
    const rawMin = count > 0 ? Math.min(...pcts) : 0;
    const rawMax = count > 0 ? Math.max(...pcts) : 100;
    const yMin = Math.max(0, Math.floor((rawMin - 12) / 10) * 10);
    const yMax = Math.min(100, Math.ceil((rawMax + 10) / 10) * 10);
    const span = Math.max(20, yMax - yMin);

    const toY = (pct: number) => PAD_TOP + (1 - (pct - yMin) / span) * PLOT_H;

    const computed: ComputedPoint[] = marks.map((t, idx) => {
      const x = count === 1 ? PAD_LEFT + PLOT_W / 2 : PAD_LEFT + (idx / (count - 1)) * PLOT_W;
      const pct = pcts[idx] ?? 0;
      const prevPct = idx > 0 ? pcts[idx - 1] : null;
      return {
        idx,
        label: t.testName.toLowerCase(),
        score: t.score,
        maxScore: t.maxScore,
        pct,
        deltaFromPrev: prevPct !== null ? Math.round((pct - prevPct) * 10) / 10 : null,
        x,
        y: toY(pct),
      };
    });

    const lp = buildMonotoneSpline(computed);
    const baseY = PAD_TOP + PLOT_H;
    const ap =
      computed.length >= 2
        ? `${lp} L ${computed[computed.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${computed[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`
        : '';

    return {
      points: computed,
      avgPct: avg,
      highPct: high,
      lowPct: low,
      trendDelta: delta,
      trendDirection: direction,
      linePath: lp,
      areaPath: ap,
      avgY: toY(avg),
    };
  }, [marks]);

  const strokeColor =
    trendDirection === 'up' ? '#10b981' : trendDirection === 'down' ? '#f43f5e' : '#71717a';
  const headlineColor =
    trendDirection === 'up'
      ? 'text-emerald-600 dark:text-emerald-400'
      : trendDirection === 'down'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-[#71717A] dark:text-[#A1A1AA]';

  const activePoint = activeIdx !== null ? points[activeIdx] ?? null : null;

  return (
    <div
      className="pt-1 pb-0.5 space-y-2.5"
      onMouseLeave={() => setActiveIdx(null)}
    >
      {/* Editorial Telemetry Header (swaps smoothly to inspected point details on hover/tap) */}
      <div className="flex items-center justify-between gap-2 text-[11px] min-h-[18px] px-0.5">
        {activePoint ? (
          <div className="flex items-center gap-1.5 min-w-0 tabular-nums">
            <span className="font-semibold text-[#111111] dark:text-[#FAFAFA] lowercase truncate">
              {activePoint.label}
            </span>
            <span className="text-[#71717A] dark:text-[#A1A1AA]">•</span>
            <span className="text-[#111111] dark:text-[#FAFAFA] font-medium">
              {formatScore(activePoint.score)}/{formatScore(activePoint.maxScore)}
            </span>
            <span className={`font-bold ${getScoreTone(activePoint.pct).text}`}>
              {Math.round(activePoint.pct)}%
            </span>
            {activePoint.deltaFromPrev !== null && (
              <span
                className={`text-[10px] font-medium ${
                  activePoint.deltaFromPrev > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : activePoint.deltaFromPrev < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#71717A] dark:text-[#A1A1AA]'
                }`}
              >
                {activePoint.deltaFromPrev > 0 ? `+${activePoint.deltaFromPrev}` : activePoint.deltaFromPrev}%
              </span>
            )}
          </div>
        ) : (
          <div className={`inline-flex items-center gap-1.5 font-semibold lowercase ${headlineColor}`}>
            {trendDirection === 'up' && <TrendingUp className="w-3.5 h-3.5" />}
            {trendDirection === 'down' && <TrendingDown className="w-3.5 h-3.5" />}
            {trendDirection === 'steady' && <Minus className="w-3.5 h-3.5" />}
            <span className="tabular-nums">
              {trendDirection === 'up'
                ? `+${trendDelta}% upward trend`
                : trendDirection === 'down'
                ? `${trendDelta}% downward trend`
                : 'steady performance'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 text-[10px] text-[#71717A] dark:text-[#A1A1AA] lowercase tabular-nums shrink-0">
          <span>avg {avgPct}%</span>
          <span className="opacity-40">•</span>
          <span>hi {highPct}%</span>
          <span className="opacity-40">•</span>
          <span>lo {lowPct}%</span>
        </div>
      </div>

      {/* Smooth Continuous SVG Area & Line Trend Canvas */}
      <div className="relative w-full rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.04] px-2 pt-2 pb-2.5">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full h-32 overflow-visible block"
          role="img"
          aria-label="score trend line chart"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal baseline & upper guide */}
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP}
            x2={PAD_LEFT + PLOT_W}
            y2={PAD_TOP}
            stroke="currentColor"
            strokeOpacity="0.06"
            strokeWidth="1"
          />
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP + PLOT_H}
            x2={PAD_LEFT + PLOT_W}
            y2={PAD_TOP + PLOT_H}
            stroke="currentColor"
            strokeOpacity="0.09"
            strokeWidth="1"
          />

          {/* Average reference dashed line + inline right-edge label */}
          <line
            x1={PAD_LEFT}
            y1={avgY}
            x2={PAD_LEFT + PLOT_W}
            y2={avgY}
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <text
            x={PAD_LEFT + PLOT_W + 6}
            y={avgY + 3}
            fill="currentColor"
            fillOpacity="0.45"
            fontSize="9"
            fontWeight="500"
            className="tabular-nums"
          >
            {avgPct}%
          </text>

          {/* Active hover vertical hairline guide */}
          {activePoint && (
            <line
              x1={activePoint.x}
              y1={PAD_TOP}
              x2={activePoint.x}
              y2={PAD_TOP + PLOT_H}
              stroke={getScoreTone(activePoint.pct).fill}
              strokeOpacity="0.32"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}

          {/* Soft gradient fill under curve */}
          {areaPath && (
            <motion.path
              d={areaPath}
              fill={`url(#${gradId})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
            />
          )}

          {/* Smooth continuous trend line */}
          {linePath && points.length >= 2 && (
            <motion.path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          )}

          {/* Interactive nodes */}
          {points.map((pt) => {
            const isActive = activeIdx === pt.idx;
            const tone = getScoreTone(pt.pct);
            return (
              <g
                key={pt.idx}
                className="cursor-pointer focus:outline-none"
                tabIndex={0}
                role="button"
                aria-label={`${pt.label}: ${formatScore(pt.score)} out of ${formatScore(pt.maxScore)}, ${Math.round(pt.pct)} percent`}
                onMouseEnter={() => setActiveIdx(pt.idx)}
                onFocus={() => setActiveIdx(pt.idx)}
                onClick={() => setActiveIdx(isActive ? null : pt.idx)}
              >
                {/* Generous invisible hit area */}
                <rect
                  x={pt.x - (PLOT_W / Math.max(points.length, 2)) / 2}
                  y={0}
                  width={Math.max(28, PLOT_W / Math.max(points.length, 2))}
                  height={VIEW_H}
                  fill="transparent"
                />

                {/* Outer soft halo on active node */}
                {isActive && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="10"
                    fill={tone.fill}
                    fillOpacity="0.16"
                  />
                )}

                {/* Crisp score value directly above active or terminal point */}
                <text
                  x={pt.x}
                  y={Math.max(10, pt.y - 10)}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity={isActive ? 0.95 : 0.62}
                  fontSize={isActive ? '10' : '9'}
                  fontWeight={isActive ? '700' : '600'}
                  className="tabular-nums transition-opacity"
                >
                  {Math.round(pt.pct)}%
                </text>

                {/* Crisp data node dot with card-surface ring cutout */}
                <motion.circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 5 : 3.75}
                  fill={tone.fill}
                  stroke="var(--color-bento-card)"
                  strokeWidth="2"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 26,
                    delay: 0.12 + Math.min(pt.idx, 6) * 0.04,
                  }}
                />
              </g>
            );
          })}
        </svg>

        {/* Aligned x-axis test labels matching exact node positions */}
        <div
          className="grid gap-1 mt-1 px-1"
          style={{
            gridTemplateColumns: `repeat(${Math.max(points.length, 1)}, minmax(0, 1fr))`,
            paddingRight: '34px',
          }}
        >
          {points.map((pt) => {
            const isActive = activeIdx === pt.idx;
            const tone = getScoreTone(pt.pct);
            return (
              <button
                key={pt.idx}
                type="button"
                onMouseEnter={() => setActiveIdx(pt.idx)}
                onFocus={() => setActiveIdx(pt.idx)}
                onClick={() => setActiveIdx(isActive ? null : pt.idx)}
                className="flex flex-col items-center min-w-0 cursor-pointer transition-opacity"
              >
                <span
                  className={`text-[10px] truncate max-w-full lowercase transition-colors ${
                    isActive
                      ? 'text-[#111111] dark:text-[#FAFAFA] font-semibold'
                      : 'text-[#71717A] dark:text-[#A1A1AA]'
                  }`}
                >
                  {pt.label}
                </span>
                <span className={`text-[9px] tabular-nums font-medium ${tone.text}`}>
                  {formatScore(pt.score)}/{formatScore(pt.maxScore)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
