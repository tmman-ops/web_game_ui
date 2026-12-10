import { useId, useRef } from 'react';
import { useI18n } from '../i18n';
import { roundStatistics, type StatisticsState } from '../battle/statistics';
import type { Army, CountryLike } from '../battle/types';

export function BattleRoundStats({ roster, battle, countries }: { roster: readonly Army[]; battle: StatisticsState; countries: readonly CountryLike[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { locale, num } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const stats = roundStatistics(roster, battle);
  return <>
    <button className="btn" onClick={() => dialog.current?.showModal()}>{say('Round statistics', '本回合戰況')}</button>
    <dialog className="battle-results" ref={dialog} aria-labelledby={title}>
      <header><h2 id={title}>{say('Round', '回合')} {stats.round} · {say('Battle statistics', '戰鬥統計')}</h2>
        <button className="btn" autoFocus onClick={() => dialog.current?.close()}>{say('Close', '關閉')}</button></header>
      <p className="hint">{say('Updates with the battle. Pending reinforcements are excluded. Losses and kills below are for this round only.', '隨戰鬥即時更新，不含等待入場的增援。以下傷亡與擊殺僅計算本回合。')}</p>
      <div className="battle-results__scroll"><table><thead><tr>
        {[say('Country', '國家'), say('Total committed', '累計參戰兵力'), say('Remaining soldiers', '剩餘兵力'), say('Round losses', '本回合陣亡'), say('Round kills', '本回合擊殺')].map(t => <th key={t}>{t}</th>)}
      </tr></thead><tbody>{stats.countries.map(row => {
        const country = countries.find(c => c.id === row.countryId);
        return <tr key={row.countryId}><th><span className="bgrid__swatch" style={{ background: country?.color }} />{country ? locale === 'en' ? country.name : country.nameZh : row.countryId}</th>
          <td>{num(row.committed)}</td><td>{num(row.survivors)}</td><td>{num(row.roundLosses)}</td><td>{num(row.roundKills)}</td></tr>;
      })}</tbody></table></div>
    </dialog>
  </>;
}
