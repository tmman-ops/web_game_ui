import { useRef, type KeyboardEvent } from 'react';
import type { Land } from '../api';
import { useI18n } from '../i18n';
import { BuildingArt, P, pointsToString } from '../art/buildings';

const TILE = 75; // ground units per plot
const HALF = TILE / 2;
/** Plots are row-major: slot = row × COLS + column (4 columns × 5 rows = slots 0–19). */
export const COLS = 4;
export const ROWS = 5;
export const PLOT_COUNT = COLS * ROWS;
const MARGIN = 22;
/** Half-extent of the ground slab along the column (u) and row (v) axes. */
const SLAB_U = (COLS / 2) * TILE + MARGIN;
const SLAB_V = (ROWS / 2) * TILE + MARGIN;

export function tileCenter(slot: number) {
  const r = Math.floor(slot / COLS);
  const c = slot % COLS;
  return { r, c, u: (c - (COLS - 1) / 2) * TILE, v: (r - (ROWS - 1) / 2) * TILE };
}

/** Plot reached from `slot` by an arrow key, or null at the board edge. */
export function neighbourSlot(slot: number, key: string): number | null {
  const { r, c } = tileCenter(slot);
  if (key === 'ArrowUp') return r > 0 ? slot - COLS : null;
  if (key === 'ArrowDown') return r < ROWS - 1 ? slot + COLS : null;
  if (key === 'ArrowLeft') return c > 0 ? slot - 1 : null;
  if (key === 'ArrowRight') return c < COLS - 1 ? slot + 1 : null;
  return null;
}

const BADGE_COLORS: Record<string, string> = {
  LUMBERYARD: '#7b4a2a',
  IRON_MINE: '#4f5a5e',
  FARM: '#9a7a22',
  MARKET: '#b23a2e',
  WAREHOUSE: '#5a4630',
  INFANTRY_BARRACKS: '#8c4a32',
  CAVALRY_BARRACKS: '#34506e',
  ARCHERY_RANGE: '#56662c',
  TECHNOLOGY: '#3e5a8a',
};

// Deterministic decorative trees along the two back edges of the slab.
const EDGE_TREES: [number, number, number][] = [
  [-SLAB_U + 7, -160, 0.9], [-SLAB_U + 10, -75, 0.75], [-SLAB_U + 6, 10, 0.85], [-SLAB_U + 12, 95, 0.7], [-SLAB_U + 8, 175, 0.8],
  [-120, -SLAB_V + 7, 0.8], [-20, -SLAB_V + 10, 0.7], [90, -SLAB_V + 6, 0.9], [150, -SLAB_V + 12, 0.75],
];

function Tree({ u, v, s }: { u: number; v: number; s: number }) {
  const [x, y] = P(u, v);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} aria-hidden="true">
      <ellipse cx={0} cy={0} rx={9} ry={4} fill="#4d7a3c" opacity={0.35} />
      <rect x={-1.5} y={-8} width={3} height={8} fill="#5a3a1e" />
      <circle cx={0} cy={-14} r={9} fill="#4f8a4a" stroke="#2f5839" strokeWidth={1} />
      <circle cx={-3} cy={-17} r={4} fill="#6aa35c" />
    </g>
  );
}

interface Props {
  land: Land;
  cityLabel: string;
  selectedSlot: number | null;
  onSelect: (slot: number) => void;
  /** Plots with a queued construction job: slot → target level (not yet reached). */
  pending?: Map<number, number>;
}

