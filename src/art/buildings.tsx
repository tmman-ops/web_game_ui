// Original isometric building artwork drawn with SVG primitives.
// Coordinates: (u, v) on the ground plane, z up. Projection is 2:1 isometric.
import type { ReactNode } from 'react';

type Pt = [number, number];

export function P(u: number, v: number, z = 0): Pt {
  return [u - v, (u + v) / 2 - z];
}

function pts(list: Pt[]): string {
  return list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function shade(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => {
    const c = (n >> shift) & 255;
    const v = factor >= 1 ? c + (255 - c) * (factor - 1) : c * factor;
    return Math.max(0, Math.min(255, Math.round(v)));
  };
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

const INK = '#3a2e22';
const SW = 0.9;

function Poly({ points, fill, stroke = INK, sw = SW }: { points: Pt[]; fill: string; stroke?: string; sw?: number }) {
  return <polygon points={pts(points)} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />;
}

function Box({ u, v, du, dv, h, z = 0, color, top }: { u: number; v: number; du: number; dv: number; h: number; z?: number; color: string; top?: string }) {
  const u1 = u + du;
  const v1 = v + dv;
  return (
    <g>
      <Poly points={[P(u, v1, z), P(u1, v1, z), P(u1, v1, z + h), P(u, v1, z + h)]} fill={shade(color, 0.78)} />
      <Poly points={[P(u1, v, z), P(u1, v1, z), P(u1, v1, z + h), P(u1, v, z + h)]} fill={shade(color, 0.92)} />
      <Poly points={[P(u, v, z + h), P(u1, v, z + h), P(u1, v1, z + h), P(u, v1, z + h)]} fill={top ?? shade(color, 1.12)} />
    </g>
  );
}

/** Gable roof with its ridge running along the u axis. */
function GableU({ u, v, du, dv, h, rise, color, o = 2 }: { u: number; v: number; du: number; dv: number; h: number; rise: number; color: string; o?: number }) {
  const u0 = u - o;
  const u1 = u + du + o;
  const v0 = v - o;
  const v1 = v + dv + o;
  const vm = v + dv / 2;
  return (
    <g>
      <Poly points={[P(u0, v0, h), P(u1, v0, h), P(u1, vm, h + rise), P(u0, vm, h + rise)]} fill={shade(color, 1.1)} />
      <Poly points={[P(u + du, v, h), P(u + du, v + dv, h), P(u + du, vm, h + rise)]} fill={shade(color, 1.35)} />
      <Poly points={[P(u0, v1, h), P(u1, v1, h), P(u1, vm, h + rise), P(u0, vm, h + rise)]} fill={shade(color, 0.85)} />
    </g>
  );
}

/** Gable roof with its ridge running along the v axis. */
function GableV({ u, v, du, dv, h, rise, color, o = 2 }: { u: number; v: number; du: number; dv: number; h: number; rise: number; color: string; o?: number }) {
  const u0 = u - o;
  const u1 = u + du + o;
  const v0 = v - o;
  const v1 = v + dv + o;
  const um = u + du / 2;
  return (
    <g>
      <Poly points={[P(u0, v0, h), P(u0, v1, h), P(um, v1, h + rise), P(um, v0, h + rise)]} fill={shade(color, 1.05)} />
      <Poly points={[P(u, v + dv, h), P(u + du, v + dv, h), P(um, v + dv, h + rise)]} fill={shade(color, 1.3)} />
      <Poly points={[P(u1, v0, h), P(u1, v1, h), P(um, v1, h + rise), P(um, v0, h + rise)]} fill={shade(color, 0.9)} />
    </g>
  );
}

function Pyramid({ u, v, du, dv, h, rise, color, o = 3 }: { u: number; v: number; du: number; dv: number; h: number; rise: number; color: string; o?: number }) {
  const u0 = u - o;
  const v0 = v - o;
  const u1 = u + du + o;
  const v1 = v + dv + o;
  const apex = P(u + du / 2, v + dv / 2, h + rise);
  return (
    <g>
      <Poly points={[P(u0, v1, h), P(u1, v1, h), apex]} fill={shade(color, 0.85)} />
      <Poly points={[P(u1, v0, h), P(u1, v1, h), apex]} fill={shade(color, 1.1)} />
    </g>
  );
}

function Line({ a, b, color = INK, w = 1.2 }: { a: Pt; b: Pt; color?: string; w?: number }) {
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={w} strokeLinecap="round" />;
}

function Pine({ u, v, s = 1 }: { u: number; v: number; s?: number }) {
  const [x, y] = P(u, v);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-1.2} y={-5} width={2.4} height={5} fill="#5a3a1e" />
      <path d="M0 -24 L7 -12 L3.5 -12 L9 -4 L-9 -4 L-3.5 -12 L-7 -12 Z" fill="#3d6b47" stroke="#22412b" strokeWidth={0.8} strokeLinejoin="round" />
      <path d="M0 -24 L7 -12 L3.5 -12 L9 -4 L0 -4 Z" fill="#2f5839" />
    </g>
  );
}

