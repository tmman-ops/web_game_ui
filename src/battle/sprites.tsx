export { SoldierPortrait as ChibiSoldier } from '../art/SoldierPortrait';

/** Small castle used for the city centre. */
export function CityIcon({ title }: { title?: string }) {
  return (
    <svg className="bcity" viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <ellipse cx={32} cy={56} rx={26} ry={5} fill="rgba(40,28,16,0.25)" />
      <path d="M10 26 h8 v-5 h4 v5 h6 v-5 h4 v5 h6 v-5 h4 v5 h8 v30 H10 Z" fill="#cdbb95" stroke="#6b5636" strokeWidth={1.5} />
      <path d="M24 26 V14 h16 v12" fill="#d9c9a4" stroke="#6b5636" strokeWidth={1.5} />
      <path d="M22 14 L32 4 L42 14 Z" fill="#b23a2e" stroke="#6b5636" strokeWidth={1.2} />
      <path d="M27 56 V44 Q32 37 37 44 V56 Z" fill="#4a3324" />
      <rect x={16} y={34} width={4} height={6} fill="#4a3324" />
      <rect x={44} y={34} width={4} height={6} fill="#4a3324" />
      <rect x={30} y={18} width={4} height={5} fill="#4a3324" />
    </svg>
  );
}

/** Route gate marker on the battlefield perimeter. */
export function GateIcon() {
  return (
    <svg className="bgate__icon" viewBox="0 0 32 32" aria-hidden="true">
      <rect x={4} y={10} width={4} height={20} fill="#8c4a32" />
      <rect x={24} y={10} width={4} height={20} fill="#8c4a32" />
      <path d="M1 8 Q16 3 31 8 V12 H1 Z" fill="#b23a2e" stroke="#5d2a1e" strokeWidth={1} />
      <rect x={3} y={15} width={26} height={2.5} fill="#8c4a32" />
    </svg>
  );
}
