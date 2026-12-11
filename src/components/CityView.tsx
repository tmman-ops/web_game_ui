import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, request, UNIT_TYPES, type Battlefield, type CityArmy, type Me, type World, type LiveBattle, type AttackPlan } from '../api';
import type { Army, ArmySlot, Gate, Tier } from '../battle/types';
import { BattleGrid } from './BattleGrid';
import { LiveBattleView } from './LiveBattleView';
import { BattleRoundStats } from './BattleRoundStats';
import { useI18n } from '../i18n';
import { ErrorBlock, Loading, useNow } from './common';
import '../city.css';
import { attackRounds } from '../economy';
import { CityInterior } from './CityInterior';
import { SoldierPortrait } from '../art/SoldierPortrait';
import { CityDispatch } from './CityDispatch';
import { CityDefenseView } from './CityDefenseView';
import type { CityDefense } from '../api';

interface Props {
  cityId: string; world: World; me: Me | null; onChanged: () => void; onBack: () => void;
  onSimulate: (armies: Army[], gates: Gate[]) => void;
  landContent: ReactNode;
  tavernContent: ReactNode;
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

export function CityView({ cityId, world, me, onChanged, onBack, onSimulate, landContent, tavernContent }: Props) {
  const { locale, cityName, td, error } = useI18n();
  const zh = locale !== 'en';
  const say = (en: string, cn: string) => zh ? cn : en;
  const [field, setField] = useState<Battlefield | null>(null);
  const [selectedTab, setTab] = useState<'inner' | 'field' | 'land' | 'tavern' | 'defense'>('inner');
  const [defense, setDefense] = useState<CityDefense | null>(null);
  const foodEstimate = (food: number, soldiers: number) => {
    if (!field) return '—';
    const rounds = attackRounds(food, soldiers, field.foodPerSoldier);
    return rounds === null ? '—' : rounds === Infinity ? '∞' : String(rounds);
  };
  const [own, setOwn] = useState<CityArmy[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [showFormation, setShowFormation] = useState(false);
  const [forming, setForming] = useState(false);
  const [editing, setEditing] = useState<CityArmy | null>(null);
  const [target, setTarget] = useState({ x: 12, y: 12 });
  const [landId, setLandId] = useState('');
  const [leaderId, setLeaderId] = useState('');
  const [type, setType] = useState('INFANTRY');
  const [food, setFood] = useState(0);
  const [slots, setSlots] = useState<ArmySlot[]>(Array.from({ length: 5 }, () => ({ tier: 1, count: 0 })));
  const [destination, setDestination] = useState('');
  const [attackIds, setAttackIds] = useState<string[]>([]);
  const [attackPlan, setAttackPlan] = useState<AttackPlan | null>(null);
  const [planError, setPlanError] = useState('');
  const [reserveTier, setReserveTier] = useState<Tier>(1);
  const [placement, setPlacement] = useState<{ slot: number; tier: Tier; count: number } | null>(null);
  const [battle, setBattle] = useState<LiveBattle | null>(null);
  const [showBattle, setShowBattle] = useState(true);
  const battleId = useRef<number | null>(null);
  const completedId = useRef<number | null>(null);
  const revision = useRef(0);
  const now = useNow(250);
  const city = world.cities.find(c => c.id === cityId)!;
  const ownedCity = city.countryId !== null && city.countryId === me?.player.countryId;
  const tab = !ownedCity && selectedTab !== 'field' ? 'field' : selectedTab;
  const cityLands = me?.lands.filter(l => l.cityId === cityId) ?? [];
  const land = cityLands.find(l => l.id === landId) ?? cityLands[0];
  const available = me?.leaders.filter(l => editing ? l.id === editing.leaderId : !own.some(a => a.leaderId === l.id)) ?? [];
  const leader = available.find(l => l.id === leaderId) ?? available[0];
  const capacity = (editing?.leadership ?? leader?.leadership ?? 0) * 20;
  const stockCount = (troopType: string, tier: Tier) =>
    (land?.soldiers.filter(s => s.type === troopType && s.tier === tier).reduce((n,s) => n+s.count,0) ?? 0)
    + (editing?.type === troopType ? editing.slots.filter(s => s.tier === tier).reduce((n,s) => n+s.count,0) : 0);
  const total = slots.reduce((s, v) => s + v.count, 0);
  const eligible = own.filter(a => a.cityId === cityId && !a.arrivesAt && ownedCity && field?.mode !== 'BATTLE');
  const chosenIds = attackIds.filter(id => eligible.some(a => a.id === id));
  const attackKey = chosenIds.join(',');
  const placementMax = placement ? Math.max(0, Math.min(
    100000,
    stockCount(type, placement.tier)
      - slots.reduce((n,s,i) => n+(i !== placement.slot && s.tier === placement.tier ? s.count : 0),0),
    capacity - slots.reduce((n,s,i) => n+(i !== placement.slot ? s.count : 0),0))) : 0;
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

  useEffect(() => {
    let stale = false;
    setAttackPlan(null); setPlanError('');
    if (attackKey && destination) void api.planAttack(attackKey.split(','), destination)
      .then(plan => { if (!stale) setAttackPlan(plan); })
      .catch(e => { if (!stale) setPlanError(error(e)); });
    return () => { stale = true; };
  }, [attackKey, destination, error]);

  const reload = useCallback(async () => {
    const n = ++revision.current;
    try {
      const [next, armies, latest, cityDefense] = await Promise.all([api.battlefield(cityId), me ? api.armies() : Promise.resolve([]), api.battle(cityId), api.cityDefense(cityId)]);
      if (n !== revision.current) return;
      setField(next); setOwn(armies); setFailure(null);
      setDefense(cityDefense);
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
    void command(async () => {
      const result = editing
        ? await api.supplyArmy(editing.id, { landId: land.id, slots, food })
        : await api.formArmy({ landId: land.id, leaderId: leader.id, type, slots, food, ...target });
      setSlots(slots.map(s => ({...s,count:0}))); setForming(false); setEditing(null); return result;
    }, editing ? say('Army supplies updated.', '已更新軍隊士兵及糧食。') : say('Army formed from your reserves.', '已從預備隊編成軍隊。'));
  }

  function selectArmy(id: string) {
    setSelected(id);
    const army = field?.armies.find(a => a.id === id);
    if (!army || army.ownerId !== me?.player.id || !ownedCity || army.arrivesAt || field?.mode === 'BATTLE') return;
    if (!land) { setNotice(say('You need your own land in this city to exchange soldiers and food.', '需要在本城擁有領地，才能調整士兵及糧食。')); return; }
    setEditing(army); setType(army.type); setLeaderId(army.leaderId ?? ''); setFood(army.food); setReserveTier(1);
    setSlots(Array.from({length:5}, (_,i) => ({ ...(army.slots[i] ?? {tier:1 as Tier,count:0}) })));
    setPlacement(null); setFailure(null); setForming(true);
  }

  return <div className="page city-page">
    <div className="page__head"><div><h1 className="page__title">{cityName(city)}{tab === 'field' && field && ` · ${field.size} × ${field.size}`}</h1>
      <p className="page__sub">{ownedCity ? say('City interior, your land and the battlefield.', '城內、領地與城外戰場。') : say('City outside and the battlefield.', '城外與戰場。')}</p></div>
      <button className="btn" onClick={onBack}>{say('World map', '天下地圖')}</button></div>
    {me && <CityDispatch key={cityId} cityId={cityId} countryId={me.player.countryId} armies={own} world={world} onChanged={() => { void reload(); onChanged(); }} />}
    {defense && <p className="alpha-pill">{say('City defense level', '城防等級')} {defense.level} · {say('Defender attack', '守方攻擊')} +{defense.attackPercent}% · {say('Defense', '防禦')} +{defense.defensePercent}%{city.countryId === null && say(' · Neutral cities remain level 1', ' · 中立城池固定為 1 級')}</p>}
    <div className="city-tabs" aria-label={say('City sections', '城池功能')}>
      {ownedCity && <button className={`btn${tab === 'inner' ? ' btn--primary' : ''}`} aria-pressed={tab === 'inner'} onClick={() => setTab('inner')}>{say('City inside', '城內')}</button>}
      <button className={`btn${tab === 'field' ? ' btn--primary' : ''}`} aria-pressed={tab === 'field'} onClick={() => setTab('field')}>{say('City outside', '城外')}{city.battleActive ? ' 🔥' : ''}</button>
      {ownedCity && <button className={`btn${tab === 'land' ? ' btn--primary' : ''}`} aria-pressed={tab === 'land'} onClick={() => setTab('land')}>{say('My land', '我的領地')}</button>}
      {ownedCity && <button className={`btn${tab === 'tavern' ? ' btn--primary' : ''}`} aria-pressed={tab === 'tavern'} onClick={() => setTab('tavern')}>{say('Tavern', '酒館')}</button>}
    </div>
    {tab === 'inner' ? <CityInterior city={city} world={world} hasLand={cityLands.length > 0} defenseLevel={defense?.level} onOutside={() => setTab('field')} onLand={() => setTab('land')} onTavern={() => setTab('tavern')} onDefense={() => setTab('defense')} /> : tab === 'defense' ? defense && me && <CityDefenseView key={cityId} cityId={cityId} defense={defense} money={me.player.money} onChanged={() => { void reload(); onChanged(); }} /> : tab === 'land' ? landContent : tab === 'tavern' ? tavernContent : <>
    <p className="hint">{city.countryId === null
      ? say('Neutral garrison: 10 regular armies + 1 command army, each with five equal slots. The layout is persistent.', '中立守軍：10 支普通軍隊加 1 支統帥軍隊，每支均分為五格。陣形會保留。')
      : ownedCity ? say('Select your army, choose a cell, then Move. Friendly armies may share cells.', '選擇自己的軍隊，點選格子後移動。友軍可重疊。')
      : say('Enemy city: observe the battlefield or send troops from a connected friendly city.', '敵方城池：可觀察戰場，或從相連友城派兵進攻。')}</p>
    <p className="hint">{say('Hostile arrivals start a real battle. The sandbox is a separate, isolated test.', '敵軍抵達時開始正式戰鬥。模擬器是獨立測試，不會修改城池。')}</p>
    {failure && <ErrorBlock message={failure} onRetry={() => void reload()} />}
    {notice && <p role="status">{notice}</p>}
    {battle && <BattleRoundStats roster={battle.roster} battle={battle.state} countries={countries} />}
    {!field ? <Loading label={say('Loading city…', '載入城池…')} /> : battle?.status === 'RUNNING' && showBattle
      ? <LiveBattleView battle={battle} countries={countries} gates={field.gates} viewerPlayerId={me?.player.id} onClose={() => { setShowBattle(false); void reload(); }} /> : <>
      {battle?.status === 'RUNNING' && <button className="btn" onClick={() => setShowBattle(true)}>{say('View live battle', '查看即時戰鬥')}</button>}
      <div className="city-layout">
        <BattleGrid armies={shown} countries={countries} gates={field.gates} cityName={cityName(city)} selectedArmyId={selected}
          animation={moving ? { seq: 0, kind: 'move', armyId: moving.id, durationMs: 500 } : null}
          onSelectArmy={selectArmy} highlightCells={[target]} onCellClick={cell => setTarget(cell)} />
        {ownedCity && <aside className="city-controls">
          <h2>{say('Deployment', '部署')}</h2>
          <p>{say('Selected cell', '選擇位置')}: ({target.x}, {target.y})</p>
          <label className="field"><span>{say('Army', '軍隊')}</span><select className="select" value={selected ?? ''} onChange={e => setSelected(e.target.value || null)}>
            <option value="">—</option>{field.armies.map(a => <option key={a.id} value={a.id}>{a.name} · {a.slots.reduce((s, v) => s + v.count, 0)}</option>)}
          </select></label>
          {active && <p>{td(`unit.${active.type}`)} · {active.classification ?? say('Player army', '玩家軍隊')}<br />
            {say('Attack / Speed / Leadership', '攻擊 / 速度 / 統率')}: {active.attack} / {active.speed} / {active.leadership}<br />
            {say('Food', '糧食')}: {active.food}{active.arrivesAt && <><br />{say('Moving; arrives', '移動中，抵達時間')} {new Date(active.arrivesAt).toLocaleTimeString()}</>}</p>}
          {active && <p className="hint">{say('Estimated full attack rounds', '預計完整攻擊回合')}: {foodEstimate(active.food, active.slots.reduce((n,s) => n+s.count,0))}<br />{say('At current strength; casualties and partial slot attacks change food use.', '按目前兵力估算；傷亡及部分兵格攻擊會改變耗糧。')}</p>}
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
            <fieldset><legend>{say('Coordinated attack', '同步攻擊')}</legend>
              <button type="button" className="btn" onClick={() => setAttackIds(eligible.map(a => a.id))}>{say('Select all', '全選')}</button>
              <button type="button" className="btn" onClick={() => setAttackIds([])}>{say('Clear', '清除')}</button>
              {eligible.map(a => <label className="field" key={a.id}><span><input type="checkbox" checked={chosenIds.includes(a.id)} onChange={e => setAttackIds(ids => e.target.checked ? [...ids,a.id] : ids.filter(id => id !== a.id))} /> {a.name} · {td(`unit.${a.type}`)}</span></label>)}
              {!eligible.length && <p>{say('No idle armies in this city.', '本城沒有閒置軍隊。')}</p>}
              {planError && <p role="alert">{planError}</p>}
              {attackPlan && <><p>{say('Expected arrival', '預計抵達')}: {new Date(attackPlan.arrivesAt).toLocaleString()}</p>
                {attackPlan.departures.map(d => <p key={d.armyId}>{own.find(a => a.id === d.armyId)?.name} · {say('Departs', '出發')}: {new Date(d.departsAt).toLocaleTimeString()}</p>)}</>}
              <p className="hint">{say('Faster armies leave later so all arrive together. Preview times are recalculated when you confirm. Waiting armies defend the city if attacked, cancelling their march.', '快速軍隊較遲出發，所有軍隊同時抵達。確認時重新計算時間。等待中的軍隊遇襲會留守並取消行軍。')}</p>
              <button type="button" className="btn btn--primary" disabled={!attackPlan || busy} onClick={() => void command(async () => {
                await api.batchAttack(chosenIds, destination);
                setAttackIds([]); setAttackPlan(null);
                return api.armies();
              }, say('Coordinated attack scheduled. See the marching armies below.', '已安排同步攻擊，請查看下方行軍中軍隊。'))}>{say('Attack together', '同步出擊')}</button>
            </fieldset>
            <button className="btn" disabled={!canMove || !land || busy} onClick={() => active && land && void command(() => api.disbandArmy(active.id, land.id), say('Soldiers and food returned; leader is available.', '士兵及糧食已歸還，將領可再次編軍。'))}>{say('Disband into this land', '解散並返回本地領地')}</button></>}
          <hr /><button className="btn" onClick={() => onSimulate(shown, field.gates)}>{say('Test this deployment in sandbox', '以此部署進行模擬')}</button>
          {active && <button className="btn" onClick={() => setShowFormation(true)}>{say('View formation', '查看編制')}</button>}
          {active?.ownerId === me?.player.id && <button className="btn" disabled={!canMove || !land || busy} onClick={() => active && selectArmy(active.id)}>{say('Edit soldiers and food', '調整士兵及糧食')}</button>}
          {active?.ownerId===me?.player.id && canMove && <form onSubmit={e=>{
            e.preventDefault();const data=new FormData(e.currentTarget);
            void command(()=>request<CityArmy[]>('POST',`/api/armies/${active.id}/transfer-food`,{targetId:data.get('targetId'),amount:Number(data.get('amount'))}),say('Food transferred.','已轉移糧食。'));
          }}><h3>{say('Transfer food','軍隊互送糧食')}</h3><label className="field">{say('Receiving army','接收軍隊')}<select className="select" name="targetId" required><option value="">—</option>{own.filter(a=>a.id!==active.id&&a.cityId===cityId&&!a.arrivesAt).map(a=><option key={a.id} value={a.id}>{locale==='en'?a.name:a.nameZh??a.name} · {a.food}</option>)}</select></label><label className="field">{say('Amount','數量')}<input className="input" name="amount" type="number" min="1" max={Math.floor(active.food)} required /></label><button className="btn" disabled={busy}>{say('Transfer','轉移')}</button></form>}
          <p className="hint">{say('Add an opposing army in the sandbox, then Start. Existing positions stay unchanged.', '在模擬中加入敵軍後開始。既有位置維持不變。')}</p>
        </aside>}
      </div>
      {ownedCity && me && <button className="btn btn--primary city-open" onClick={() => {setEditing(null);setSlots(Array.from({length:5},()=>({tier:1,count:0})));setFood(0);setPlacement(null);setForming(true);}}>{say('Form army', '編成軍隊')}</button>}
      {ownedCity && me && forming && <dialog className="city-work-dialog" aria-label={editing ? say('Edit army', '調整軍隊') : say('Form army', '編成軍隊')} ref={el=>{if(el&&!el.open)el.showModal();}} onCancel={()=>setForming(false)}><form onSubmit={form}>
        <button type="button" className="btn" onClick={()=>setForming(false)}>{say('Close', '關閉')}</button>
        <h2>{editing ? `${say('Edit army', '調整軍隊')} · ${editing.name}` : say('Form an army from your reserves', '從預備隊編成軍隊')}</h2>
        <p className="hint">{editing ? say('Exchange soldiers and food with your land here. The icons include this army’s existing soldiers. Leader, troop type and position stay unchanged; nothing changes until you save.', '與本城領地交換士兵及糧食。圖示數量包含本軍現有士兵。將領、兵種及位置不變；儲存前不會扣除任何資源。') : say('Recruit a leader and finish training first. Soldiers and carried food leave this land when you form the army.', '請先招募將領並完成訓練。編成時會從此領地扣除士兵及攜帶糧食。')}</p>
        {failure && <p role="alert">{failure}</p>}
        <div className="reserve-icons">{UNIT_TYPES.flatMap(troopType => ([1,2,3,4] as Tier[]).map(tier => {
          const count=stockCount(troopType,tier);
          const remaining=count-(type===troopType ? slots.filter(s=>s.tier===tier).reduce((n,s)=>n+s.count,0) : 0);
          const enabled=count>0 && (editing ? editing.type===troopType : total===0 || type===troopType);
          return <div className="reserve-icon" key={`${troopType}-${tier}`}>
            <button type="button" className="btn" disabled={!enabled} draggable={enabled} aria-label={`${td(`unit.${troopType}`)} T${tier}: ${count}`} aria-pressed={type===troopType && reserveTier===tier} onClick={()=>{setType(troopType);setReserveTier(tier);}} onDragStart={e=>e.dataTransfer.setData('text/plain',`${troopType}:${tier}`)}>
              <SoldierPortrait type={troopType} tier={tier} size={62} color={world.countries.find(c=>c.id===me.player.countryId)?.color} />
            </button><strong>{td(`unit.${troopType}`)} · T{tier}</strong><span>{count.toLocaleString()}</span><small>{say('Unassigned', '未分配')}: {remaining.toLocaleString()}</small>
          </div>;
        }))}</div>
        <div className="city-fields">
          <label className="field"><span>{say('Land', '領地')}</span><select className="select" value={land?.id ?? ''} onChange={e => { setLandId(e.target.value); setSlots(slots.map(s => ({...s,count:0}))); setPlacement(null); }}>
            {!land && <option value="">—</option>}{cityLands.map(l => <option key={l.id} value={l.id}>{cityName(city)} · {l.id.slice(0, 6)}</option>)}</select></label>
          <label className="field"><span>{say('Available leader', '可用將領')}</span><select className="select" disabled={!!editing} value={leader?.id ?? ''} onChange={e => setLeaderId(e.target.value)}>
            {!leader && <option value="">—</option>}{available.map(l => <option key={l.id} value={l.id}>{zh ? l.nameZh : l.name} · {l.leadership * 20}</option>)}</select></label>
          <label className="field"><span>{say('Carried food', '攜帶糧食')}</span><input className="input" type="number" min="0" step={editing ? 'any' : 1} max={(land?.food ?? 0)+(editing?.food ?? 0)} value={food} onChange={e => setFood(Number(e.target.value))} required /></label>
        </div>
        <p>{say('Your reserves in this city', '你在本城的預備兵')}: {cityLands.reduce((n,l) => n+l.soldiers.reduce((n,s) => n+s.count,0),0).toLocaleString()} · {say('Deployed soldiers', '已部署士兵')}: {own.filter(a => a.cityId === cityId && (!a.destinationCityId || (a.departsAt && Date.parse(a.departsAt)>now))).reduce((n,a) => n+a.slots.reduce((n,s) => n+s.count,0),0).toLocaleString()}</p>
        <p className="hint">{say('Drag a soldier icon to a slot, then choose a count. Or select an icon and click a slot. Set a slot to zero to return its soldiers.', '拖曳士兵圖示至兵格，再輸入數量。也可先選圖示再點兵格。將數量設為零即可退回該格士兵。')}</p>
        <div className="city-slots">{slots.map((slot,i)=><button type="button" className="btn formation-slot" key={i} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault(); const [nextType,rawTier]=e.dataTransfer.getData('text/plain').split(':'); const tier=Number(rawTier); if (UNIT_TYPES.some(t=>t===nextType) && [1,2,3,4].includes(tier) && (editing ? nextType===editing.type : total===0 || type===nextType)) {setType(nextType);setReserveTier(tier as Tier);setPlacement({slot:i,tier:tier as Tier,count:0});}}} onClick={()=>setPlacement({slot:i,tier:slot.count?slot.tier:reserveTier,count:slot.count})}>
          <strong>{say('Slot', '兵格')} {i+1}</strong>{slot.count>0 && <SoldierPortrait type={type} tier={slot.tier} size={62} color={world.countries.find(c=>c.id===me.player.countryId)?.color} />}<span>{slot.count ? `T${slot.tier} · ${slot.count.toLocaleString()}` : say('Drop soldiers here', '拖放士兵至此')}</span>
        </button>)}</div>
        {placement && <dialog className="placement-dialog" ref={el=>{if(el&&!el.open)el.showModal();}} onCancel={e=>{e.stopPropagation();setPlacement(null);}} aria-label={say('Place soldiers', '放置士兵')}><div>
          <h3>{say('Slot', '兵格')} {placement.slot+1} · T{placement.tier}</h3><p>{say('Maximum available', '可放置上限')}: {placementMax.toLocaleString()}</p>
          <label className="field"><span>{say('Number of soldiers', '士兵數量')}</span><input autoFocus className="input" type="number" min="0" max={placementMax} step="1" value={placement.count} onChange={e=>setPlacement({...placement,count:Number(e.target.value)})} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}} /></label>
          <button type="button" className="btn" onClick={()=>setPlacement({...placement,count:placementMax})}>{say('Maximum', '最多')}</button>
          <button type="button" className="btn btn--primary" disabled={!Number.isInteger(placement.count)||placement.count<0||placement.count>placementMax} onClick={()=>{setSlots(v=>v.map((s,i)=>i===placement.slot?{tier:placement.tier,count:placement.count}:s));setPlacement(null);}}>{say('Place soldiers', '放置士兵')}</button>
          <button type="button" className="btn" onClick={()=>setPlacement(null)}>{say('Cancel', '取消')}</button>
        </div></dialog>}
        <p>{total} / {capacity} · {editing ? say('Current position', '目前位置') : say('Spawn at selected cell', '部署於選擇格子')} ({editing?.x ?? target.x}, {editing?.y ?? target.y})</p>
        <p className="hint">{say('Estimated full attack rounds', '預計完整攻擊回合')}: {foodEstimate(food, total)}</p>
        <button className="btn btn--primary" disabled={busy || !land || !leader || total <= 0 || total > capacity}>{editing ? say('Save army', '儲存軍隊') : say('Form army', '編成軍隊')}</button>
      </form></dialog>}
      {own.some(a => a.destinationCityId) && <section className="city-formation"><h2>{say('Your marching armies', '行軍中軍隊')}</h2>
        {own.filter(a => a.destinationCityId).map(a => <p key={a.id}>{a.name} → {cityName(world.cities.find(c => c.id === a.destinationCityId))} · {say('Departs', '出發')} {a.departsAt && new Date(a.departsAt).toLocaleTimeString()} · {say('Arrives', '抵達')} {a.arrivesAt && new Date(a.arrivesAt).toLocaleTimeString()}</p>)}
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
    </>}
  </div>;
}
