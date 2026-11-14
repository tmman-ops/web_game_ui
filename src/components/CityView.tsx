import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, UNIT_TYPES, type Battlefield, type CityArmy, type Me, type World, type LiveBattle } from '../api';
import type { Army, ArmySlot, Gate, Tier } from '../battle/types';
import { BattleGrid } from './BattleGrid';
import { LiveBattleView } from './LiveBattleView';
import { useI18n } from '../i18n';
import { ErrorBlock, Loading, useNow } from './common';
import '../city.css';

interface Props {
  cityId: string; world: World; me: Me | null; onChanged: () => void; onBack: () => void;
  onSimulate: (armies: Army[], gates: Gate[]) => void;
}

function displayArmy(a: CityArmy, now: number): Army {
  let { x, y } = a;
  if (a.arrivesAt && a.departsAt && !a.destinationCityId && a.targetX !== null && a.targetY !== null) {
    const steps = Math.max(0, Math.floor((now - Date.parse(a.departsAt)) / 500));
    const dx = Math.abs(a.targetX - x);
    x += Math.sign(a.targetX - x) * Math.min(dx, steps);
    y += Math.sign(a.targetY - y) * Math.min(Math.abs(a.targetY - y), Math.max(0, steps - dx));
  }
  return { ...a, x, y, classification: 'DEFENDER' };
}