function Pennant({ u, v, z, color = '#b23a2e' }: { u: number; v: number; z: number; color?: string }) {
  const base = P(u, v, z);
  const top = P(u, v, z + 18);
  return (
    <g>
      <Line a={base} b={top} w={1.3} />
      <path d={`M${top[0]} ${top[1]} l10 3 -10 4 z`} fill={color} stroke={INK} strokeWidth={0.7} />
    </g>
  );
}

function Log({ u, v0, v1, z }: { u: number; v0: number; v1: number; z: number }) {
  const a = P(u, v0, z);
  const b = P(u, v1, z);
  return (
    <g>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#5a3a1e" strokeWidth={6.6} strokeLinecap="butt" />
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#9a6a3c" strokeWidth={5} strokeLinecap="butt" />
      <ellipse cx={b[0]} cy={b[1]} rx={2.6} ry={3.1} fill="#e2c08c" stroke="#5a3a1e" strokeWidth={0.8} />
    </g>
  );
}

function Lumberyard({ level }: { level: number }) {
  return (
    <g>
      <Pine u={-26} v={-30} s={1.05} />
      <Pine u={-10} v={-32} s={0.85} />
      <Box u={-26} v={-22} du={22} dv={20} h={13} color="#b98b57" />
      <GableU u={-26} v={-22} du={22} dv={20} h={13} rise={10} color="#7b4a2a" />
      <Poly points={[P(-18, -2, 0), P(-12, -2, 0), P(-12, -2, 8), P(-18, -2, 8)]} fill="#4a3220" />
      <Log u={8} v0={-6} v1={18} z={3} />
      <Log u={15} v0={-6} v1={18} z={3} />
      <Log u={22} v0={-6} v1={18} z={3} />
      <Log u={11.5} v0={-6} v1={18} z={9} />
      <Log u={18.5} v0={-6} v1={18} z={9} />
      {level >= 3 && <Log u={15} v0={-6} v1={18} z={15} />}
      {level >= 2 && <Pine u={24} v={-24} s={0.8} />}
    </g>
  );
}

