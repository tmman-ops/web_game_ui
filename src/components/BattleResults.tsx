import { useEffect, useId, useRef } from 'react';
import { useBattleLabels } from '../battle/labels';
import { battleStatistics, type BattleStatistics } from '../battle/statistics';
import type { Army, BattleState, CountryLike } from '../battle/types';

/** Mounted only after playback finishes, so precomputed outcomes cannot spoil the last strike. */
export function BattleResults({ roster, battle, countries }: {
  roster: readonly Army[]; battle: BattleState; countries: readonly CountryLike[];
}) {
  const L = useBattleLabels();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const stats = battleStatistics(roster, battle);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const metrics = ['committed', 'survivors', 'losses', 'kills', 'foodSpent'] as const;
  function table(rows: BattleStatistics[], players: boolean) {
    return <div className="battle-results__scroll" tabIndex={0} role="region" aria-label={L.t(players ? 'playerResults' : 'countryResults')}>
      <table><caption>{L.t(players ? 'playerResults' : 'countryResults')}</caption>
        <thead><tr><th scope="col">{L.t(players ? 'player' : 'country')}</th>
          {players && <th scope="col">{L.t('country')}</th>}
          {metrics.map(key => <th scope="col" key={key}>{L.t(key)}</th>)}</tr></thead>
        <tbody>{rows.map(r => {
          const country = countries.find(c => c.id === r.countryId);
          return <tr key={JSON.stringify([r.countryId, r.ownerId])}>
            <th scope="row">{players ? roster.find(a => a.ownerId === r.ownerId)?.ownerName ?? r.ownerId ?? L.t('garrison') : L.country(country)}</th>
            {players && <td>{L.country(country)}</td>}
            {metrics.map(key => <td key={key}>{L.num(r[key])}</td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>;
  }
  return <>
    <button className="btn" onClick={() => dialog.current?.showModal()}>{L.t('results')}</button>
    <dialog className="battle-results" ref={dialog} aria-labelledby={title}>
      <header><h2 id={title}>{L.t('results')}</h2>
        <button className="btn" autoFocus onClick={() => dialog.current?.close()}>{L.t('close')}</button></header>
      {battle.outcome && <p className="battle-results__verdict">{L.t('outcome', { side: L.side(battle.outcome.winner) })}
        {' · '}{L.t('round')} {battle.outcome.round}{' · '}
        {L.t(battle.outcome.reason === 'ELIMINATION' ? 'byElimination' : 'byRoundLimit')}</p>}
      <p className="hint battle-results__scroll-hint">{L.t('scrollTables')}</p>
      {table(stats.countries, false)}
      {table(stats.players, true)}
      <p className="hint">{L.t('resultHint')}</p>
    </dialog>
  </>;
}
