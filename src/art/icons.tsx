// Original SVG iconography for Four Banners. All artwork is drawn in code.
import type { ReactNode, SVGProps } from 'react';

type IconProps = { size?: number; title?: string; className?: string };

function Svg({ size = 16, title, className, children, viewBox = '0 0 24 24', ...rest }: IconProps & { children: ReactNode; viewBox?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function ResourceIcon({ kind, ...props }: IconProps & { kind: string }) {
  switch (kind) {
    case 'money':
      return (
        <Svg {...props}>
          <circle cx="12" cy="12" r="9" fill="#d6a843" stroke="#7a5418" strokeWidth="1.4" />
          <circle cx="12" cy="12" r="6.6" fill="none" stroke="#a87a26" strokeWidth="0.8" />
          <rect x="9.6" y="9.6" width="4.8" height="4.8" fill="#f6ecd2" stroke="#7a5418" strokeWidth="1.1" />
        </Svg>
      );
    case 'wood':
      return (
        <Svg {...props}>
          <path d="M4 15.5 15.5 6.5l4 3.5L8 19z" fill="#9a6a3c" stroke="#5a3a1e" strokeWidth="1.2" strokeLinejoin="round" />
          <ellipse cx="17.6" cy="8.3" rx="2.3" ry="2.6" transform="rotate(40 17.6 8.3)" fill="#e2c08c" stroke="#5a3a1e" strokeWidth="1.1" />
          <path d="M7 14.2 14 8.8" stroke="#6e4826" strokeWidth="0.9" />
          <path d="M10 18.4l2-1.6" stroke="#3f8a68" strokeWidth="1.6" strokeLinecap="round" />
        </Svg>
      );
    case 'iron':
      return (
        <Svg {...props}>
          <path d="M3.5 15.5 7 9h10l3.5 6.5z" fill="#8d979f" stroke="#3d454c" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M7 9h10l-1.6 3H8.6z" fill="#c4ccd2" />
          <path d="M3.5 15.5h17v2.5h-17z" fill="#5d666e" stroke="#3d454c" strokeWidth="1.2" strokeLinejoin="round" />
        </Svg>
      );
    case 'food':
      return (
        <Svg {...props}>
          <path d="M12 21V8" stroke="#6b5a22" strokeWidth="1.4" strokeLinecap="round" />
          {[5, 8.5, 12].map((y) => (
            <g key={y}>
              <ellipse cx="9.3" cy={y + 1.5} rx="1.6" ry="2.6" transform={`rotate(-35 9.3 ${y + 1.5})`} fill="#d8b04a" stroke="#7a611c" strokeWidth="0.8" />
              <ellipse cx="14.7" cy={y + 1.5} rx="1.6" ry="2.6" transform={`rotate(35 14.7 ${y + 1.5})`} fill="#d8b04a" stroke="#7a611c" strokeWidth="0.8" />
            </g>
          ))}
          <ellipse cx="12" cy="4.6" rx="1.5" ry="2.4" fill="#e3c05e" stroke="#7a611c" strokeWidth="0.8" />
        </Svg>
      );
    default:
      return <Svg {...props}><circle cx="12" cy="12" r="6" fill="currentColor" /></Svg>;
  }
}

export function NavIcon({ kind, ...props }: IconProps & { kind: 'world' | 'lands' | 'leaders' | 'barracks' }) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (kind) {
    case 'world':
      return (
        <Svg size={22} {...props}>
          <path d="M3 6.5 8.5 4l7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20z" {...stroke} />
          <path d="M8.5 4v13.5M15.5 6.5V20" {...stroke} />
          <circle cx="12" cy="11" r="1.4" fill="currentColor" />
        </Svg>
      );
    case 'lands':
      return (
        <Svg size={22} {...props}>
          <path d="M12 4 21 9l-9 5-9-5z" {...stroke} />
          <path d="M3 13l9 5 9-5" {...stroke} />
          <path d="M7.5 6.5l9 5M16.5 6.5l-9 5" {...stroke} strokeWidth={1} />
        </Svg>
      );
    case 'leaders':
      return (
        <Svg size={22} {...props}>
          <path d="M6 20v-1.5a6 6 0 0 1 12 0V20" {...stroke} />
          <circle cx="12" cy="9" r="3.6" {...stroke} />
          <path d="M8.2 6.8 9 3.5l3 2 3-2 .8 3.3" {...stroke} />
        </Svg>
      );
    case 'barracks':
      return (
        <Svg size={22} {...props}>
          <path d="M5 4v16" {...stroke} />
          <path d="M5 5h11l-2.5 3.5L16 12H5" {...stroke} />
          <path d="M14 20l5-9M17 20l-3-5" {...stroke} />
        </Svg>
      );
  }
}

export function UiIcon({ kind, ...props }: IconProps & { kind: 'plus' | 'minus' | 'fit' | 'search' | 'lock' | 'check' | 'refresh' | 'close' | 'clock' | 'warn' | 'arrow' }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<string, ReactNode> = {
    plus: <path d="M12 5v14M5 12h14" {...s} />,
    minus: <path d="M5 12h14" {...s} />,
    fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" {...s} />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6" {...s} />
        <path d="m15 15 5 5" {...s} />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="9" rx="1.5" {...s} />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" {...s} />
      </>
    ),
    check: <path d="m5 12.5 4.5 4.5L19 7.5" {...s} />,
    refresh: <path d="M19 12a7 7 0 1 1-2.1-5M19 4v4h-4" {...s} />,
    close: <path d="M6 6l12 12M18 6 6 18" {...s} />,
    clock: (
      <>
        <circle cx="12" cy="12" r="8" {...s} />
        <path d="M12 7.5V12l3 2" {...s} />
      </>
    ),
    warn: (
      <>
        <path d="M12 4 21 19.5H3z" {...s} />
        <path d="M12 10v4.5M12 17v.2" {...s} />
      </>
    ),
    arrow: <path d="M9 5l7 7-7 7" {...s} />,
  };
  return <Svg {...props}>{paths[kind]}</Svg>;
}

