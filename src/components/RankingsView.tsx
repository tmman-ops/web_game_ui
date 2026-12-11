import { useEffect, useState } from 'react';
import { request, type World } from '../api';
import { useI18n } from '../i18n';

type Entry = { id: string; name: string; nameZh: string; countryId: string; kills: number; soldiers: number };
type Rankings = Record<'players' | 'alliances' | 'countries', Entry[]>;

export function RankingsView({ world }: { world: World | null }) {
  const { locale, num, countryName } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [tab, setTab] = useState<keyof Rankings>('players');
  const [data, setData] = useState<Rankings | null>(null);
  const [failure, setFailure] = useState('');
  const [countryMetric, setCountryMetric] = useState<'kills'|'soldiers'>('soldiers');
  const [archives,setArchives]=useState<{id:string;rankings:Rankings}[]>([]);
  const [season,setSeason]=useState('');
  useEffect(()=>{void request<{id:string;rankings:Rankings}[]>('GET','/api/seasons').then(setArchives).catch(()=>{});},[]);
  const shown=season?archives.find(a=>a.id===season)?.rankings??null:data;
  const metric=tab==='countries'?countryMetric:'kills';
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const next = await request<Rankings>('GET', '/api/rankings');
        if (active) { setData(next); setFailure(''); }
      } catch { if (active) setFailure(locale === 'en' ? 'Unable to refresh rankings.' : '無法更新排行榜。'); }
    };
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [locale]);
  const labels = { players: say('Players', '玩家'), alliances: say('Alliances', '聯盟'), countries: say('Countries', '國家') };
  return <section className="view">
    <h2>{say('World rankings', '世界排行榜')}</h2>
    <label className="field">{say('Season','賽季')}<select className="select" value={season} onChange={e=>setSeason(e.target.value)}><option value="">{say('Current season','本賽季')}</option>{archives.map(a=><option key={a.id}>{a.id}</option>)}</select></label>
    <p className="hint">{say('Players and alliances rank by kills; countries can rank by soldiers or kills. Refreshes every 30 seconds. Equal scores share a rank.', '玩家與聯盟依擊殺數排名，國家可依兵力或擊殺數排名。每 30 秒更新，同分並列。')}</p>
    <p className="hint">{say('Alliance scores count kills earned for that alliance; country scores sum current members’ lifetime kills.', '聯盟採計為該聯盟取得的擊殺數；國家採計目前所屬玩家的累計擊殺數。')}</p>
    <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
      {(Object.keys(labels) as (keyof Rankings)[]).map(key => <button key={key} className={tab === key ? 'btn btn--primary' : 'btn'} aria-pressed={tab === key} onClick={() => setTab(key)}>{labels[key]}</button>)}
    </div>
    {failure && <p role="alert" className="error">{failure}</p>}
    {tab==='countries' && <label className="field">{say('Rank by', '排名依據')}<select className="select" value={countryMetric} onChange={e=>setCountryMetric(e.target.value as 'kills'|'soldiers')}><option value="soldiers">{say('Soldiers (armies + reserves)', '兵力（軍隊＋預備兵）')}</option><option value="kills">{say('Kills','擊殺')}</option></select></label>}
    {!shown ? <p>{say('Loading…', '載入中…')}</p> : <div style={{ overflowX: 'auto' }}><table className="table">
      <thead><tr><th>{say('Rank', '排名')}</th><th>{say('Name', '名稱')}</th><th>{say('Country', '國家')}</th><th>{say('Soldiers killed', '士兵擊殺數')}</th>{tab==='countries'&&<th>{say('Soldiers','兵力')}</th>}</tr></thead>
      <tbody>{[...shown[tab]].sort((a,b)=>b[metric]-a[metric]).map((entry, index, rows) => {
        const country = world?.countries.find(c => c.id === entry.countryId);
        const rank = rows.findIndex(e => e[metric] === entry[metric]) + 1;
        return <tr key={entry.id}><td>{rank || index + 1}</td><th>{locale === 'en' ? entry.name : entry.nameZh}</th><td>{country ? countryName(country) : say('No country', '未有所屬國家')}</td><td className="num">{num(entry.kills)}</td>{tab==='countries'&&<td className="num">{num(entry.soldiers)}</td>}</tr>;
      })}</tbody>
    </table>{shown[tab].length === 0 && <p>{say('No entries yet.', '尚無紀錄。')}</p>}</div>}
  </section>;
}