function IronMine({ level }: { level: number }) {
  const mound: Pt[] = [P(-30, 8), P(-30, -18, 4), P(-20, -30, 10), P(0, -30, 20), P(18, -28, 12), P(24, -12, 4), P(10, 8), P(-10, 12)];
  return (
    <g>
      <Poly points={mound} fill="#8f8a80" />
      <Poly points={[P(-20, -30, 10), P(0, -30, 20), P(18, -28, 12), P(0, -10, 26)]} fill="#a7a299" />
      <Poly points={[P(0, -10, 26), P(18, -28, 12), P(24, -12, 4), P(10, 8)]} fill="#7c776d" />
      {/* tunnel */}
      <path d={`M${P(-12, 10)[0]} ${P(-12, 10)[1]} l0 -12 q7 -9 14 -4 l0 12 z`} fill="#2a2420" stroke={INK} strokeWidth={1} />
      <path d={`M${P(-13, 11)[0]} ${P(-13, 11)[1]} l0 -13 m0 0 q7 -10 16 -5 m0 0 l0 13`} fill="none" stroke="#7b4a2a" strokeWidth={2.4} />
      {/* rails and cart */}
      <Line a={P(-4, 12)} b={P(22, 22)} color="#5d666e" w={1.2} />
      <Line a={P(-8, 16)} b={P(18, 26)} color="#5d666e" w={1.2} />
      <Box u={8} v={14} du={9} dv={7} h={6} z={1} color="#6b4a2c" top="#4a4440" />
      <circle cx={P(12, 17, 8)[0]} cy={P(12, 17, 8)[1]} r={1.6} fill="#c4ccd2" />
      <circle cx={P(14, 18, 8)[0] + 2} cy={P(14, 18, 8)[1]} r={1.3} fill="#9aa4ac" />
      {level >= 3 && <Box u={18} v={-6} du={8} dv={8} h={14} color="#7b4a2a" />}
      {level >= 3 && <Pyramid u={18} v={-6} du={8} dv={8} h={14} rise={6} color="#4f5a5e" o={1} />}
    </g>
  );
}

function Farm({ level }: { level: number }) {
  const rows: ReactNode[] = [];
  for (let i = 0; i < 6; i++) {
    const v = -28 + i * 9;
    rows.push(<Line key={i} a={P(-30, v + 4)} b={P(8, v + 4)} color="#a67f26" w={1.4} />);
  }
  return (
    <g>
      <Poly points={[P(-30, -30), P(8, -30), P(8, 26), P(-30, 26)]} fill="#d9b450" stroke="#8e6f22" />
      {rows}
      {level >= 2 && <Poly points={[P(-30, 12), P(8, 12), P(8, 26), P(-30, 26)]} fill="#8db35a" stroke="#5f7e36" />}
      <Box u={13} v={-14} du={15} dv={20} h={13} color="#a8432f" />
      <GableV u={13} v={-14} du={15} dv={20} h={13} rise={9} color="#5a3a2a" />
      <rect x={P(20.5, 6)[0] - 3} y={P(20.5, 6)[1] - 10} width={6} height={9} fill="#f0e2c4" stroke={INK} strokeWidth={0.8} />
      <ellipse cx={P(22, 18)[0]} cy={P(22, 18)[1] - 4} rx={5} ry={5} fill="#e3c05e" stroke="#8e6f22" strokeWidth={0.9} />
      {level >= 3 && <ellipse cx={P(14, 22)[0]} cy={P(14, 22)[1] - 3} rx={4} ry={4} fill="#e3c05e" stroke="#8e6f22" strokeWidth={0.9} />}
    </g>
  );
}

function Stall({ u, v, color }: { u: number; v: number; color: string }) {
  const posts: Pt[][] = [
    [P(u, v + 12), P(u, v + 12, 14)],
    [P(u + 12, v + 12), P(u + 12, v + 12, 14)],
    [P(u + 12, v), P(u + 12, v, 14)],
  ];
  return (
    <g>
      <Box u={u} v={v} du={12} dv={12} h={6} color="#b98b57" />
      {posts.map(([a, b], i) => (
        <Line key={i} a={a} b={b} w={1.2} />
      ))}
      <Poly points={[P(u - 2, v - 2, 18), P(u + 14, v - 2, 18), P(u + 14, v + 14, 13), P(u - 2, v + 14, 13)]} fill={color} />
      {[0, 1, 2, 3].map((i) => (
        <Poly key={i} points={[P(u - 2 + i * 4, v - 2, 18), P(u + i * 4, v - 2, 18), P(u + i * 4, v + 14, 13), P(u - 2 + i * 4, v + 14, 13)]} fill="#f3e6c8" sw={0.4} />
      ))}
    </g>
  );
}