/* ---------- Soldiers: 3 types × 4 tiers ---------- */

const TYPE_FIELD: Record<string, string> = {
  INFANTRY: '#8c4a32',
  CAVALRY: '#34506e',
  ARCHER: '#56662c',
};

const TIER_METAL: Record<number, { fill: string; edge: string }> = {
  1: { fill: '#a9794a', edge: '#5e3d1f' },
  2: { fill: '#8f9aa3', edge: '#3d454c' },
  3: { fill: '#d3d8dc', edge: '#5d666e' },
  4: { fill: '#d8ae4f', edge: '#7a5418' },
};

function tierFrame(tier: number): string {
  switch (tier) {
    case 1:
      return 'M32 4a28 28 0 1 1 0 56a28 28 0 1 1 0-56z';
    case 2:
      return 'M32 3 56 10v20c0 15-10 26-24 31C18 56 8 45 8 30V10z';
    case 3:
      return 'M32 3 57 17.5v29L32 61 7 46.5v-29z';
    default:
      return 'M32 2l7.6 10.7 13.1-.6-2.3 12.9L60 32l-9.6 7 2.3 12.9-13.1-.6L32 62l-7.6-10.7-13.1.6 2.3-12.9L4 32l9.6-7-2.3-12.9 13.1.6z';
  }
}

