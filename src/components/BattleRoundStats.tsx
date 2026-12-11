import { useId, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import type { StatisticsState } from '../battle/statistics';
import type { Army, CountryLike } from '../battle/types';

export function BattleRoundStats({ battle, countries }: { roster: readonly Army[]; battle: StatisticsState; countries: readonly CountryLike[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { locale, num } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [selected, setSelected] = useState(0);
  const results = battle.completedRounds ?? [];
  const stats = results.find(r => r.round === selected) ?? results.at(-1);
  return <>
    <button className="btn battle-stats-launch" onClick={() => dialog.current?.showModal()}>{say('Round results', '回合結算')}{stats ? ` · ${stats.round}` : ''}</button>
    <dialog className="battle-results battle-round-results" ref={dialog} aria-labelledby={title}>
      <header><h2 id={title}>{say('Round', '回合')} {stats?.round ?? '—'} · {say('Battle statistics', '戰鬥統計')}</h2>
        <button className="btn" autoFocus onClick={() => dialog.current?.close()}>{say('Close', '關閉')}</button></header>
      <p className="hint">{say('Final results recorded by the server after every army has acted, or the battle ends. These totals do not change during the next round. Pending reinforcements are excluded.', '所有軍隊行動完畢或戰鬥結束後，由伺服器記錄該回合結算。下一回合進行時，數字不會改變。不含尚未入場的增援。')}</p>
      {stats ? <label>{say('Completed round', '已結算回合')} <select value={stats.round} onChange={e => setSelected(Number(e.target.value))}>{results.map(r => <option key={r.round} value={r.round}>{r.round}</option>)}</select></label> : <p role="status">{say('Waiting for the first round result.', '等待第一筆回合結算。')}</p>}
      <div className="battle-results__scroll"><table><thead><tr>
        {[say('Country', '國家'), say('Round starting soldiers', '回合開始兵力'), say('Round ending soldiers', '回合結束兵力'), say('Round losses', '本回合陣亡'), say('Round kills', '本回合擊殺')].map(t => <th key={t}>{t}</th>)}
      </tr></thead><tbody>{(stats?.countries ?? []).map(row => {
        const country = countries.find(c => c.id === row.countryId);
        return <tr key={row.countryId}><th><span className="bgrid__swatch" style={{ background: country?.color }} />{country ? locale === 'en' ? country.name : country.nameZh : row.countryId}</th>
          <td>{num(row.committed)}</td><td>{num(row.survivors)}</td><td>{num(row.roundLosses)}</td><td>{num(row.roundKills)}</td></tr>;
      })}</tbody></table></div>
    </dialog>
  </>;
}