function Market({ level }: { level: number }) {
  const pole = P(-4, -4);
  const top = P(-4, -4, 34);
  return (
    <g>
      <Poly points={[P(-30, -30), P(28, -30), P(28, 28), P(-30, 28)]} fill="#cdb894" stroke="#9c855f" />
      <Stall u={-26} v={-24} color="#c4553b" />
      <Stall u={6} v={-24} color="#3e6fa8" />
      <Stall u={-26} v={6} color="#c8973b" />
      {level >= 2 && <Stall u={6} v={6} color="#3f8a68" />}
      <Line a={pole} b={top} w={1.5} />
      <path d={`M${top[0]} ${top[1]} h12 v10 h-12 z`} fill="#b23a2e" stroke={INK} strokeWidth={0.8} />
      <circle cx={top[0] + 6} cy={top[1] + 5} r={3} fill="#d6a843" stroke="#7a5418" strokeWidth={0.7} />
      <rect x={top[0] + 5} y={top[1] + 4} width={2} height={2} fill="#b23a2e" />
    </g>
  );
}

function Warehouse({ level }: { level: number }) {
  return (
    <g>
      <Box u={-28} v={-22} du={50} dv={26} h={level >= 3 ? 20 : 16} color="#cdb894" />
      <GableU u={-28} v={-22} du={50} dv={26} h={level >= 3 ? 20 : 16} rise={11} color="#4f5a5e" />
      {[-20, -4, 12].map((u) => {
        const [x, y] = P(u, 4);
        return <path key={u} d={`M${x} ${y} l0 -11 l8 4 l0 11 z`} fill="#6b4a2c" stroke={INK} strokeWidth={0.8} />;
      })}
      <Box u={10} v={10} du={8} dv={8} h={7} color="#a77a4a" />
      <Box u={20} v={12} du={7} dv={7} h={6} color="#b88c58" />
      {level >= 2 && <Box u={12} v={12} du={6} dv={6} h={5} z={7} color="#c49a62" />}
    </g>
  );
}

function InfantryBarracks({ level }: { level: number }) {
  const h = level >= 3 ? 17 : 14;
  return (
    <g>
      <Poly points={[P(-30, -30), P(28, -30), P(28, 28), P(-30, 28)]} fill="#c9b48b" stroke="#9c855f" />
      <Box u={-26} v={-26} du={36} dv={22} h={h} color="#e2d6bc" />
      <GableU u={-26} v={-26} du={36} dv={22} h={h} rise={11} color="#3f7a5f" o={3} />
      {[-18, -6, 4].map((u) => {
        const [x, y] = P(u, -4);
        return <rect key={u} x={x - 2} y={y - 9} width={4} height={6} fill="#5a4630" />;
      })}
      {/* weapon rack */}
      {[0, 4, 8, 12].map((d) => (
        <Line key={d} a={P(14 + d, 12)} b={P(14 + d, 12, 20)} color="#5a3a1e" w={1.2} />
      ))}
      <Line a={P(13, 12, 8)} b={P(27, 12, 8)} color="#5a3a1e" w={1.6} />
      <Pennant u={14} v={-22} z={0} color="#b23a2e" />
      {level >= 2 && <Box u={-24} v={8} du={10} dv={10} h={9} color="#e2d6bc" />}
      {level >= 2 && <Pyramid u={-24} v={8} du={10} dv={10} h={9} rise={7} color="#3f7a5f" o={1.5} />}
    </g>
  );
}

