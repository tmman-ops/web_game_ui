// Isolated simulation: the Java battle engine calculates every turn.
// This viewer never issues live army commands or persists simulation outcomes.

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  createDefaultSettings,
  queueReinforcement,
  soldierCapacity,
  totalSoldiers,
} from '../battle/presentation';
import { useBattleLabels, type BattleLabelKey, type BattleLabels } from '../battle/labels';
import { DEFAULT_GATES, demoScenario, neutralScenario, quickAttacker } from '../battle/scenario';
import {
  CITY_CENTER,
  GRID_SIZE,
  MAX_SLOTS,
  TIERS,
  TROOP_TYPES,
  type Army,
  type BattleEvent,
  type BattleFrame,
  type BattleOutcome,
  type BattleState,
  type CombatSettings,
  type CountryLike,
  type Gate,
  type GridCell,
  type Tier,
  type TierValues,
  type TroopType,
} from '../battle/types';
import { validateArmyDraft, validateSettings, type ArmyDraft, type ArmyIssue, type SettingsIssue } from '../battle/validation';
import { api } from '../api';
import { BattleGrid, type BattleAnimation } from './BattleGrid';
import { AttackViewer } from './AttackViewer';
import { BattleResults } from './BattleResults';
import { BattleRoundStats } from './BattleRoundStats';

export interface BattleSandboxProps {
  countries: CountryLike[];
  initialArmies?: Army[];
  gates?: Gate[];
}

// Presentation timings at 1× playback (game specification §7).
const ATTACK_MS = 2000;
const MOVE_CELL_MS = 500; // 2 cells per second
const NO_FOOD_FOCUS_MS = 1000;
const ROUND_GAP_MS = 10_000;
const TURN_MS = 250;
const MINOR_MS = 450;
const SPEEDS = [0.5, 1, 2, 4, 8, 16, 32, 64];

type Phase = 'SETUP' | 'RUNNING' | 'PAUSED' | 'FINISHED';

interface PlayFrame {
  armies: Army[];
  durationMs: number;
  anim: BattleAnimation | null;
  /** Event to append to the visible log when this frame is shown. */
  logEvent: BattleEvent | null;
  gap?: boolean;
  stepped?: boolean;
}

interface FormState {
  name: string;
  ownerId: string;
  countryId: string;
  type: TroopType;
  attack: string;
  speed: string;
  leadership: string;
  food: string;
  x: string;
  y: string;
  slots: { tier: Tier; count: string }[];
}

interface SettingsForm {
  defenderCountryId: string;
  tierAttack: string[];
  tierHp: string[];
  foodPerSoldier: string;
  maxRounds: string;
}

const toNum = (s: string) => (s.trim() === '' ? NaN : Number(s));

function defaultForm(countryId: string): FormState {
  return {
    name: '',
    ownerId: 'Player 1',
    countryId,
    type: 'INFANTRY',
    attack: '50',
    speed: '50',
    leadership: '50',
    food: '8000',
    x: String(CITY_CENTER.x),
    y: String(GRID_SIZE - 1),
    slots: Array.from({ length: MAX_SLOTS }, (_, i) => ({ tier: 1 as Tier, count: i === 0 ? '500' : '0' })),
  };
}

function formToDraft(f: FormState): ArmyDraft {
  return {
    name: f.name,
    countryId: f.countryId,
    type: f.type,
    attack: toNum(f.attack),
    speed: toNum(f.speed),
    leadership: toNum(f.leadership),
    food: toNum(f.food),
    x: toNum(f.x),
    y: toNum(f.y),
    slots: f.slots.map((s) => ({ tier: s.tier, count: toNum(s.count) })),
  };
}

function settingsFormFrom(defenderCountryId: string): SettingsForm {
  const d = createDefaultSettings(defenderCountryId);
  return {
    defenderCountryId,
    tierAttack: d.tierAttack.map(String),
    tierHp: d.tierHp.map(String),
    foodPerSoldier: String(d.foodPerSoldier),
    maxRounds: String(d.maxRounds),
  };
}

function settingsFromForm(f: SettingsForm): CombatSettings {
  return {
    ...createDefaultSettings(f.defenderCountryId),
    tierAttack: f.tierAttack.map(toNum) as TierValues,
    tierHp: f.tierHp.map(toNum) as TierValues,
    foodPerSoldier: toNum(f.foodPerSoldier),
    maxRounds: toNum(f.maxRounds),
  };
}

