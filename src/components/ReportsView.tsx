import { useEffect, useState } from 'react';
import { api, type BattleReport, type Me, type World } from '../api';
import { useI18n } from '../i18n';
import { ErrorBlock, Loading } from './common';

export function ReportsView({ me, world }: { me: Me | null; world: World | null }) {
  const { locale, cityName, num, error, td } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [reports, setReports] = useState<BattleReport[]>([]);
  const [busy, setBusy] = useState(true);
  const [failure, setFailure] = useState('');
  const [more, setMore] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  async function load(before = 0) {
    setBusy(true); setFailure('');
    try {
      const page = await api.reports(before);
      setReports(old => before ? [...old, ...page.filter(r => !old.some(o => o.battleId === r.battleId))] : page);
      setMore(page.length === 50);
    } catch (e) { setFailure(error(e)); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, []);
  async function open(report: BattleReport) {
    setSelected(report.battleId === selected ? null : report.battleId);
    if (!report.read) try {
      await api.readReport(report.battleId);
      setReports(old => old.map(r => r.battleId === report.battleId ? { ...r, read: true } : r));
    } catch (e) { setFailure(error(e)); }
  }
  return <div className="page reports-page">
    <div className="page__head"><div><h1 className="page__title">{say('Battle reports', '戰報')}</h1>
      <p className="page__sub">{say('Your completed battles. Reports stay available after logout and server restarts.', '你的已完成戰鬥。登出或伺服器重啟後仍可查閱。')}</p></div>
      <button className="btn" disabled={busy} onClick={() => void load()}>{say('Refresh', '重新整理')}</button></div>
    {me && <section className="city-formation">
      <h2>{me.player.username} · {say('Level', '等級')} {me.player.level}</h2>
      <p>{say('Total kills', '累計擊殺')}: {num(me.player.kills)} / {num(me.player.nextLevelKills)} · {say('Daily money', '每日金錢')}: {num(me.player.dailyMoney)}</p>
      <p className="hint">{say('Rewards accrue once per UTC day, including offline days. Each next level needs twice the previous additional kills.', '每日以 UTC 結算獎勵，包含離線日數。每次升級所需的額外擊殺數為上次的兩倍。')}</p>
    </section>}
    {failure && <ErrorBlock message={failure} onRetry={() => void load()} />}
    {busy && <Loading label={say('Loading reports…', '載入戰報…')} />}
    {!busy && !failure && reports.length === 0 && <p className="city-formation">{say('No battle reports yet. A report arrives when a battle you participated in ends.', '尚無戰報。參與的戰鬥結束後將收到戰報。')}</p>}
    {reports.map(r => <section className="city-formation" key={r.battleId}>
      <button className="btn" aria-expanded={selected === r.battleId} onClick={() => void open(r)}>
        {!r.read && '● '}{cityName(world?.cities.find(c => c.id === r.cityId)) || r.cityId} · {r.won ? say('Victory', '勝利') : say('Defeat', '戰敗')} · #{r.battleId}
      </button>
      <p>{new Date(r.endedAt).toLocaleString(locale)} · {r.rounds} {say('rounds', '回合')} · {say('Your kills', '你的擊殺')}: {num(r.kills)}</p>
      {selected === r.battleId && <>
        <p>{r.reason === 'ROUND_LIMIT' ? say('Round limit reached', '達到回合上限') : say('Opposing force eliminated', '敵方軍隊已被消滅')} · {say('Player level', '玩家等級')}: {r.levelBefore} → {r.levelAfter}</p>
        <h3>{say('Country totals', '國家統計')}</h3>
        <div className="report-table" tabIndex={0} aria-label={say('Country totals, scroll for more columns', '國家統計，可橫向捲動查看欄位')}><table><thead><tr>{[say('Country', '國家'), say('Initial', '初始兵力'), say('Survivors', '存活'), say('Lost', '損失'), say('Kills', '擊殺')].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{r.countries.map(c => <tr key={c.countryId}><th>{c.countryId === 'neutral' ? say('Neutral', '中立') : world?.countries.find(w => w.id === c.countryId)?.[locale === 'en' ? 'name' : 'nameZh'] ?? c.countryId}</th><td>{num(c.soldiers)}</td><td>{num(c.survivors)}</td><td>{num(c.losses)}</td><td>{num(c.kills)}</td></tr>)}</tbody></table></div>
        <h3>{say('Your armies', '你的軍隊')}</h3>
        <p className="hint report-scroll-hint">{say('Scroll tables sideways to see all columns.', '橫向捲動表格可查看所有欄位。')}</p>
        <div className="report-table" tabIndex={0} aria-label={say('Your armies, scroll for more columns', '你的軍隊，可橫向捲動查看欄位')}><table><thead><tr>{[say('Leader', '將領'), say('Unit', '兵種'), say('Survivors', '存活'), say('Lost', '損失'), say('Kills', '擊殺'), say('Food used', '消耗糧食'), say('Level', '等級')].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{r.armies.map(a => <tr key={a.armyId}><th>{a.name}</th><td>{td(`unit.${a.type}`)}</td><td>{num(a.survivors)}</td><td>{num(a.losses)}</td><td>{num(a.kills)}</td><td>{num(a.foodUsed)}</td><td>{a.levelBefore} → {a.levelAfter}</td></tr>)}</tbody></table></div>
      </>}
    </section>)}
    {more && <button className="btn" disabled={busy} onClick={() => void load(reports.at(-1)!.battleId)}>{say('Older reports', '較早戰報')}</button>}
  </div>;
}