export function CityView({ cityId, world, me, onChanged, onBack, onSimulate }: Props) {
  const { locale, cityName, td, error } = useI18n();
  const zh = locale !== 'en';
  const say = (en: string, cn: string) => zh ? cn : en;
  const [field, setField] = useState<Battlefield | null>(null);
  const [own, setOwn] = useState<CityArmy[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [showFormation, setShowFormation] = useState(false);
  const [target, setTarget] = useState({ x: 12, y: 12 });
  const [landId, setLandId] = useState('');
  const [leaderId, setLeaderId] = useState('');
  const [type, setType] = useState('INFANTRY');
  const [food, setFood] = useState(0);
  const [slots, setSlots] = useState<ArmySlot[]>(Array.from({ length: 5 }, () => ({ tier: 1, count: 0 })));
  const [destination, setDestination] = useState('');
  const [battle, setBattle] = useState<LiveBattle | null>(null);
  const [showBattle, setShowBattle] = useState(true);
  const battleId = useRef<number | null>(null);
  const completedId = useRef<number | null>(null);
  const revision = useRef(0);
  const now = useNow(250);
  const city = world.cities.find(c => c.id === cityId)!;
  const ownedCity = city.countryId === me?.player.countryId;
  const cityLands = me?.lands.filter(l => l.cityId === cityId) ?? [];
  const land = cityLands.find(l => l.id === landId) ?? cityLands[0];
  const available = me?.leaders.filter(l => !own.some(a => a.leaderId === l.id)) ?? [];
  const leader = available.find(l => l.id === leaderId) ?? available[0];
  const total = slots.reduce((s, v) => s + v.count, 0);
  const active = field?.armies.find(a => a.id === selected);
  const canMove = active?.ownerId === me?.player.id && !active?.arrivesAt && field?.mode !== 'BATTLE';
  const neighbours = world.routes.flatMap(r => r.from === cityId ? [r.to] : r.to === cityId ? [r.from] : [])
    .map(id => world.cities.find(c => c.id === id)!).filter(Boolean);
  const countries = [...world.countries, { id: 'neutral', name: 'Neutral', nameZh: '中立', color: '#77736a' }];
  const shown = (field?.armies ?? []).map(a => displayArmy(a, now));
  const moving = field?.armies.find(a => a.id === selected && a.arrivesAt && Date.parse(a.arrivesAt) > now && !a.destinationCityId);
  const receiveBattle = useCallback((next: LiveBattle | null) => {
    setBattle(previous => {
      if (previous && (!next || next.id < previous.id)) return previous;
      if (previous && next?.id === previous.id && ((next.event?.seq ?? 0) < (previous.event?.seq ?? 0)
        || (previous.status === 'DONE' && next.status !== 'DONE'))) return previous;
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    const n = ++revision.current;
    try {
      const [next, armies, latest] = await Promise.all([api.battlefield(cityId), me ? api.armies() : Promise.resolve([]), api.battle(cityId)]);
      if (n !== revision.current) return;
      setField(next); setOwn(armies); setFailure(null);
      receiveBattle(latest);
    } catch (e) { if (n === revision.current) setFailure(error(e)); }
  }, [cityId, me?.player.id, error]);
  useEffect(() => {
    void reload();
    const id = window.setInterval(() => void reload(), 3000);
    const es = api.battleStream(cityId);
    es.onmessage = (e) => {
      receiveBattle(JSON.parse(e.data) as LiveBattle);
    };
    return () => { window.clearInterval(id); es.close(); revision.current++; };
  }, [reload, cityId]);
  useEffect(() => {
    if (!battle) return;
    if (battleId.current !== battle.id) { battleId.current = battle.id; setShowBattle(true); }
    if (battle.status === 'DONE' && completedId.current !== battle.id) {
      completedId.current = battle.id; onChanged(); void reload();
    }
  }, [battle, onChanged, reload]);

  async function command(run: () => Promise<CityArmy[]>, message: string) {
    setBusy(true); setFailure(null); setNotice('');
    try {
      await run(); revision.current++; await reload(); onChanged(); setNotice(message);
    } catch (e) { setFailure(error(e)); }
    finally { setBusy(false); }
  }

  function form(e: FormEvent) {
    e.preventDefault();
    if (!land || !leader) return;
    void command(() => api.formArmy({ landId: land.id, leaderId: leader.id, type, slots, food, ...target }),
      say('Army formed from your reserves.', '已從預備隊編成軍隊。'));
  }

  return <div className="page city-page">
    <div className="page__head"><div><h1 className="page__title">{cityName(city)}{field && ` · ${field.size} × ${field.size}`}</h1>
      <p className="page__sub">{say('Deployment and live combat · saved on the server.', '部署與正式戰鬥 · 儲存於伺服器。')}</p></div>
      <button className="btn" onClick={onBack}>{say('World map', '天下地圖')}</button></div>
    <p className="hint">{city.countryId === null
      ? say('Neutral garrison: 6 normal armies, 3 elite, 1 command army. The layout is persistent.', '中立守軍：6 支普通、3 支精銳、1 支統帥軍隊。陣形會保留。')
      : say('Select your army, choose a cell, then Move. Friendly armies may share cells.', '選擇自己的軍隊，點選格子後移動。友軍可重疊。')}</p>
    <p className="hint">{say('Hostile arrivals start a real battle. The sandbox is a separate, isolated test.', '敵軍抵達時開始正式戰鬥。模擬器是獨立測試，不會修改城池。')}</p>
    {failure && <ErrorBlock message={failure} onRetry={() => void reload()} />}
    {notice && <p role="status">{notice}</p>}
    {!field ? <Loading label={say('Loading city…', '載入城池…')} /> : battle && showBattle
      ? <LiveBattleView battle={battle} countries={countries} gates={field.gates} onClose={() => { setShowBattle(false); void reload(); }} /> : <>
      {battle && <button className="btn" onClick={() => setShowBattle(true)}>{say('View battle / results', '查看戰鬥／結果')}</button>}
      <div className="city-layout">
        <BattleGrid armies={shown} countries={countries} gates={field.gates} cityName={cityName(city)} selectedArmyId={selected}
          animation={moving ? { seq: 0, kind: 'move', armyId: moving.id, durationMs: 500 } : null}
          onSelectArmy={setSelected} highlightCells={[target]} onCellClick={cell => setTarget(cell)} />
        <aside className="city-controls">
          <h2>{say('Deployment', '部署')}</h2>
          <p>{say('Selected cell', '選擇位置')}: ({target.x}, {target.y})</p>
          <label className="field"><span>{say('Army', '軍隊')}</span><select className="select" value={selected ?? ''} onChange={e => setSelected(e.target.value || null)}>
            <option value="">—</option>{field.armies.map(a => <option key={a.id} value={a.id}>{a.name} · {a.slots.reduce((s, v) => s + v.count, 0)}</option>)}
          </select></label>
          {active && <p>{td(`unit.${active.type}`)} · {active.classification ?? say('Player army', '玩家軍隊')}<br />
            {say('Attack / Speed / Leadership', '攻擊 / 速度 / 統率')}: {active.attack} / {active.speed} / {active.leadership}<br />
            {say('Food', '糧食')}: {active.food}{active.arrivesAt && <><br />{say('Moving; arrives', '移動中，抵達時間')} {new Date(active.arrivesAt).toLocaleTimeString()}</>}</p>}
          <button className="btn btn--primary" disabled={!canMove || busy} onClick={() => active && void command(() => api.moveArmy(active.id, target.x, target.y), say('Movement scheduled.', '已安排移動。'))}>{say('Move to selected cell', '移至選擇位置')}</button>
          
      <details style={{ marginTop: 8 }}>
        <summary>管理員：重新分配軍隊</summary>
        <form onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          await api.reassignArmy(String(fd.get('army')), String(fd.get('user')));
          window.location.reload();
        }} style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
          <select name="army" className="select" required>
            <option value="">選擇軍隊</option>
            {(field?.armies ?? []).map(a => <option key={a.id} value={a.id}>{a.name} ({a.countryId})</option>)}
          </select>
          <input name="user" placeholder="新擁有者 username" className="input" style={{ width: 140 }} required />
          <button className="btn" type="submit">重新分配</button>
        </form>
      </details>
          {ownedCity && <><label className="field"><span>{say('Connected city', '相連城池')}</span>
            <select className="select" value={destination} onChange={e => setDestination(e.target.value)}><option value="">—</option>
              {neighbours.map(c => <option key={c.id} value={c.id}>{cityName(c)}</option>)}</select></label>
            <button className="btn" disabled={!canMove || !destination || busy} onClick={() => active && void command(() => api.marchArmy(active.id, destination), say('March scheduled. Travel time is fixed at departure.', '已安排行軍，時間於出發時確定。'))}>{say('March', '行軍')}</button>
            <button className="btn btn--primary" disabled={!canMove || !destination || busy} onClick={() => active && void command(() => api.attackArmy(active.id, destination), say('Attack scheduled.', '已安排攻擊。'))}>{say('Attack', '攻擊')}</button>
            <button className="btn" disabled={!canMove || !land || busy} onClick={() => active && land && void command(() => api.disbandArmy(active.id, land.id), say('Soldiers and food returned; leader is available.', '士兵及糧食已歸還，將領可再次編軍。'))}>{say('Disband into this land', '解散並返回本地領地')}</button></>}
          <hr /><button className="btn" onClick={() => onSimulate(shown, field.gates)}>{say('Test this deployment in sandbox', '以此部署進行模擬')}</button>
          {active && <button className="btn" onClick={() => setShowFormation(true)}>{say('View formation', '查看編制')}</button>}
          <p className="hint">{say('Add an opposing army in the sandbox, then Start. Existing positions stay unchanged.', '在模擬中加入敵軍後開始。既有位置維持不變。')}</p>
        </aside>
      </div>
      {ownedCity && me && <form className="city-formation" onSubmit={form}>
        <h2>{say('Form an army from your reserves', '從預備隊編成軍隊')}</h2>
        <p className="hint">{say('Recruit a leader and finish training first. Soldiers and carried food leave this land when you form the army.', '請先招募將領並完成訓練。編成時會從此領地扣除士兵及攜帶糧食。')}</p>
        <div className="city-fields">
          <label className="field"><span>{say('Land', '領地')}</span><select className="select" value={land?.id ?? ''} onChange={e => setLandId(e.target.value)}>
            {!land && <option value="">—</option>}{cityLands.map(l => <option key={l.id} value={l.id}>{cityName(city)} · {l.id.slice(0, 6)}</option>)}</select></label>
          <label className="field"><span>{say('Available leader', '可用將領')}</span><select className="select" value={leader?.id ?? ''} onChange={e => setLeaderId(e.target.value)}>
            {!leader && <option value="">—</option>}{available.map(l => <option key={l.id} value={l.id}>{zh ? l.nameZh : l.name} · {l.leadership * 20}</option>)}</select></label>
          <label className="field"><span>{say('Troop type', '兵種')}</span><select className="select" value={type} onChange={e => setType(e.target.value)}>{UNIT_TYPES.map(t => <option key={t} value={t}>{td(`unit.${t}`)}</option>)}</select></label>
          <label className="field"><span>{say('Carried food', '攜帶糧食')}</span><input className="input" type="number" min="0" max={land?.food ?? 0} value={food} onChange={e => setFood(Number(e.target.value))} required /></label>
        </div>
        <p>{say('Available reserves', '可用預備兵')}: {land?.soldiers.filter(v => v.type === type).map(v => `T${v.tier}: ${v.count}`).join(' · ') || '0'}</p>
        <div className="city-slots">{slots.map((slot, i) => <fieldset key={i}><legend>{say('Slot', '兵格')} {i + 1}</legend>
          <label>{say('Tier', '階級')}<select className="select" value={slot.tier} onChange={e => setSlots(v => v.map((s, n) => n === i ? { ...s, tier: Number(e.target.value) as Tier } : s))}>{[1, 2, 3, 4].map(t => <option key={t}>{t}</option>)}</select></label>
          <label>{say('Soldiers', '士兵')}<input className="input" type="number" min="0" max="100000" value={slot.count} onChange={e => setSlots(v => v.map((s, n) => n === i ? { ...s, count: Number(e.target.value) } : s))} required /></label>
        </fieldset>)}</div>
        <p>{total} / {leader ? leader.leadership * 20 : 0} · {say('Spawn at selected cell', '部署於選擇格子')} ({target.x}, {target.y})</p>
        <button className="btn btn--primary" disabled={busy || !land || !leader || total <= 0 || total > leader.leadership * 20}>{say('Form army', '編成軍隊')}</button>
      </form>}
      {own.some(a => a.destinationCityId) && <section className="city-formation"><h2>{say('Your marching armies', '行軍中軍隊')}</h2>
        {own.filter(a => a.destinationCityId).map(a => <p key={a.id}>{a.name} → {cityName(world.cities.find(c => c.id === a.destinationCityId))} · {a.arrivesAt && new Date(a.arrivesAt).toLocaleTimeString()}</p>)}
      </section>}

      {showFormation && active && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
             onClick={() => setShowFormation(false)}>
          <div style={{ background: '#fff', padding: 16, borderRadius: 8, minWidth: 320 }} onClick={e => e.stopPropagation()}>
            <h3>{active.name} — {say('Formation', '編制')}</h3>
            <p>{td(`unit.${active.type}`)} · {say('Attack', '攻擊')} {active.attack} / {say('Speed', '速度')} {active.speed}</p>
            <ol style={{ listStyle: 'none', padding: 0, display: 'flex', gap: 8 }}>
              {Array.from({ length: 5 }, (_, i) => {
                const slot = active.slots[i];
                return (
                  <li key={i} style={{ border: '1px solid #ccc', padding: 8, minWidth: 60, textAlign: 'center' }}>
                    <div>{say('Slot', '槽')} {i + 1}</div>
                    {slot ? <><div>T{slot.tier}</div><strong>{slot.count}</strong></> : <div>—</div>}
                  </li>
                );
              })}
            </ol>
            <button className="btn" onClick={() => setShowFormation(false)}>{say('Close', '關閉')}</button>
          </div>
        </div>
      )}
    </>}
  </div>;
}
