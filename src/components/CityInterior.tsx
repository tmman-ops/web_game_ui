import type { CSSProperties } from 'react';
import type { City, World } from '../api';
import { useI18n } from '../i18n';

/** City navigation scene; decorative buildings never imply unimplemented actions. */
export function CityInterior({ city, world, hasLand, defenseLevel, onOutside, onLand, onTavern, onDefense }: {
  city: City; world: World; hasLand: boolean; defenseLevel?: number; onOutside: () => void; onLand: () => void; onTavern: () => void; onDefense: () => void;
}) {
  const { locale, cityName } = useI18n();
  const zh = locale !== 'en';
  const country = world.countries.find(c => c.id === city.countryId);
  const roads = world.routes.filter(r => r.from === city.id || r.to === city.id).length;
  return <section className="city-interior" style={{ '--city-banner': country?.color ?? '#8b8067' } as CSSProperties}>
    <div className="city-interior__summary">
      <span>{country ? (zh ? country.nameZh : country.name) : zh ? '中立城池' : 'Neutral city'}</span>
      <span>{city.multiplier * 100}% {zh ? '資源產量' : 'production'}</span>
      <span>{roads} {zh ? '條對外道路' : 'connecting roads'}</span>
      {defenseLevel !== undefined && <span>{zh ? '城防等級' : 'Defense level'} {defenseLevel}</span>}
      {city.battleActive && <strong role="status">🔥 {zh ? '城外戰鬥中' : 'Battle outside'}</strong>}
    </div>
    <div className="city-interior__scene">
      <svg viewBox="0 0 960 520" aria-hidden="true" className="city-interior__art">
        <defs>
          <linearGradient id="city-sky" x2="0" y2="1"><stop stopColor="#c9e5df"/><stop offset="1" stopColor="#f7efd4"/></linearGradient>
          <g id="city-tree"><path d="M0 0v35" stroke="#796849" strokeWidth="7"/><circle cy="-6" r="26" fill="#8aa77e"/><circle cx="-17" cy="2" r="17" fill="#b1c596"/><circle cx="13" cy="-13" r="17" fill="#aac397"/></g>
          <g id="city-house" stroke="#665d49" strokeWidth="2" strokeLinejoin="round">
            <path d="M-52 0h104v65H-52z" fill="#f4e4bc"/><path d="M-65 4L0-36 65 4z" fill="#697c78"/>
            <path d="M-59 4H59M-40-9H40M-21-22H21" fill="none" stroke="#a6b6a1"/>
            <path d="M-12 65V29h24v36" fill="#8e7252"/><path d="M-38 22h16v19h-16zM22 22h16v19H22z" fill="#c1d4bc"/>
          </g>
        </defs>
        <rect width="960" height="520" fill="url(#city-sky)"/>
        <circle cx="775" cy="77" r="34" fill="#fff4c9"/>
        <path d="M0 156L102 52l96 94L334 36l148 124L625 65l124 88L867 54l93 87v153H0z" fill="#b5c9b5"/>
        <path d="M0 187L159 100l143 101L430 98l138 110L739 99l221 100v159H0z" fill="#94afa1"/>
        <path d="M0 240Q480 130 960 240V520H0z" fill="#c4cc9e"/>
        <ellipse cx="480" cy="348" rx="399" ry="146" fill="#b2bc8d"/>
        <path d="M70 246Q480 153 890 246v43Q480 197 70 289z" fill="#c0b99f" stroke="#8b8b73" strokeWidth="3"/>
        <path d="M70 246Q480 153 890 246" fill="none" stroke="#e5dbbb" strokeWidth="12" strokeDasharray="25 13"/>
        <path d="M450 233L510 233 577 520H383z" fill="#e7d3ac"/>
        <path d="M191 336Q480 381 786 315" stroke="#e7d3ac" strokeWidth="45" fill="none"/>
        <path d="M467 264l-3 20m-5 23-4 24m-5 27-5 27m-6 27-6 27m-6 27-6 27" stroke="#cabb96" strokeWidth="3"/>
        <use href="#city-tree" x="112" y="291"/><use href="#city-tree" x="844" y="278"/>
        <use href="#city-house" transform="translate(238 248) scale(.8)"/>
        <use href="#city-house" transform="translate(720 239) scale(.85)"/>
        <use href="#city-house" transform="translate(810 353) scale(.7)"/>
        <g stroke="#655b46" strokeWidth="3" strokeLinejoin="round">
          <path d="M403 185h154v95H403z" fill="#f8e9c8"/>
          <path d="M384 189l96-53 96 53z" fill="#4e716d"/>
          <path d="M424 127h112v51H424z" fill="#f5e3ba"/>
          <path d="M404 131l76-47 76 47z" fill="#4e716d"/>
          {city.multiplier >= 1.5 && <><path d="M448 86h64v34h-64z" fill="#f5e3ba"/><path d="M432 88l48-34 48 34z" fill="#4e716d"/></>}
          <path d="M465 280v-53h30v53" fill="#80694f"/>
          <path d="M418 212h24v28h-24zM518 212h24v28h-24z" fill="#b7c8a5"/>
          <path d="M391 280h178v13H391z" fill="#d1c6a5"/>
          <path d="M589 144v138"/><path d="M591 145h35v56l-18-12-17 12z" fill="var(--city-banner)"/>
        </g>
        <g transform="translate(235 354)">
          <path d="M-98 23h196v47H-98z" fill="#baa879"/>
          <path d="M-94 33h188M-94 47h188M-94 61h188" stroke="#93a565" strokeWidth="7"/>
          <use href="#city-house" transform="translate(0 -43)"/>
          <path d="M-107 9v65m214-65v65M-107 16h214" fill="none" stroke="#887450" strokeWidth="5"/>
        </g>
        <g transform="translate(687 358)" stroke="#745f44" strokeWidth="2">
          <path d="M-60-8h120v52H-60z" fill="#e5c99c"/><path d="M-72-8l15-31H57L72-8z" fill="#b97660"/>
          <path d="M-45-38l-9 30m33-30-4 30m25-30v30m21-30 4 30m20-30 9 30" stroke="#ead7ae" strokeWidth="13"/>
          <path d="M-52 18H52" strokeWidth="6"/><circle cx="-28" cy="9" r="8" fill="#a5b278"/><circle cy="9" r="8" fill="#d7b56c"/>
        </g>
        <use href="#city-tree" x="116" y="413"/><use href="#city-tree" x="856" y="425"/>
        <path d="M0 459l374 22v39H0zM586 481l374-22v61H586z" fill="#b5ad93" stroke="#878773" strokeWidth="3"/>
        <path d="M0 459l374 22m212 0 374-22" stroke="#e3d8b9" strokeWidth="15" strokeDasharray="28 12"/>
        <g stroke="#665d49" strokeWidth="3"><path d="M375 428h210v92h-57v-60h-96v60h-57z" fill="#d4c5a4"/><path d="M357 431l123-49 123 49z" fill="#577570"/></g>
        <g fill="#f1d5a1" stroke="#675d48" strokeWidth="2">
          <circle cx="372" cy="332" r="7"/><path d="M367 340h10l4 16h-18z" fill="var(--city-banner)"/>
          <circle cx="553" cy="365" r="7"/><path d="M548 373h10l4 16h-18z" fill="#b87e63"/>
        </g>
      </svg>
      <button className="city-destination city-destination--defense" onClick={onDefense}><strong>{zh ? '城牆' : 'City wall'} · {zh ? '等級' : 'Level'} {defenseLevel ?? '…'} ↗</strong><span>{zh ? '城防建設 · 捐款' : 'City defense · Donate'}</span></button>
      <div className="city-interior__title"><span>{zh ? '城內巡覽' : 'WITHIN THE WALLS'}</span><h2>{cityName(city)}</h2><p>{zh ? '從廣場前往領地，或經城門到達城外。' : 'Visit your estate, or pass through the gate to the field.'}</p></div>
      <button className="city-destination city-destination--land" onClick={onLand}><strong>{zh ? '我的領地' : 'My land'} ↗</strong><span>{hasLand ? (zh ? '建造 · 資源 · 訓練' : 'Build · Resources · Training') : (zh ? '查看領地選項' : 'View land options')}</span></button>
      <button className="city-destination city-destination--tavern" onClick={onTavern}><strong>{zh ? '酒館' : 'Tavern'} ↗</strong><span>{zh ? '招募將領' : 'Recruit a leader'}</span></button>
      <button className="city-destination city-destination--outside" onClick={onOutside}><strong>{zh ? '前往城外' : 'City outside'} ↗</strong><span>{city.battleActive ? (zh ? '查看即時戰鬥' : 'View live battle') : (zh ? '軍隊 · 部署 · 行軍' : 'Armies · Deployment · March')}</span></button>
    </div>
    <p className="city-interior__foot">{zh ? '城內建築為導覽場景；實際建造與訓練請進入「我的領地」。' : 'An illustrated city hub. Manage actual buildings and training in My land.'}</p>
  </section>;
}