function UnitGlyph({ type, tier }: { type: string; tier: number }) {
  const ink = '#f4ead2';
  const s = { fill: 'none', stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (type === 'CAVALRY') {
    return (
      <g>
        <path d="M22 44c1-8 4-13 8-17l-2-6 5 3c6-1 11 2 13 7l3 6-4 2-4-3-4 1 1 7" {...s} fill={ink} fillOpacity={0.18} />
        <circle cx="38" cy="27.5" r="1.2" fill={ink} />
        {tier >= 2 && <path d="M18 18l16 10" {...s} strokeWidth={1.8} />}
        {tier >= 3 && <path d="M27 24l4-7 3 6" {...s} strokeWidth={1.8} />}
        {tier >= 4 && <path d="M24 46h18" {...s} />}
      </g>
    );
  }
  if (type === 'ARCHER') {
    return (
      <g>
        <path d="M24 14c12 6 12 30 0 36" {...s} />
        <path d="M24 14v36" {...s} strokeWidth={1.2} />
        <path d="M20 32h24M40 28l4 4-4 4" {...s} />
        {tier >= 2 && <path d="M18 28v8" {...s} strokeWidth={1.8} />}
        {tier >= 3 && <path d="M36 20l6-4M36 44l6 4" {...s} strokeWidth={1.6} />}
        {tier >= 4 && <circle cx="46" cy="22" r="2.4" fill={ink} stroke="none" />}
      </g>
    );
  }
  // Infantry
  return (
    <g>
      <path d="M40 12v40" {...s} />
      <path d="M37 16l3-6 3 6" {...s} fill={ink} />
      {tier === 3 && <path d="M40 18c5 0 7 3 7 6h-7" {...s} />}
      <path d="M20 24h14v10c0 6-3 10-7 12-4-2-7-6-7-12z" {...s} fill={ink} fillOpacity={tier >= 2 ? 0.35 : 0.1} />
      {tier >= 2 && <path d="M27 26v16" {...s} strokeWidth={1.6} />}
      {tier >= 4 && <path d="M23 20c2-4 6-4 8 0" {...s} />}
    </g>
  );
}

export function UnitIcon({ type, tier, size = 48, title, className }: { type: string; tier: number; size?: number; title?: string; className?: string }) {
  const metal = TIER_METAL[tier] ?? TIER_METAL[1];
  const field = TYPE_FIELD[type] ?? '#555';
  const frame = tierFrame(tier);
  return (
    <Svg size={size} viewBox="0 0 64 64" title={title} className={className}>
      <path d={frame} fill={metal.fill} stroke={metal.edge} strokeWidth="1.6" />
      <g transform="translate(32 32) scale(0.8) translate(-32 -32)">
        <path d={frame} fill={field} />
      </g>
      <UnitGlyph type={type} tier={tier} />
      {/* tier pips */}
      <g transform="translate(32 55)">
        {Array.from({ length: tier }, (_, i) => (
          <circle key={i} cx={(i - (tier - 1) / 2) * 5.2} cy={0} r={1.9} fill={metal.fill} stroke={metal.edge} strokeWidth="0.8" />
        ))}
      </g>
    </Svg>
  );
}

/* ---------- City emblem for the inspector ---------- */

export function CityEmblem({ color, multiplier, size = 72 }: { color: string; multiplier: number; size?: number }) {
  const roof = color;
  const wall = '#e8dcc0';
  const ink = '#3a3226';
  const big = multiplier >= 3;
  const mid = multiplier >= 1.5;
  return (
    <Svg size={size} viewBox="0 0 96 72">
      <ellipse cx="48" cy="64" rx="42" ry="6" fill="#d9caa6" />
      {/* walls */}
      <path d="M10 62V44h76v18z" fill={wall} stroke={ink} strokeWidth="1.3" />
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} x={11 + i * 7.5} y={40} width="4" height="4" fill={wall} stroke={ink} strokeWidth="1" />
      ))}
      <path d="M42 62v-9a6 6 0 0 1 12 0v9z" fill="#5a4630" stroke={ink} strokeWidth="1.2" />
      {/* gate tower */}
      <path d="M30 44V32h36v12" fill={wall} stroke={ink} strokeWidth="1.3" />
      <path d="M24 33 48 24l24 9z" fill={roof} stroke={ink} strokeWidth="1.3" strokeLinejoin="round" />
      {mid && (
        <>
          <path d="M36 25v-6h24v6" fill={wall} stroke={ink} strokeWidth="1.2" />
          <path d="M31 20 48 13l17 7z" fill={roof} stroke={ink} strokeWidth="1.2" strokeLinejoin="round" />
        </>
      )}
      {big && (
        <>
          <path d="M41 14V9h14v5" fill={wall} stroke={ink} strokeWidth="1.1" />
          <path d="M37 10 48 4l11 6z" fill={roof} stroke={ink} strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="48" cy="3" r="1.8" fill="#d8ae4f" stroke={ink} strokeWidth="0.8" />
        </>
      )}
      {/* flags */}
      <path d="M14 44V30" stroke={ink} strokeWidth="1.2" />
      <path d="M14 30h8l-2 3 2 3h-8z" fill={roof} stroke={ink} strokeWidth="0.8" />
      <path d="M82 44V30" stroke={ink} strokeWidth="1.2" />
      <path d="M82 30h-8l2 3-2 3h8z" fill={roof} stroke={ink} strokeWidth="0.8" />
    </Svg>
  );
}

export function BrandMark({ size = 30 }: { size?: number }) {
  const colors = ['#3f8a68', '#c4553b', '#3e6fa8', '#c8973b'];
  return (
    <Svg size={size} viewBox="0 0 40 40">
      {colors.map((c, i) => (
        <g key={c} transform={`translate(${5 + i * 8.5} 0)`}>
          <path d="M1 4v32" stroke="#c9a45c" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M1.8 5h6.4l-1.6 4.5 1.6 4.5H1.8z" fill={c} />
        </g>
      ))}
    </Svg>
  );
}
