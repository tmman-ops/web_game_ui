import { useEffect, useState } from 'react';
import { api, type AttackPlan, type CityArmy, type World } from '../api';
import { useI18n } from '../i18n';
import { SoldierPortrait } from '../art/SoldierPortrait';

/** Destination-first dispatch uses the same atomic, coordinated arrival command as the city controls. */
export function CityDispatch({ cityId, countryId, armies, world, onChanged }: {
  cityId: string; countryId: string; armies: CityArmy[]; world: World; onChanged: () => void;
}) {
  const { locale, cityName, leaderName, num, error } = useI18n();
  const say = (en: string, zh: string) => locale === 'en' ? en : zh;
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [plan, setPlan] = useState<AttackPlan | null>(null);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const city = world.cities.find(c => c.id === cityId)!;
  const reachable = new Set([cityId]);
  const queue = [cityId];
  for (let i = 0; i < queue.length; i++) {
    for (const road of world.routes) {
      const next = road.from === queue[i] ? road.to : road.to === queue[i] ? road.from : null;
      const neighbor = world.cities.find(c => c.id === next);
      if (neighbor && !reachable.has(neighbor.id) && neighbor.countryId === countryId && !neighbor.battleActive) {
        reachable.add(neighbor.id); queue.push(neighbor.id);
      }
    }
  }
  const sources = world.cities.filter(c => c.id !== cityId && reachable.has(c.id));
  const eligible = armies.filter(a => !a.arrivesAt && !a.destinationCityId && sources.some(c => c.id === a.cityId));
  function unavailable(a: CityArmy) {
    if (a.arrivesAt || a.destinationCityId) return say('Already moving', '正在移動');
    if (world.cities.find(c => c.id === a.cityId)?.battleActive) return say('In battle', '戰鬥中');
    if (a.cityId === cityId) return say('Already here', '已在此城');
    if (!reachable.has(a.cityId)) return say('No friendly route', '沒有可通行的友城路線');
    return '';
  }
  const selected = ids.filter(id => eligible.some(a => a.id === id));
  const selectionKey = selected.join(',');
  useEffect(() => {
    let stale = false;
    setPlan(null); setFailure('');
    if (open && selectionKey) void api.planAttack(selectionKey.split(','), cityId)
      .then(next => { if (!stale) setPlan(next); })
      .catch(e => { if (!stale) setFailure(error(e)); });
    return () => { stale = true; };
  }, [open, selectionKey, cityId, error]);
  const friendly = city.countryId === countryId;
  async function send() {
    setBusy(true); setFailure('');
    try {
      await api.batchAttack(selected, cityId);
      setIds([]); setOpen(false); setPlan(null);
      setNotice(say('Armies dispatched. All selected armies will arrive together.', '已派遣軍隊，所選軍隊將同時抵達。'));
      onChanged();
    } catch (e) { setFailure(error(e)); }
    finally { setBusy(false); }
  }
  return <>
    {sources.length > 0 && <button className="btn btn--primary" onClick={() => { setOpen(true); setNotice(''); }}>{friendly ? say('Send troops here', '派兵至此') : say('Attack this city', '進攻此城')}</button>}
    {notice && <p role="status">{notice}</p>}
    {open && <section className="city-formation" aria-label={say('Select troops to dispatch', '選擇出征軍隊')}>
      <h2>{friendly ? say('Send troops to', '派兵前往') : say('Attack', '進攻')} {cityName(city)}</h2>
      <p className="hint">{say('Choose armies from anywhere with a route through peaceful friendly cities. Travel includes every road; faster armies leave later to arrive together. Moving and fighting armies cannot be reassigned.', '可從各地選擇軍隊，沿未交戰的友城路線前往。行軍時間包含沿途每段道路；較快的軍隊會延後出發，以同步抵達。移動或戰鬥中的軍隊暫不可重新派遣。')}</p>
      <button className="btn" disabled={busy} onClick={() => setIds(eligible.slice(0, 100).map(a => a.id))}>{say('Select all (up to 100)', '全選（最多 100 支）')}</button>{' '}
      <button className="btn" disabled={busy} onClick={() => setIds([])}>{say('Clear', '清除')}</button>
      {!eligible.length && <p>{say('No available armies can reach this city.', '目前沒有可派遣且能抵達此城的軍隊。')}</p>}
      {armies.map(a => <label key={a.id} className="field" style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '12px 0' }}>
        <input type="checkbox" disabled={busy || !!unavailable(a) || (!selected.includes(a.id) && selected.length >= 100)} checked={selected.includes(a.id)} onChange={e => setIds(old => e.target.checked ? [...old, a.id] : old.filter(id => id !== a.id))} />
        <span style={{ width: 48, flexShrink: 0 }}><SoldierPortrait type={a.type} tier={a.slots.find(s => s.count > 0)?.tier ?? 1} color={a.color} /></span>
        <span>{leaderName({ name: a.name, nameZh: a.nameZh ?? '' })} · {cityName(world.cities.find(c => c.id === a.cityId)!)}<br />{say('Soldiers', '士兵')}: {num(a.slots.reduce((n,s) => n+s.count,0))} · {say('Food', '糧食')}: {num(a.food)}{unavailable(a) && <><br /><small>{unavailable(a)}</small></>}</span>
      </label>)}
      {failure && <p role="alert">{failure}</p>}
      {plan && <p>{say('Expected arrival', '預計抵達')}: {new Date(plan.arrivesAt).toLocaleString(locale === 'en' ? 'en-US' : 'zh-TW')}</p>}
      <button className="btn btn--primary" disabled={busy || !plan || !selected.length} onClick={() => void send()}>{say('Confirm dispatch', '確認出征')}</button>{' '}
      <button className="btn" disabled={busy} onClick={() => setOpen(false)}>{say('Cancel', '取消')}</button>
    </section>}
  </>;
}