/** Turn engine frames into timed playback frames (movement split per cell, round gaps inserted). */
function expandFrames(frames: BattleFrame[], before: Army[]): { out: PlayFrame[]; last: Army[] } {
  const out: PlayFrame[] = [];
  let prev = before;
  for (const { event, armies } of frames) {
    switch (event.kind) {
      case 'ROUND_START':
        if (event.round > 1) out.push({ armies: prev, durationMs: ROUND_GAP_MS, anim: null, logEvent: null, gap: true });
        out.push({ armies, durationMs: MINOR_MS, anim: null, logEvent: event });
        break;
      case 'MOVE':
        event.path.slice(1).forEach((cell, i) => {
          const snap = armies.map((a) => (a.id === event.armyId ? { ...a, x: cell.x, y: cell.y } : a));
          out.push({
            armies: snap,
            durationMs: MOVE_CELL_MS,
            anim: { seq: event.seq * 100 + i, kind: 'move', armyId: event.armyId, path: event.path, durationMs: MOVE_CELL_MS },
            logEvent: i === 0 ? event : null,
          });
        });
        break;
      case 'ATTACK':
        out.push({
          armies,
          durationMs: ATTACK_MS,
          anim: {
            seq: event.seq,
            kind: 'attack',
            armyId: event.armyId,
            targetId: event.targetId,
            tier: event.tier,
            slotIndex: event.slotIndex,
            kills: event.kills,
            durationMs: ATTACK_MS,
          },
          logEvent: event,
        });
        break;
      case 'NO_FOOD_FOCUS':
        out.push({
          armies,
          durationMs: NO_FOOD_FOCUS_MS,
          anim: { seq: event.seq, kind: 'focus', armyId: event.armyId, durationMs: NO_FOOD_FOCUS_MS },
          logEvent: event,
        });
        break;
      case 'TURN_START':
        out.push({
          armies,
          durationMs: TURN_MS,
          anim: { seq: event.seq, kind: 'turn', armyId: event.armyId, durationMs: TURN_MS },
          logEvent: event,
        });
        break;
      case 'REINFORCEMENTS':
      case 'ARMY_DESTROYED':
      case 'NO_TARGET':
      case 'SLOT_NO_FOOD':
        out.push({ armies, durationMs: MINOR_MS, anim: null, logEvent: event });
        break;
      default:
        out.push({ armies, durationMs: 0, anim: null, logEvent: event });
    }
    prev = armies;
  }
  return { out, last: prev };
}

function formatEvent(e: BattleEvent, L: BattleLabels, name: (id: string) => string): string {
  switch (e.kind) {
    case 'ROUND_START':
      return L.t('ev.ROUND_START', { round: e.round });
    case 'REINFORCEMENTS':
      return L.t('ev.REINFORCEMENTS', { names: e.armyIds.map(name).join(', ') });
    case 'MOVE': {
      const end = e.path[e.path.length - 1];
      return L.t('ev.MOVE', { army: name(e.armyId), steps: e.path.length - 1, x: end.x, y: end.y });
    }
    case 'SLOT_NO_FOOD':
      return L.t('ev.SLOT_NO_FOOD', {
        army: name(e.armyId),
        n: e.slotIndex + 1,
        need: L.num(e.foodNeeded),
        left: L.num(e.foodLeft),
      });
    case 'ATTACK':
      return L.t('ev.ATTACK', {
        army: name(e.armyId),
        n: e.slotIndex + 1,
        tier: e.tier,
        soldiers: L.num(e.soldiers),
        target: name(e.targetId),
        targetTier: e.targetTier,
        kills: L.num(e.kills),
        counter: e.counter ? L.t('counterTag') : '',
      });
    case 'SLOT_DESTROYED':
      return L.t('ev.SLOT_DESTROYED', { army: name(e.armyId), tier: e.tier });
    case 'BATTLE_END':
      return L.t('ev.BATTLE_END', {
        side: L.side(e.outcome.winner),
        reason: L.t(e.outcome.reason === 'ELIMINATION' ? 'byElimination' : 'byRoundLimit'),
      });
    default:
      return L.t(`ev.${e.kind}` as BattleLabelKey, { army: name(e.armyId) });
  }
}