export function LandBoard({ land, cityLabel, selectedSlot, onSelect, pending }: Props) {
  const { t, td } = useI18n();
  const refs = useRef<(SVGGElement | null)[]>([]);
  const bySlot = new Map(land.buildings.map((b) => [b.slot, b]));
  // Back-to-front draw order so taller art overlaps correctly.
  const order = Array.from({ length: PLOT_COUNT }, (_, i) => i).sort((a, b) => {
    const A = tileCenter(a);
    const B = tileCenter(b);
    return A.r + A.c - (B.r + B.c) || A.c - B.c;
  });

  const onKey = (slot: number) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(slot);
      return;
    }
    const next = neighbourSlot(slot, e.key);
    if (next !== null) {
      e.preventDefault();
      onSelect(next);
      refs.current[next]?.focus();
    }
  };

  const slab = [P(-SLAB_U, -SLAB_V), P(SLAB_U, -SLAB_V), P(SLAB_U, SLAB_V), P(-SLAB_U, SLAB_V)];
  const depth = 18;

  return (
    <svg className="land-board" viewBox="-400 -228 800 448" role="group" aria-label={t('lands.boardLabel', { city: cityLabel })}>
      <defs>
        <radialGradient id="land-glow" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#a7c47c" />
          <stop offset="100%" stopColor="#7fa35a" />
        </radialGradient>
      </defs>
      <ellipse cx={0} cy={depth + 40} rx={340} ry={56} fill="#3a2e22" opacity={0.07} />
      {/* earthen slab sides */}
      <polygon points={pointsToString([P(-SLAB_U, SLAB_V), P(SLAB_U, SLAB_V), P(SLAB_U, SLAB_V, -depth), P(-SLAB_U, SLAB_V, -depth)])} fill="#8a6a44" stroke="#5a4630" strokeWidth={1} />
      <polygon points={pointsToString([P(SLAB_U, -SLAB_V), P(SLAB_U, SLAB_V), P(SLAB_U, SLAB_V, -depth), P(SLAB_U, -SLAB_V, -depth)])} fill="#a07d52" stroke="#5a4630" strokeWidth={1} />
      <polygon points={pointsToString(slab)} fill="url(#land-glow)" stroke="#5f7e43" strokeWidth={1.4} />
      {EDGE_TREES.map(([u, v, s]) => (
        <Tree key={`${u},${v}`} u={u} v={v} s={s} />
      ))}

      {order.map((slot) => {
        const { r, c, u, v } = tileCenter(slot);
        const b = bySlot.get(slot);
        const selected = slot === selectedSlot;
        const inset = HALF - 3;
        const tile = [P(u - inset, v - inset), P(u + inset, v - inset), P(u + inset, v + inset), P(u - inset, v + inset)];
        const [cx, cy] = P(u, v);
        const queued = pending?.get(slot);
        const label = `${t('lands.plot', { n: slot + 1 })}, ${t('lands.plotPos', { r: r + 1, c: c + 1 })}: ${
          b ? `${td(`building.${b.type}`)} ${t('lands.lv', { level: b.level })}` : t('lands.emptyPlot')
        }${queued !== undefined ? ` · ${t('lands.queuedTo', { level: queued })}` : ''}`;
        return (
          <g
            key={slot}
            ref={(el) => {
              refs.current[slot] = el;
            }}
            className={`plot${selected ? ' is-selected' : ''}${b ? ' is-built' : ' is-empty'}${queued !== undefined ? ' is-queued' : ''}`}
            role="button"
            tabIndex={selected || (selectedSlot === null && slot === 0) ? 0 : -1}
            aria-pressed={selected}
            aria-label={label}
            onClick={() => onSelect(slot)}
            onKeyDown={onKey(slot)}
          >
            <polygon className="plot__tile" points={pointsToString(tile)} fill={(r + c) % 2 === 0 ? '#93b66d' : '#8aae64'} />
            {!b && queued !== undefined && (
              <g className="plot__construction" aria-hidden="true">
                <polygon points={pointsToString([P(u - 24, v - 24), P(u + 24, v - 24), P(u + 24, v + 24), P(u - 24, v + 24)])} fill="#d9c08a" fillOpacity={0.55} stroke="#8a6a2c" strokeDasharray="5 3" strokeWidth={1.4} />
                <path d={`M${cx - 12} ${cy + 4}l12 -18l12 18M${cx - 8} ${cy - 2}h16`} stroke="#6b4a1e" strokeWidth={1.8} fill="none" strokeLinecap="round" />
              </g>
            )}
            {!b && queued === undefined && (
              <g className="plot__empty" aria-hidden="true">
                <polygon points={pointsToString([P(u - 18, v - 18), P(u + 18, v - 18), P(u + 18, v + 18), P(u - 18, v + 18)])} fill="none" stroke="#f3e9d2" strokeOpacity={0.7} strokeDasharray="4 4" strokeWidth={1.2} />
                <path d={`M${cx - 5} ${cy}h10M${cx} ${cy - 5}v10`} stroke="#f3e9d2" strokeOpacity={0.8} strokeWidth={1.6} strokeLinecap="round" />
              </g>
            )}
            {selected && <polygon className="plot__select" points={pointsToString(tile)} fill="#f6e3a8" fillOpacity={0.25} stroke="#c9a45c" strokeWidth={3} />}
            {b && (
              <g transform={`translate(${cx} ${cy}) scale(${1.08 + Math.min(b.level - 1, 4) * 0.03})`}>
                <BuildingArt type={b.type} level={b.level} />
              </g>
            )}
          </g>
        );
      })}

      {/* level plaques on top of everything */}
      <g pointerEvents="none" aria-hidden="true">
        {land.buildings.map((b) => {
          const { u, v } = tileCenter(b.slot);
          const [x, y] = P(u + HALF - 10, v + HALF - 10);
          const queued = pending?.get(b.slot);
          const w = queued !== undefined ? 34 : b.level >= 10 ? 24 : 20;
          return (
            <g key={b.slot} transform={`translate(${x} ${y})`}>
              <rect x={-w / 2} y={-8} width={w} height={15} rx={3} fill={BADGE_COLORS[b.type] ?? '#3a2e22'} stroke={queued !== undefined ? '#e8d29c' : '#f3e9d2'} strokeWidth={1.4} strokeDasharray={queued !== undefined ? '3 2' : undefined} />
              <text x={0} y={3.5} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#fbf4e2" fontFamily="system-ui, sans-serif">
                {queued !== undefined ? `${b.level}→${queued}` : b.level}
              </text>
            </g>
          );
        })}
        {[...(pending ?? [])].filter(([slot]) => !bySlot.has(slot)).map(([slot, level]) => {
          const { u, v } = tileCenter(slot);
          const [x, y] = P(u + HALF - 10, v + HALF - 10);
          return (
            <g key={`q${slot}`} transform={`translate(${x} ${y})`}>
              <rect x={-14} y={-8} width={28} height={15} rx={3} fill="#8a6a2c" stroke="#e8d29c" strokeWidth={1.4} strokeDasharray="3 2" />
              <text x={0} y={3.5} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#fbf4e2" fontFamily="system-ui, sans-serif">
                {`→${level}`}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