function CavalryBarracks({ level }: { level: number }) {
  return (
    <g>
      <Poly points={[P(-30, -30), P(28, -30), P(28, 28), P(-30, 28)]} fill="#c6b07c" stroke="#9c855f" />
      <Box u={-28} v={-26} du={46} dv={18} h={13} color="#b98b57" />
      <GableU u={-28} v={-26} du={46} dv={18} h={13} rise={9} color="#b08d4a" />
      {[-24, -12, 0, 12].map((u) => (
        <Poly key={u} points={[P(u, -8, 0), P(u + 7, -8, 0), P(u + 7, -8, 7), P(u + 3.5, -8, 9.5), P(u, -8, 7)]} fill="#3a2a1c" />
      ))}
      {/* fence */}
      {[-24, -14, -4, 6, 16].map((u) => (
        <Line key={u} a={P(u, 22)} b={P(u, 22, 7)} color="#6b4a2c" w={1.3} />
      ))}
      <Line a={P(-25, 22, 5)} b={P(18, 22, 5)} color="#6b4a2c" w={1.3} />
      <Line a={P(18, 22, 5)} b={P(18, 0, 5)} color="#6b4a2c" w={1.3} />
      <ellipse cx={P(10, 8)[0]} cy={P(10, 8)[1] - 3} rx={5} ry={4} fill="#e3c05e" stroke="#8e6f22" strokeWidth={0.8} />
      {/* horseshoe sign */}
      <path d={`M${P(18, -8, 20)[0] - 3} ${P(18, -8, 20)[1]} a3 3 0 1 1 6 0`} fill="none" stroke="#d6a843" strokeWidth={2} transform={`translate(0 -2)`} />
      {level >= 3 && <Pennant u={-28} v={-26} z={13} color="#3e6fa8" />}
    </g>
  );
}

function Target({ u, v }: { u: number; v: number }) {
  const [x, y] = P(u, v);
  return (
    <g>
      <Line a={[x - 3, y]} b={[x - 3, y - 6]} color="#5a3a1e" w={1.4} />
      <Line a={[x + 3, y]} b={[x + 3, y - 6]} color="#5a3a1e" w={1.4} />
      <ellipse cx={x} cy={y - 12} rx={6} ry={7} fill="#f3e6c8" stroke={INK} strokeWidth={0.9} />
      <ellipse cx={x} cy={y - 12} rx={4} ry={4.7} fill="#c4553b" />
      <ellipse cx={x} cy={y - 12} rx={1.8} ry={2.1} fill="#d6a843" />
    </g>
  );
}

function ArcheryRange({ level }: { level: number }) {
  return (
    <g>
      <Poly points={[P(-30, -30), P(28, -30), P(28, 28), P(-30, 28)]} fill="#a9c27a" stroke="#6f8a45" />
      <Line a={P(-30, -2)} b={P(28, -2)} color="#e9dfc4" w={1} />
      {/* pavilion */}
      {[
        [-26, -26],
        [-10, -26],
        [-10, -12],
        [-26, -12],
      ].map(([u, v]) => (
        <Line key={`${u}${v}`} a={P(u, v)} b={P(u, v, 14)} color="#7b2e22" w={1.6} />
      ))}
      <Box u={-26} v={-26} du={16} dv={14} h={3} color="#b98b57" />
      <Pyramid u={-26} v={-26} du={16} dv={14} h={14} rise={10} color="#7b2e22" o={3} />
      <Target u={14} v={0} />
      <Target u={20} v={14} />
      {level >= 2 && <Target u={4} v={18} />}
      {level >= 3 && <Pennant u={-10} v={-26} z={24} color="#c8973b" />}
    </g>
  );
}

