// UI iconography and the shared illustrated soldier portraits.
import type { ReactNode, SVGProps } from 'react';
import { SoldierPortrait } from './SoldierPortrait';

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

export function UnitIcon({ type, tier, size = 48, title, className }: { type: string; tier: number; size?: number; title?: string; className?: string }) {
  return <SoldierPortrait type={type} tier={tier} size={size} title={title} className={className} />;
}

/* ---------- City emblem for the inspector ---------- */

export function CityEmblem({ color, multiplier, size = 72 }: { color: string; multiplier: number; size?: number }) {
  const tier = multiplier >= 3 ? 'square' : multiplier >= 1.5 ? 'triangle' : 'circle';
  return (
    <Svg size={size} viewBox="0 0 72 72">
      {tier === 'circle' && <circle cx="36" cy="36" r="23" fill={color} stroke="#3a3226" strokeWidth="3" />}
      {tier === 'triangle' && <path d="M36 10 64 60H8Z" fill={color} stroke="#3a3226" strokeWidth="3" strokeLinejoin="round" />}
      {tier === 'square' && <rect x="12" y="12" width="48" height="48" rx="2" fill={color} stroke="#3a3226" strokeWidth="3" />}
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
