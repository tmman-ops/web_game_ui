import { useEffect, useState } from 'react';
import { api, type CityArmy, type Me, type World } from '../api';
import { useI18n } from '../i18n';
import { useNow } from './common';

export function TroopMovements({ me, world, onOpenCity }: { me: Me; world: World; onOpenCity: (id: string) => void }) {
  const { locale, cityName, td, error } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [armies, setArmies] = useState<CityArmy[]>([]);
  const [failure, setFailure] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const now = useNow();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try { const next = await api.armies(); if (!stopped) { setArmies(next); setFailure(''); } }
      catch (e) { if (!stopped) setFailure(error(e)); }
      finally { if (!stopped) timer = setTimeout(load, 3000); }
    }
    void load();
    return () => { stopped = true; clearTimeout(timer); };
  }, [me.player.id, error]);
  const own = armies.filter(a => a.ownerId === me.player.id);
  const moving = own.filter(a => a.arrivesAt && Date.parse(a.arrivesAt) > now);
  const detail = own.find(a => a.id === selected);
  const leader = me.leaders.find(l => l.id === detail?.leaderId);
  return <aside className="troop-movements" aria-label={say('Your moving troops', '你的行軍部隊')}>
    <h2>{say('Your moving troops', '你的行軍部隊')} · {moving.length}</h2>
    {failure && <p role="alert">{failure}</p>}
    {!moving.length && <p>{say('No armies moving.', '目前沒有行軍部隊。')}</p>}
    <ul>{moving.map(a => <li key={a.id}>
      <button className="btn btn--small" onClick={() => setSelected(a.id)}>{a.name}</button>{' → '}
      <button className="btn btn--small" onClick={() => onOpenCity(a.destinationCityId ?? a.cityId)}>{cityName(world.cities.find(c => c.id === (a.destinationCityId ?? a.cityId)))}</button>
      <small>{a.departsAt && Date.parse(a.departsAt) > now ? say('Waiting to depart', '等待出發') : a.destinationCityId ? say('Marching', '行軍中') : say('Repositioning', '調整位置中')}
        {' · '}{say('Arrival', '抵達')}: {new Date(a.arrivesAt!).toLocaleTimeString()}</small>
    </li>)}</ul>
    {detail && <dialog className="placement-dialog" ref={el => { if (el && !el.open) el.showModal(); }} onCancel={() => setSelected(null)} aria-label={say('Troop details', '部隊詳情')}>
      <h2>{detail.name}</h2><p>{td(`unit.${detail.type}`)} · {say('Leader level', '將領等級')} {leader?.level ?? '—'}</p>
      <p>{say('Attack / speed / leadership', '攻擊／速度／統率')}: {leader?.attack ?? detail.attack} / {leader?.speed ?? detail.speed} / {leader?.leadership ?? detail.leadership}</p>
      <p>{say('Food', '糧食')}: {detail.food}</p>
      <ol>{Array.from({length:5},(_,i) => <li key={i}>{say('Slot', '兵格')} {i+1}: {detail.slots[i]?.count ? `T${detail.slots[i].tier} · ${detail.slots[i].count}` : '—'}</li>)}</ol>
      <button className="btn" onClick={() => setSelected(null)}>{say('Close', '關閉')}</button>
    </dialog>}
  </aside>;
}
