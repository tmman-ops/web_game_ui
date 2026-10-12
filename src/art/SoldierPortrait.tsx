import { useId, type CSSProperties } from 'react';
import './soldiers.css';

// Weapon/forearm cut lines and shoulder pivots in the supplied 360×400 artwork.
// Both the original pixels and their country-colour mask move together.
const WEAPON_RIGS: Record<string, { pivot: string; cut: string }[]> = {
  INFANTRY: [
    { pivot: '149px 271px', cut: '65,90 106,90 124,254 149,256 153,285 127,294 139,378 127,380 111,295 97,292' },
    { pivot: '154px 267px', cut: '60,90 98,90 123,251 153,253 160,282 132,291 149,377 137,380 114,294 101,287' },
    { pivot: '169px 264px', cut: '45,60 122,60 144,166 131,219 140,249 169,247 174,283 141,295 154,376 142,380 124,292 111,286 105,203 45,203' },
    { pivot: '155px 262px', cut: '42,42 82,42 114,245 152,246 158,280 124,289 136,379 112,379 106,290 86,281' },
  ],
  CAVALRY: [
    { pivot: '150px 190px', cut: '38,60 76,60 128,179 150,179 156,207 140,219 163,307 151,309 118,224 106,209' },
    { pivot: '148px 189px', cut: '35,28 74,28 126,157 106,166 118,188 147,173 155,202 126,222 156,322 144,324 109,226 98,218' },
    { pivot: '148px 189px', cut: '30,0 68,0 126,106 92,101 113,179 150,174 155,205 125,224 156,329 144,331 107,226 94,215' },
    { pivot: '149px 189px', cut: '23,0 62,0 143,108 87,101 114,179 151,175 157,207 126,222 153,326 141,329 109,222 99,214' },
  ],
  ARCHER: [
    { pivot: '201px 262px', cut: '248,157 285,157 280,321 206,356 192,335 225,302 201,279 195,250 227,255 247,271' },
    { pivot: '130px 249px', cut: '134,232 200,222 309,247 309,284 158,283 121,266' },
    { pivot: '187px 230px', cut: '184,80 222,80 280,185 308,207 304,220 267,225 263,311 222,359 204,350 236,296 241,244 185,249 177,222 240,215 249,201 239,152' },
    { pivot: '199px 221px', cut: '219,79 249,79 296,181 330,194 330,207 295,213 289,286 263,333 246,326 267,269 272,231 197,242 191,214 267,211 274,184 254,132' },
  ],
};

/** Cutouts of the supplied 12-soldier illustration; only the fabric mask is tinted. */
export function SoldierPortrait({ type, tier, color, size, title, className = '', attacking = false }: {
  type: string; tier: number; color?: string; size?: number; title?: string; className?: string; attacking?: boolean;
}) {
  const id = useId();
  const asset = `/soldiers/${type.toLowerCase()}-${tier}`;
  const rig = attacking ? WEAPON_RIGS[type]?.[tier - 1] : undefined;
  const picture = <>
    <image href={`${asset}.png`} width="360" height="400" />
    <rect width="360" height="400" fill="var(--soldier-color)" mask={`url(#${id}-cloth)`} style={{ mixBlendMode: 'multiply' }} />
  </>;
  return <span className={`soldier-portrait soldier-portrait--${type.toLowerCase()} ${className}`} role={title ? 'img' : undefined}
    aria-label={title} aria-hidden={title ? undefined : true}
    style={{ width: size, height: size, '--soldier-color': color ?? 'var(--army-color, #77736a)' } as CSSProperties}>
    {rig ? <svg className="soldier-portrait__rig" viewBox="0 0 360 400" aria-hidden="true">
      <defs>
        <mask id={`${id}-cloth`} style={{ maskType: 'alpha' }}><image href={`${asset}-cloth.png`} width="360" height="400" /></mask>
        <mask id={`${id}-body`} style={{ maskType: 'alpha' }}><image href={`${asset}-body.png`} width="360" height="400" /></mask>
        <clipPath id={`${id}-weapon`}><polygon points={rig.cut} /></clipPath>
      </defs>
      <g className="soldier-portrait__stance">
        <g mask={`url(#${id}-body)`}>
          <image href={`${asset}-body.png`} width="360" height="400" />
          <rect width="360" height="400" fill="var(--soldier-color)" mask={`url(#${id}-cloth)`} style={{ mixBlendMode: 'multiply' }} />
        </g>
        <g className="soldier-portrait__weapon" style={{ transformOrigin: rig.pivot }}>
          <g clipPath={`url(#${id}-weapon)`}>{picture}</g>
        </g>
        {type === 'ARCHER' ? <g transform={`translate(0 ${[270, 253, 211, 199][tier - 1] - 211})`}>
          <g className="soldier-portrait__arrow">
            <path d="M238 211h72m-10-6 14 6-14 6m-58-6-7-5m7 5-7 5" fill="none" stroke="#563d22" strokeWidth="4" />
          </g>
        </g> : <path className="soldier-portrait__slash" d={type === 'CAVALRY'
          ? 'M270 152 355 162 270 168 350 178 270 173Z'
          : 'M155 80Q350 110 316 284Q327 153 155 80Z'} fill="#fff5cf" stroke="#d5a344" strokeWidth="3" />}
      </g>
    </svg> : <>
      <img src={`${asset}.png`} alt="" draggable={false} />
      <span className="soldier-portrait__cloth" style={{ maskImage: `url(${asset}-cloth.png)` }} />
    </>}
  </span>;
}