function issueText(i: ArmyIssue | SettingsIssue, L: BattleLabels): string {
  const vars: Record<string, string | number> = { ...(i as unknown as Record<string, string | number>) };
  if (i.code === 'SLOT_INVALID') vars.n = i.index + 1;
  if (i.code === 'STAT_RANGE') vars.field = L.t(i.field === 'speed' ? 'speedStat' : i.field);
  return L.t(`issue.${i.code}` as BattleLabelKey, vars);
}

export function BattleSandbox({ countries, initialArmies, gates: gatesProp }: BattleSandboxProps) {
  const gates: readonly Gate[] = gatesProp ?? DEFAULT_GATES;
  const L = useBattleLabels();
  const countryById = useMemo(() => new Map(countries.map((c) => [c.id, c])), [countries]);

  const [scenario, setScenario] = useState<Army[]>(() => initialArmies ?? demoScenario(countries));
  const [phase, setPhase] = useState<Phase>('SETUP');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const generation = useRef(0);
  const pendingRequest = useRef<Promise<boolean> | null>(null);
  const [speed, setSpeed] = useState(1);
  const [display, setDisplay] = useState<PlayFrame | null>(null);
  const [log, setLog] = useState<BattleEvent[]>([]);
  const [engineView, setEngineView] = useState<{ round: number; outcome: BattleOutcome | null; pending: Army[] }>({
    round: 0,
    outcome: null,
    pending: [],
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => defaultForm(countries[0]?.id ?? ''));
  const [settingsForm, setSettingsForm] = useState<SettingsForm>(() =>
    settingsFormFrom(initialArmies?.find((a) => a.classification === 'DEFENDER')?.countryId ?? countries[0]?.id ?? ''),
  );

  const battleRef = useRef<BattleState | null>(null);
  const queueRef = useRef<PlayFrame[]>([]);
  const lastArmiesRef = useRef<Army[]>([]);
  const scenarioAtStartRef = useRef<Army[] | null>(null);
  const rosterRef = useRef<Army[]>([]);
  const speedRef = useRef(speed);
  const remainingRef = useRef(0);
  const dueRef = useRef(0);
  const namesRef = useRef(new Map<string, string>());
  const idCounter = useRef(1);

  speedRef.current = speed;
  for (const a of scenario) namesRef.current.set(a.id, a.name);

  const fieldArmies: Army[] = phase === 'SETUP' ? scenario : (display?.armies ?? scenario);
  const name = (id: string) => namesRef.current.get(id) ?? id;

  const syncEngine = () => {
    const b = battleRef.current;
    setEngineView(b ? { round: b.round, outcome: b.outcome, pending: b.pending } : { round: 0, outcome: null, pending: [] });
  };

  const showFrame = (frame: PlayFrame) => {
    setDisplay(frame);
    if (frame.logEvent) {
      const ev = frame.logEvent;
      setLog((l) => (l.length >= 800 ? [...l.slice(-700), ev] : [...l, ev]));
    }
  };

  const pullEngine = (): Promise<boolean> => {
    if (pendingRequest.current) return pendingRequest.current;
    const b = battleRef.current;
    if (!b || b.outcome) return Promise.resolve(false);
    const version = generation.current;
    setRequestBusy(true);
    const promise = api.stepSimulation(b).then(r => {
      if (version !== generation.current) return false;
      const added = battleRef.current?.pending.filter(a => !b.pending.some(p => p.id === a.id)) ?? [];
      r.state.pending.push(...added);
      r.state.log = [...b.log, ...r.state.log];
      battleRef.current = r.state;
      const { out, last } = expandFrames(r.frames, lastArmiesRef.current);
      lastArmiesRef.current = last;
      queueRef.current.push(...out);
      syncEngine();
      setRequestError('');
      return true;
    }).finally(() => {
      if (pendingRequest.current === promise) pendingRequest.current = null;
      if (version === generation.current) setRequestBusy(false);
    });
    pendingRequest.current = promise;
    return promise;
  };

  // Playback loop. Pausing clears the timer and remembers the remaining time of
  // the current frame; CSS animations are frozen via BattleGrid's `paused` prop.
  useEffect(() => {
    if (phase !== 'RUNNING') return;
    let timer: number | undefined;
    let cancelled = false;
    const schedule = (ms: number) => {
      dueRef.current = performance.now() + ms;
      timer = window.setTimeout(tick, ms);
    };
    async function tick() {
      if (cancelled) return;
      remainingRef.current = 0;
      try {
      for (let guard = 0; guard < 10_000; guard++) {
        const frame = queueRef.current.shift();
        if (!frame) {
          const more = await pullEngine();
          if (cancelled) return;
          if (!more) {
            setPhase('FINISHED');
            return;
          }
          continue;
        }
        showFrame(frame);
        const ms = frame.durationMs / speedRef.current;
        if (ms > 0) {
          schedule(ms);
          return;
        }
      }
      } catch (e) {
        if (!cancelled) { setRequestError(String(e)); setPhase('PAUSED'); }
      }
    }
    if (remainingRef.current > 0) schedule(remainingRef.current);
    else tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      remainingRef.current = Math.max(0, dueRef.current - performance.now());
    };
  }, [phase]);

  const settingsIssues = validateSettings(settingsFromForm(settingsForm));
  const defenderId = settingsForm.defenderCountryId;
  const hasBothSides =
    scenario.some((a) => a.countryId === defenderId) && scenario.some((a) => a.countryId !== defenderId);
  const canStart = !requestBusy && phase === 'SETUP' && settingsIssues.length === 0 && hasBothSides;

  async function initBattle(): Promise<boolean> {
    if (!canStart) return false;
    setRequestBusy(true); setRequestError('');
    let battle: BattleState;
    try { battle = await api.createSimulation(scenario, settingsFromForm(settingsForm)); }
    catch (e) { setRequestError(String(e)); return false; }
    finally { setRequestBusy(false); }
    scenarioAtStartRef.current = scenario.map((a) => ({ ...a, slots: a.slots.map((s) => ({ ...s })) }));
    rosterRef.current = [...scenarioAtStartRef.current];
    battleRef.current = battle;
    queueRef.current = [];
    lastArmiesRef.current = battle.armies;
    remainingRef.current = 0;
    setDisplay({ armies: battle.armies, durationMs: 0, anim: null, logEvent: null });
    setLog([]);
    syncEngine();
    return true;
  }

  async function start() {
    if (await initBattle()) setPhase('RUNNING');
  }

  async function stepOnce() {
    if (requestBusy) return;
    if (phase === 'SETUP' && !await initBattle()) return;
    if (phase === 'FINISHED') return;
    setPhase('PAUSED');
    remainingRef.current = 0;
    dueRef.current = 0;
    try { if (queueRef.current.length === 0) await pullEngine(); }
    catch (e) { setRequestError(String(e)); return; }
    // Step through displayed events, not the precomputed whole leader turn.
    let frame: PlayFrame | undefined;
    do {
      frame = queueRef.current.shift();
      if (frame) showFrame({ ...frame, stepped: true });
    } while (frame && frame.durationMs === 0 && queueRef.current.length > 0);
    if (battleRef.current?.outcome && queueRef.current.length === 0) setPhase('FINISHED');
  }

  function reset() {
    generation.current++;
    pendingRequest.current = null;
    setRequestBusy(false); setRequestError('');
    battleRef.current = null;
    queueRef.current = [];
    remainingRef.current = 0;
    if (scenarioAtStartRef.current) setScenario(scenarioAtStartRef.current);
    scenarioAtStartRef.current = null;
    rosterRef.current = [];
    setDisplay(null);
    setLog([]);
    setPhase('SETUP');
    syncEngine();
  }

  // ── Army form ──
  const draft = formToDraft(form);
  const others: Army[] = [...fieldArmies, ...engineView.pending];
  const armyIssues = validateArmyDraft(draft, others);
  const capacity = Number.isInteger(draft.leadership) ? soldierCapacity(draft.leadership) : 0;
  const draftTotal = draft.slots.reduce((s, x) => s + (Number.isFinite(x.count) ? x.count : 0), 0);
  const formLocked = phase === 'FINISHED' || engineView.outcome !== null;

  function addArmy(e: FormEvent) {
    e.preventDefault();
    if (armyIssues.length > 0 || formLocked || !form.ownerId.trim()) return;
    const country = countryById.get(draft.countryId);
    const all = new Set([...scenario, ...others].map((a) => a.id));
    let id = '';
    do id = `${draft.countryId}-${draft.type.toLowerCase()}-${idCounter.current++}`;
    while (all.has(id));
    const army: Army = {
      id,
      name: draft.name.trim(),
      ownerId: form.ownerId.trim(),
      countryId: draft.countryId,
      color: country?.color ?? '#888',
      type: draft.type,
      x: draft.x,
      y: draft.y,
      attack: draft.attack,
      speed: draft.speed,
      leadership: draft.leadership,
      food: draft.food,
      slots: draft.slots,
    };
    namesRef.current.set(id, army.name);
    if (phase === 'SETUP') setScenario((s) => [...s, army]);
    else if (battleRef.current) {
      battleRef.current = queueReinforcement(battleRef.current, army);
      rosterRef.current.push(army);
      syncEngine();
    }
    setForm((f) => ({ ...f, name: '' }));
  }

  function removeArmy(id: string) {
    setScenario((s) => s.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  const attackerCountry = countryById.get(scenario.find(a => a.countryId !== defenderId)?.countryId ?? '')
    ?? countries.find(c => c.id !== defenderId && c.id !== 'neutral');

  function loadNeutral(percent: 100 | 150 | 300) {
    if (phase !== 'SETUP' || !attackerCountry) return;
    const country = attackerCountry.id === 'neutral' ? countries.find(c => c.id !== 'neutral')! : attackerCountry;
    setScenario([...neutralScenario(percent), quickAttacker(country, 'INFANTRY', `quick-${idCounter.current++}`, form.ownerId.trim() || 'Player 1')]);
    setSettingsForm(f => ({ ...f, defenderCountryId: 'neutral' }));
    setForm(f => ({ ...f, countryId: country.id, x: '0', y: '12' }));
    setSelectedId(null);
  }

  function addQuick(type: TroopType) {
    if (phase !== 'SETUP' || !attackerCountry || !form.ownerId.trim()) return;
    const army = quickAttacker(attackerCountry, type, `quick-${idCounter.current++}`, form.ownerId.trim());
    // Pick an unoccupied perimeter cell if a custom defender is standing at the west gate.
    const cells = Array.from({ length: 25 }, (_, y) => ({ x: 0, y }));
    const cell = [{ x: army.x, y: army.y }, ...cells].find(c =>
      !scenario.some(a => a.countryId !== army.countryId && a.x === c.x && a.y === c.y));
    if (!cell) return;
    setScenario(s => [...s, { ...army, ...cell }]);
  }

  const setSlot = (i: number, patch: Partial<FormState['slots'][number]>) =>
    setForm((f) => ({ ...f, slots: f.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  function onCellClick(cell: GridCell) {
    if (!formLocked) setForm((f) => ({ ...f, x: String(cell.x), y: String(cell.y) }));
  }

  // ── Derived view ──
  const selected = fieldArmies.find((a) => a.id === selectedId) ?? engineView.pending.find((a) => a.id === selectedId);
  const frozen = phase !== 'SETUP';
  const statusText = { SETUP: L.t('setup'), RUNNING: L.t('running'), PAUSED: L.t('paused'), FINISHED: L.t('finished') }[phase];
  const outcome = engineView.outcome && (phase === 'FINISHED' || log.some((e) => e.kind === 'BATTLE_END')) ? engineView.outcome : null;
  const anim = display?.anim ? { ...display.anim, durationMs: display.stepped ? 0 : display.durationMs / speed } : null;
  const spawnCell = Number.isInteger(draft.x) && Number.isInteger(draft.y) ? [{ x: draft.x, y: draft.y }] : [];
  const countryLabel = (id: string) => L.country(countryById.get(id));

  return (
    <section className="bsandbox" aria-labelledby="bsandbox-title">
      <header className="bsandbox__head">
        <h2 id="bsandbox-title">{L.t('title')}</h2>
        <p className="bsandbox__note">{L.t('disclaimer')}</p>
      </header>
      {requestError && <p role="alert">{requestError}</p>}

      {phase === 'SETUP' && <section className="bpanel bsandbox__presets" aria-label={L.t('presets')}>
        <strong>{L.t('presets')}</strong>
        <div className="bsandbox__preset-buttons">
          {([100, 150, 300] as const).map(n => <button className="btn" key={n}
            disabled={!countryById.has('neutral') || !attackerCountry} onClick={() => loadNeutral(n)}>{L.t('neutralPreset', { n })}</button>)}
        </div>
        <p className="hint">{L.t('presetHint')}</p>
        <div className="bsandbox__preset-buttons">
          {TROOP_TYPES.map(type => <button className="btn btn--primary" key={type}
            disabled={!attackerCountry || !form.ownerId.trim()} onClick={() => addQuick(type)}>{L.t('quickAdd', { type: L.troop(type) })}</button>)}
        </div><p className="hint">{L.t('quickHint')}</p>
      </section>}

      {phase === 'FINISHED' && battleRef.current && <BattleResults roster={rosterRef.current} battle={battleRef.current} countries={countries} />}
      {battleRef.current && display && <BattleRoundStats roster={rosterRef.current} battle={{ ...battleRef.current, armies: display.armies, log: battleRef.current.log.filter(e => e.seq <= (log.at(-1)?.seq ?? 0)) }} countries={countries} />}

      {display?.logEvent?.kind === 'ATTACK' && (phase === 'RUNNING' || phase === 'PAUSED') &&
        <AttackViewer event={display.logEvent} armies={display.armies} durationMs={anim?.durationMs ?? 0}
          paused={phase === 'PAUSED' && !display.stepped} isPlaying={phase === 'RUNNING'}
          onTogglePause={() => setPhase(phase === 'RUNNING' ? 'PAUSED' : 'RUNNING')} />}

      <div className="bsandbox__main">
        <div className="bsandbox__field">
          <BattleGrid
            armies={fieldArmies}
            countries={countries}
            gates={gates}
            selectedArmyId={selectedId}
            onSelectArmy={setSelectedId}
            onCellClick={onCellClick}
            animation={phase === 'RUNNING' || phase === 'PAUSED' ? anim : null}
            paused={phase === 'PAUSED'}
            moveMs={MOVE_CELL_MS / speed}
            highlightCells={phase !== 'FINISHED' ? spawnCell : []}
          />

          <div className="bsandbox__controls">
            {phase === 'SETUP' && (
              <button type="button" className="btn btn--primary" onClick={start} disabled={!canStart}>
                {L.t('start')}
              </button>
            )}
            {phase === 'RUNNING' && (
              <button type="button" className="btn btn--primary" onClick={() => setPhase('PAUSED')}>
                {L.t('pause')}
              </button>
            )}
            {phase === 'PAUSED' && (
              <button type="button" className="btn btn--primary" onClick={() => setPhase('RUNNING')}>
                {L.t('resume')}
              </button>
            )}
            <button
              type="button"
              className="btn btn--ghost"
              onClick={stepOnce}
              disabled={requestBusy || phase === 'RUNNING' || phase === 'FINISHED' || (phase === 'SETUP' && !canStart)}
            >
              {L.t('step')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={reset} disabled={phase === 'SETUP'}>
              {L.t('reset')}
            </button>
            <label className="bsandbox__speed">
              <span>
                {L.t('speed')}: {L.t('speedValue', { n: speed })}
              </span>
              <input
                type="range"
                min={0}
                max={SPEEDS.length - 1}
                step={1}
                value={Math.max(0, SPEEDS.indexOf(speed))}
                onChange={(e) => setSpeed(SPEEDS[Number(e.target.value)])}
                aria-valuetext={L.t('speedValue', { n: speed })}
              />
            </label>
          </div>

          <div className="bsandbox__status" aria-live="polite">
            <span>
              <strong>{L.t('round')}:</strong> {engineView.round} / {settingsForm.maxRounds}
            </span>
            <span>
              <strong>{L.t('status')}:</strong> {statusText}
            </span>
            {display?.gap && phase !== 'FINISHED' && <span className="bsandbox__gap">{L.t('roundGap')}</span>}
            {outcome && (
              <span className={`bsandbox__outcome bsandbox__outcome--${outcome.winner}`}>
                {L.t('outcome', { side: L.side(outcome.winner) })} (
                {L.t(outcome.reason === 'ELIMINATION' ? 'byElimination' : 'byRoundLimit')})
              </span>
            )}
          </div>
          {phase === 'SETUP' && !hasBothSides && <p className="bsandbox__error">{L.t('needBothSides')}</p>}

          {selected && (
            <div className="bsandbox__selected">
              <h3>
                <span className="bgrid__swatch" style={{ background: selected.color }} /> {selected.name}
              </h3>
              <p>
                {countryLabel(selected.countryId)} · {L.troop(selected.type)} ·{' '}
                {L.side(selected.countryId === defenderId ? 'DEFENDER' : 'ATTACKER')}
                {selected.foodDepleted ? ` · ${L.t('noFood')}` : ''}
              </p>
              <p>
                {L.t('attack')} {selected.attack} · {L.t('speedStat')} {selected.speed} · {L.t('leadership')}{' '}
                {selected.leadership} · {L.t('food')} {L.num(selected.food)} · {L.t('position')} {selected.x},{' '}
                {selected.y}
              </p>
              <p>
                {L.t('slotsShort')}:{' '}
                {selected.slots.map((s, i) => (
                  <span key={i} className="bsandbox__slotchip">
                    {L.t('slot', { n: i + 1 })} × {L.num(s.count)}
                  </span>
                ))}
              </p>
            </div>
          )}
        </div>

        <div className="bsandbox__side">
          <form className="bpanel" onSubmit={addArmy}>
            <h3>{L.t('armyForm')}</h3>
            <fieldset disabled={formLocked} className="bform">
              <label className="bform__wide">
                {L.t('player')}
                <input required maxLength={40} value={form.ownerId} onChange={e => setForm({ ...form, ownerId: e.target.value })} />
              </label>
              <label className="bform__wide">
                {L.t('name')}
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} />
              </label>
              <label>
                {L.t('country')}
                <select value={form.countryId} onChange={(e) => setForm({ ...form, countryId: e.target.value })}>
                  {countries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {L.country(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {L.t('type')}
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TroopType })}>
                  {TROOP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {L.troop(t)}
                    </option>
                  ))}
                </select>
              </label>
              {(['attack', 'speed', 'leadership', 'food'] as const).map((k) => (
                <label key={k}>
                  {L.t(k === 'speed' ? 'speedStat' : k)}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={k === 'food' ? 0 : 1}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                {L.t('spawnX')}
                <input type="number" min={0} max={GRID_SIZE - 1} value={form.x} onChange={(e) => setForm({ ...form, x: e.target.value })} />
              </label>
              <label>
                {L.t('spawnY')}
                <input type="number" min={0} max={GRID_SIZE - 1} value={form.y} onChange={(e) => setForm({ ...form, y: e.target.value })} />
              </label>
              <div className="bform__wide bform__gates">
                <span>{L.t('useGate')}:</span>
                <button
                  type="button"
                  className="btn btn--quiet"
                  onClick={() => setForm({ ...form, x: String(CITY_CENTER.x), y: String(CITY_CENTER.y) })}
                >
                  {L.t('city')}
                </button>
                {gates.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => setForm({ ...form, x: String(g.x), y: String(g.y) })}
                  >
                    {L.gate(g)}
                  </button>
                ))}
              </div>
              <fieldset className="bform__wide bform__slots">
                <legend>{L.t('slots')}</legend>
                {form.slots.map((s, i) => (
                  <div key={i} className="bform__slot">
                    <span>{L.t('slot', { n: i + 1 })}</span>
                    <select
                      aria-label={`${L.t('slot', { n: i + 1 })} ${L.t('tier')}`}
                      value={s.tier}
                      onChange={(e) => setSlot(i, { tier: Number(e.target.value) as Tier })}
                    >
                      {TIERS.map((t) => (
                        <option key={t} value={t}>
                          T{t}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={`${L.t('slot', { n: i + 1 })} ${L.t('count')}`}
                      type="number"
                      min={0}
                      value={s.count}
                      onChange={(e) => setSlot(i, { count: e.target.value })}
                    />
                  </div>
                ))}
                <p className={`bform__cap${draftTotal > capacity ? ' is-error' : ''}`}>
                  {L.t('capacity', { total: L.num(draftTotal), capacity: L.num(capacity) })}
                </p>
              </fieldset>
              <p className="bform__wide bform__hint">{L.t('pickCellHint')}</p>
              {armyIssues.length > 0 && (
                <ul className="bform__wide bform__issues">
                  {armyIssues.map((i, n) => (
                    <li key={n}>{issueText(i, L)}</li>
                  ))}
                </ul>
              )}
              <button type="submit" className="btn btn--primary bform__wide" disabled={armyIssues.length > 0}>
                {phase === 'SETUP' ? L.t('addArmy') : L.t('addReinforcement')}
              </button>
            </fieldset>
          </form>

          <div className="bpanel">
            <h3>{L.t('armies')}</h3>
            {fieldArmies.length === 0 && <p className="bform__hint">{L.t('noArmies')}</p>}
            <ul className="barmy-list">
              {fieldArmies.map((a) => (
                <li key={a.id} className={a.id === selectedId ? 'is-selected' : undefined}>
                  <button type="button" className="barmy-list__pick" onClick={() => setSelectedId(a.id)}>
                    <span className="bgrid__swatch" style={{ background: a.color }} />
                    <span>
                      {a.name} · {L.troop(a.type)} · {L.num(totalSoldiers(a))} · ({a.x}, {a.y})
                      {a.foodDepleted ? ` · ${L.t('noFood')}` : ''}
                    </span>
                  </button>
                  {phase === 'SETUP' && (
                    <button type="button" className="btn btn--quiet" onClick={() => removeArmy(a.id)}>
                      {L.t('remove')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {engineView.pending.length > 0 && (
              <>
                <h4>{L.t('pending')}</h4>
                <ul className="barmy-list">
                  {engineView.pending.map((a) => (
                    <li key={a.id}>
                      <span className="bgrid__swatch" style={{ background: a.color }} />
                      {a.name} · {L.troop(a.type)} · {L.num(totalSoldiers(a))} · ({a.x}, {a.y})
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="bpanel">
            <h3>{L.t('settings')}</h3>
            {frozen && <p className="bform__hint">{L.t('settingsFrozen')}</p>}
            <fieldset disabled={frozen} className="bform">
              <label className="bform__wide">
                {L.t('defenderCountry')}
                <select
                  value={settingsForm.defenderCountryId}
                  onChange={(e) => setSettingsForm({ ...settingsForm, defenderCountryId: e.target.value })}
                >
                  {countries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {L.country(c)}
                    </option>
                  ))}
                </select>
              </label>
              <table className="bform__wide bform__tiers">
                <thead>
                  <tr>
                    <th scope="col">{L.t('tier')}</th>
                    <th scope="col">{L.t('tierAttack')}</th>
                    <th scope="col">{L.t('tierHp')}</th>
                  </tr>
                </thead>
                <tbody>
                  {TIERS.map((t, i) => (
                    <tr key={t}>
                      <th scope="row">T{t}</th>
                      {(['tierAttack', 'tierHp'] as const).map((k) => (
                        <td key={k}>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            aria-label={`T${t} ${L.t(k)}`}
                            value={settingsForm[k][i]}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                [k]: settingsForm[k].map((v, j) => (j === i ? e.target.value : v)),
                              })
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <label>
                {L.t('foodPerSoldier')}
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={settingsForm.foodPerSoldier}
                  onChange={(e) => setSettingsForm({ ...settingsForm, foodPerSoldier: e.target.value })}
                />
              </label>
              <label>
                {L.t('maxRounds')}
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settingsForm.maxRounds}
                  onChange={(e) => setSettingsForm({ ...settingsForm, maxRounds: e.target.value })}
                />
              </label>
              {settingsIssues.length > 0 && (
                <ul className="bform__wide bform__issues">
                  {settingsIssues.map((i, n) => (
                    <li key={n}>{issueText(i, L)}</li>
                  ))}
                </ul>
              )}
            </fieldset>
            <details className="bdetails">
              <summary>{L.t('formulaTitle')}</summary>
              <p>{L.t('formulaBody')}</p>
            </details>
            <details className="bdetails">
              <summary>{L.t('rulesTitle')}</summary>
              <p>{L.t('rulesBody')}</p>
            </details>
          </div>

          <div className="bpanel">
            <h3>{L.t('log')}</h3>
            {log.length === 0 ? (
              <p className="bform__hint">{L.t('logEmpty')}</p>
            ) : (
              <ol className="blog" role="log" aria-live="off" reversed>
                {[...log].reverse().map((e) => (
                  <li key={e.seq} className={`blog__item blog__item--${e.kind}`}>
                    <span className="blog__round">R{e.round}</span> {formatEvent(e, L, name)}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