/** Technology academy: a study hall with an observatory tower and armillary sphere. */
function Technology({ level }: { level: number }) {
  const towerH = level >= 3 ? 30 : 26;
  const sphere = P(15, -17, towerH + 14);
  return (
    <g>
      <Poly points={[P(-30, -30), P(28, -30), P(28, 28), P(-30, 28)]} fill="#d3c6a4" stroke="#9c855f" />
      {/* stone path */}
      <Poly points={[P(-14, 4), P(-6, 4), P(-6, 28), P(-14, 28)]} fill="#e9dfc4" stroke="#b5a27c" sw={0.6} />
      {/* study hall */}
      <Box u={-28} v={-18} du={30} dv={22} h={14} color="#e6dcc4" />
      <GableU u={-28} v={-18} du={30} dv={22} h={14} rise={10} color="#3e5a8a" o={3} />
      {[-22, -12].map((u) => {
        const [x, y] = P(u, 4);
        return <rect key={u} x={x - 2.4} y={y - 10} width={4.8} height={6} fill="#f2d68e" stroke={INK} strokeWidth={0.6} />;
      })}
      <Poly points={[P(-6, 4, 0), P(-1, 4, 0), P(-1, 4, 8), P(-6, 4, 8)]} fill="#5a4630" />
      {/* observatory tower */}
      <Box u={8} v={-24} du={14} dv={14} h={towerH} color="#d9cdb0" />
      <Box u={7} v={-25} du={16} dv={16} h={3} z={towerH} color="#3e5a8a" />
      {/* armillary sphere */}
      <Line a={P(15, -17, towerH + 3)} b={P(15, -17, towerH + 8)} color="#7a5418" w={1.6} />
      <ellipse cx={sphere[0]} cy={sphere[1]} rx={6.5} ry={6.5} fill="none" stroke="#c8973b" strokeWidth={1.6} />
      <ellipse cx={sphere[0]} cy={sphere[1]} rx={6.5} ry={2.4} fill="none" stroke="#c8973b" strokeWidth={1.3} />
      <ellipse cx={sphere[0]} cy={sphere[1]} rx={2.4} ry={6.5} fill="none" stroke="#a87a22" strokeWidth={1.1} transform={`rotate(-30 ${sphere[0]} ${sphere[1]})`} />
      <circle cx={sphere[0]} cy={sphere[1]} r={1.8} fill="#3e5a8a" />
      {/* scroll rack */}
      {level >= 2 && (
        <g>
          <Box u={10} v={6} du={14} dv={6} h={9} color="#8a5a32" />
          {[12, 16, 20].map((u) => {
            const [x, y] = P(u, 12, 6);
            return <circle key={u} cx={x} cy={y} r={1.9} fill="#f3e6c8" stroke="#7a5418" strokeWidth={0.6} />;
          })}
        </g>
      )}
      {level >= 3 && <Pennant u={-28} v={-18} z={14} color="#3e5a8a" />}
    </g>
  );
}

export function BuildingArt({ type, level }: { type: string; level: number }) {
  switch (type) {
    case 'LUMBERYARD':
      return <Lumberyard level={level} />;
    case 'IRON_MINE':
      return <IronMine level={level} />;
    case 'FARM':
      return <Farm level={level} />;
    case 'MARKET':
      return <Market level={level} />;
    case 'WAREHOUSE':
      return <Warehouse level={level} />;
    case 'INFANTRY_BARRACKS':
      return <InfantryBarracks level={level} />;
    case 'CAVALRY_BARRACKS':
      return <CavalryBarracks level={level} />;
    case 'ARCHERY_RANGE':
      return <ArcheryRange level={level} />;
    case 'TECHNOLOGY':
      return <Technology level={level} />;
    default:
      return (
        <g>
          <Box u={-14} v={-14} du={28} dv={28} h={12} color="#b4aa94" />
        </g>
      );
  }
}

/** Standalone thumbnail of a building (used in lists and inspectors). */
export function BuildingThumb({ type, level = 1, size = 56, title }: { type: string; level?: number; size?: number; title?: string }) {
  const tile: Pt[] = [P(-37.5, -37.5), P(37.5, -37.5), P(37.5, 37.5), P(-37.5, 37.5)];
  return (
    <svg width={size} height={size * 0.8} viewBox="-78 -68 156 124" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} focusable="false">
      {title ? <title>{title}</title> : null}
      <polygon points={pts(tile)} fill="#8fb26a" stroke="#5f7e43" strokeWidth={1.2} />
      <BuildingArt type={type} level={level} />
    </svg>
  );
}

export const TILE_POINTS = (half = 37.5): Pt[] => [P(-half, -half), P(half, -half), P(half, half), P(-half, half)];
export { pts as pointsToString };
