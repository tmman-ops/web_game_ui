// Deterministic, framework-free mock combat engine.
//
// The engine is a pure reducer: `stepBattle(state)` returns a new state plus the
// frames (event + army snapshot) produced by exactly one leader turn. It never
// touches the network, real resources, or kill progression.
//
// Rules follow docs/game-specification.md §4–§7. Where the specification is
// open, this prototype picks explicit, deterministic conventions:
//   • Distance and range are Manhattan (|dx| + |dy|); movement is orthogonal.
//   • Turn order: Speed descending, then army id ascending (string compare).
//   • Target: nearest enemy by Manhattan distance, then lowest army id.
//   • Armies may not enter or cross a cell occupied by an enemy-side army;
//     friendly armies may share and cross cells.
//   • Approach: stop at the first reachable cell within range (fewest steps,
//     then lowest y, then lowest x); if none, minimise remaining distance.
//   • PROVISIONAL casualty formula (no settled formula exists yet):
//       damage = soldiers × tierAttack[attackerTier] × (Attack / 50) × (1.5 if counter)
//       kills  = min(frontSlot.count, floor(damage / tierHp[frontSlotTier]))
//     Excess damage is discarded (never carries into the next slot).
//   • Food: each attacking slot pays soldiers × foodPerSoldier before attacking.
//     A slot that cannot pay does not attack. An army that, at the start of its
//     turn, cannot pay for any surviving slot becomes food-depleted for the rest
//     of the battle: it walks toward the nearest edge within its movement
//     allowance, then stays put and can still be attacked.
//   • Reinforcements are admitted only at round boundaries. A reinforcement
//     whose spawn cell holds an enemy army waits for a later round.
//   • Battle ends when one side has no armies on the field, or after
//     `maxRounds` complete rounds (defender victory).

import {
  GRID_SIZE,
  type Army,
  type ArmySlot,
  type BattleArmy,
  type BattleEvent,
  type BattleFrame,
  type BattleOutcome,
  type BattleSide,
  type BattleState,
  type CombatSettings,
  type GridCell,
  type StepResult,
  type TierValues,
  type TroopType,
} from './types';

export const DEFAULT_MOVEMENT: Record<TroopType, number> = { INFANTRY: 3, CAVALRY: 6, ARCHER: 3 };
export const DEFAULT_RANGE: Record<TroopType, number> = { INFANTRY: 1, CAVALRY: 1, ARCHER: 2 };
/** Infantry counters archers, archers counter cavalry, cavalry counters infantry. */
export const COUNTERS: Record<TroopType, TroopType> = {
  INFANTRY: 'ARCHER',
  ARCHER: 'CAVALRY',
  CAVALRY: 'INFANTRY',
};
/** EXPERIMENTAL defaults, chosen so typical 1,000-soldier battles last several rounds. */
export const DEFAULT_TIER_ATTACK: TierValues = [4, 6, 9, 13];
export const DEFAULT_TIER_HP: TierValues = [20, 28, 38, 50];

export function createDefaultSettings(defenderCountryId: string): CombatSettings {
  return {
    defenderCountryId,
    tierAttack: [...DEFAULT_TIER_ATTACK],
    tierHp: [...DEFAULT_TIER_HP],
    foodPerSoldier: 1,
    counterBonus: 0.5,
    attackBaseline: 50,
    maxRounds: 100,
    movement: { ...DEFAULT_MOVEMENT },
    range: { ...DEFAULT_RANGE },
  };
}

// ── Small helpers ────────────────────────────────────────────────────────────

export function soldierCapacity(leadership: number): number {
  return Math.floor((1000 * leadership) / 50);
}

export function totalSoldiers(army: Pick<Army, 'slots'>): number {
  return army.slots.reduce((sum, s) => sum + s.count, 0);
}

export function manhattan(a: GridCell, b: GridCell): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function isCounter(attacker: TroopType, target: TroopType): boolean {
  return COUNTERS[attacker] === target;
}

export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Speed descending, then id ascending. */
export function orderTurns<T extends Pick<Army, 'id' | 'speed'>>(armies: readonly T[]): T[] {
  return [...armies].sort((a, b) => b.speed - a.speed || compareIds(a.id, b.id));
}

export interface CasualtyResult {
  damage: number;
  kills: number;
  counter: boolean;
}

/** PROVISIONAL casualty formula — see the header comment. */
export function computeCasualties(
  settings: Pick<CombatSettings, 'tierAttack' | 'tierHp' | 'counterBonus' | 'attackBaseline'>,
  attacker: { type: TroopType; attack: number },
  slot: ArmySlot,
  target: { type: TroopType },
  targetSlot: ArmySlot,
): CasualtyResult {
  const counter = isCounter(attacker.type, target.type);
  const multiplier = (attacker.attack / settings.attackBaseline) * (counter ? 1 + settings.counterBonus : 1);
  const damage = slot.count * settings.tierAttack[slot.tier - 1] * multiplier;
  const hp = settings.tierHp[targetSlot.tier - 1];
  const raw = hp > 0 ? Math.floor(damage / hp + 1e-9) : targetSlot.count;
  return { damage: round3(damage), kills: Math.max(0, Math.min(targetSlot.count, raw)), counter };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function sideOf(army: Pick<Army, 'countryId'>, settings: Pick<CombatSettings, 'defenderCountryId'>): BattleSide {
  return army.countryId === settings.defenderCountryId ? 'DEFENDER' : 'ATTACKER';
}

function cloneArmy<T extends Army>(army: T): T {
  return { ...army, slots: army.slots.map((s) => ({ ...s })) };
}

function cloneState(state: BattleState): BattleState {
  return {
    ...state,
    armies: state.armies.map(cloneArmy),
    pending: state.pending.map(cloneArmy),
    turnQueue: [...state.turnQueue],
    log: [...state.log],
  };
}

function toBattleArmy(army: Army, settings: CombatSettings): BattleArmy | null {
  const slots = army.slots.filter((s) => s.count > 0).map((s) => ({ ...s }));
  if (slots.length === 0) return null;
  return { ...army, slots, side: sideOf(army, settings), foodDepleted: Boolean(army.foodDepleted) };
}

// ── Construction ─────────────────────────────────────────────────────────────

/**
 * Create a battle. Armies keep their configured coordinates exactly. Settings
 * are copied and frozen; later edits to the input do not affect this battle.
 */
export function createBattle(armies: readonly Army[], settings: CombatSettings): BattleState {
  const frozen: CombatSettings = Object.freeze({
    ...settings,
    tierAttack: [...settings.tierAttack] as TierValues,
    tierHp: [...settings.tierHp] as TierValues,
    movement: { ...settings.movement },
    range: { ...settings.range },
  });
  return {
    settings: frozen,
    round: 0,
    armies: armies.map((a) => toBattleArmy(a, frozen)).filter((a): a is BattleArmy => a !== null),
    pending: [],
    turnQueue: [],
    outcome: null,
    log: [],
    nextSeq: 1,
  };
}

/** Queue a reinforcement; it joins at the start of the next round. */
export function queueReinforcement(state: BattleState, army: Army): BattleState {
  if (state.outcome) return state;
  const next = cloneState(state);
  next.pending.push(cloneArmy(army));
  return next;
}

// ── Pathfinding ──────────────────────────────────────────────────────────────

const NEIGHBOURS: readonly [number, number][] = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];

const key = (x: number, y: number) => y * GRID_SIZE + x;

interface Reach {
  steps: number;
  parent: number;
}

/** Breadth-first search over orthogonal moves, avoiding blocked cells. */
function reachable(start: GridCell, blocked: ReadonlySet<number>, maxSteps: number): Map<number, Reach> {
  const seen = new Map<number, Reach>();
  const startKey = key(start.x, start.y);
  seen.set(startKey, { steps: 0, parent: -1 });
  let frontier = [startKey];
  for (let step = 1; step <= maxSteps && frontier.length > 0; step++) {
    const next: number[] = [];
    for (const k of frontier) {
      const x = k % GRID_SIZE;
      const y = Math.floor(k / GRID_SIZE);
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
        const nk = key(nx, ny);
        if (seen.has(nk) || blocked.has(nk)) continue;
        seen.set(nk, { steps: step, parent: k });
        next.push(nk);
      }
    }
    frontier = next;
  }
  return seen;
}

function pathTo(reach: Map<number, Reach>, target: number): GridCell[] {
  const path: GridCell[] = [];
  let k = target;
  while (k !== -1) {
    path.push({ x: k % GRID_SIZE, y: Math.floor(k / GRID_SIZE) });
    k = reach.get(k)!.parent;
  }
  return path.reverse();
}

function blockedFor(army: BattleArmy, armies: readonly BattleArmy[]): Set<number> {
  const blocked = new Set<number>();
  for (const other of armies) if (other.side !== army.side) blocked.add(key(other.x, other.y));
  return blocked;
}

function pickBest(
  reach: Map<number, Reach>,
  score: (cell: GridCell, steps: number) => number[] | null,
): number | null {
  let best: number | null = null;
  let bestScore: number[] | null = null;
  for (const [k, r] of reach) {
    const cell = { x: k % GRID_SIZE, y: Math.floor(k / GRID_SIZE) };
    const s = score(cell, r.steps);
    if (!s) continue;
    const full = [...s, cell.y, cell.x];
    if (!bestScore || lexLess(full, bestScore)) {
      best = k;
      bestScore = full;
    }
  }
  return best;
}

function lexLess(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** Path (including the start cell) toward `target`, within the movement allowance. */
export function planApproach(
  army: BattleArmy,
  target: GridCell,
  armies: readonly BattleArmy[],
  settings: CombatSettings,
): GridCell[] {
  const range = settings.range[army.type];
  const reach = reachable(army, blockedFor(army, armies), settings.movement[army.type]);
  const inRange = pickBest(reach, (c, steps) => (manhattan(c, target) <= range ? [steps] : null));
  const chosen = inRange ?? pickBest(reach, (c, steps) => [manhattan(c, target), steps]);
  return chosen === null ? [{ x: army.x, y: army.y }] : pathTo(reach, chosen);
}

/** Path (including the start cell) toward the nearest reachable edge, truncated to the allowance. */
export function planEdgeRetreat(
  army: BattleArmy,
  armies: readonly BattleArmy[],
  settings: CombatSettings,
): GridCell[] {
  const last = GRID_SIZE - 1;
  const onEdge = (c: GridCell) => c.x === 0 || c.y === 0 || c.x === last || c.y === last;
  if (onEdge(army)) return [{ x: army.x, y: army.y }];
  const reach = reachable(army, blockedFor(army, armies), GRID_SIZE * GRID_SIZE);
  const edge = pickBest(reach, (c, steps) => (onEdge(c) ? [steps] : null));
  if (edge === null) return [{ x: army.x, y: army.y }];
  return pathTo(reach, edge).slice(0, settings.movement[army.type] + 1);
}

export function nearestEnemy(
  army: BattleArmy,
  armies: readonly BattleArmy[],
  maxDistance = Infinity,
): BattleArmy | null {
  let best: BattleArmy | null = null;
  let bestDist = Infinity;
  for (const other of armies) {
    if (other.side === army.side) continue;
    const d = manhattan(army, other);
    if (d > maxDistance) continue;
    if (d < bestDist || (d === bestDist && best && compareIds(other.id, best.id) < 0)) {
      best = other;
      bestDist = d;
    }
  }
  return best;
}

function canPayAnySlot(army: BattleArmy, foodPerSoldier: number): boolean {
  if (foodPerSoldier <= 0) return true;
  return army.slots.some((s) => s.count * foodPerSoldier <= army.food + 1e-9);
}

export function checkElimination(armies: readonly BattleArmy[], round: number): BattleOutcome | null {
  const hasDefender = armies.some((a) => a.side === 'DEFENDER');
  const hasAttacker = armies.some((a) => a.side === 'ATTACKER');
  if (!hasAttacker) return { winner: 'DEFENDER', reason: 'ELIMINATION', round };
  if (!hasDefender) return { winner: 'ATTACKER', reason: 'ELIMINATION', round };
  return null;
}

// ── Reducer ──────────────────────────────────────────────────────────────────

type EventInput = BattleEvent extends infer E ? (E extends BattleEvent ? Omit<E, 'seq' | 'round'> : never) : never;

/** Advance the battle by one leader turn (starting a new round first when needed). */
export function stepBattle(input: BattleState): StepResult {
  if (input.outcome) return { state: input, frames: [] };
  const s = cloneState(input);
  const { settings } = s;
  const frames: BattleFrame[] = [];
  const emit = (e: EventInput) => {
    const event = { ...e, seq: s.nextSeq++, round: s.round } as BattleEvent;
    s.log.push(event);
    frames.push({ event, armies: s.armies.map(cloneArmy) });
  };
  const finish = (outcome: BattleOutcome) => {
    s.outcome = outcome;
    s.turnQueue = [];
    emit({ kind: 'BATTLE_END', outcome });
  };

  if (s.turnQueue.length === 0) {
    const early = checkElimination(s.armies, s.round);
    if (early) {
      finish(early);
      return { state: s, frames };
    }
    s.round += 1;
    emit({ kind: 'ROUND_START' });
    const admitted: string[] = [];
    const stillPending: Army[] = [];
    for (const r of s.pending) {
      const army = toBattleArmy(r, settings);
      if (!army) continue;
      const blocked = s.armies.some((a) => a.side !== army.side && a.x === army.x && a.y === army.y);
      if (blocked) {
        stillPending.push(r);
        emit({ kind: 'REINFORCEMENT_DELAYED', armyId: r.id });
        continue;
      }
      s.armies.push(army);
      admitted.push(army.id);
    }
    s.pending = stillPending;
    if (admitted.length > 0) emit({ kind: 'REINFORCEMENTS', armyIds: admitted });
    s.turnQueue = orderTurns(s.armies).map((a) => a.id);
  }

  let actor: BattleArmy | undefined;
  while (!actor && s.turnQueue.length > 0) {
    const id = s.turnQueue.shift()!;
    actor = s.armies.find((a) => a.id === id);
  }

  if (actor) takeTurn(actor);

  if (!s.outcome && s.turnQueue.length === 0 && s.round >= settings.maxRounds) {
    finish({ winner: 'DEFENDER', reason: 'ROUND_LIMIT', round: s.round });
  }
  return { state: s, frames };

  function takeTurn(army: BattleArmy) {
    emit({ kind: 'TURN_START', armyId: army.id });
    if (!army.foodDepleted && !canPayAnySlot(army, settings.foodPerSoldier)) {
      army.foodDepleted = true;
      emit({ kind: 'FOOD_DEPLETED', armyId: army.id });
    }
    if (army.foodDepleted) {
      emit({ kind: 'NO_FOOD_FOCUS', armyId: army.id });
      move(army, planEdgeRetreat(army, s.armies, settings));
      return;
    }

    const range = settings.range[army.type];
    const target = nearestEnemy(army, s.armies);
    if (target && manhattan(army, target) > range) move(army, planApproach(army, target, s.armies, settings));

    // All surviving slots attack in order before the next leader acts.
    // The acting army's own slots cannot shrink during its turn (no retaliation).
    for (let i = 0; i < army.slots.length; i++) {
      const slot = army.slots[i];
      const enemy = nearestEnemy(army, s.armies, range);
      if (!enemy) {
        if (i === 0) emit({ kind: 'NO_TARGET', armyId: army.id });
        break;
      }
      const cost = slot.count * settings.foodPerSoldier;
      if (cost > army.food + 1e-9) {
        emit({
          kind: 'SLOT_NO_FOOD',
          armyId: army.id,
          slotIndex: i,
          tier: slot.tier,
          soldiers: slot.count,
          foodNeeded: round3(cost),
          foodLeft: army.food,
        });
        continue;
      }
      army.food = Math.max(0, round3(army.food - cost));
      const front = enemy.slots[0];
      const result = computeCasualties(settings, army, slot, enemy, front);
      front.count -= result.kills;
      emit({
        kind: 'ATTACK',
        armyId: army.id,
        troopType: army.type,
        slotIndex: i,
        tier: slot.tier,
        soldiers: slot.count,
        targetId: enemy.id,
        targetType: enemy.type,
        targetTier: front.tier,
        from: { x: army.x, y: army.y },
        to: { x: enemy.x, y: enemy.y },
        distance: manhattan(army, enemy),
        counter: result.counter,
        damage: result.damage,
        kills: result.kills,
        foodSpent: round3(cost),
      });
      if (front.count <= 0) {
        enemy.slots.shift();
        emit({ kind: 'SLOT_DESTROYED', armyId: enemy.id, tier: front.tier });
      }
      if (enemy.slots.length === 0) {
        s.armies = s.armies.filter((a) => a.id !== enemy.id);
        emit({ kind: 'ARMY_DESTROYED', armyId: enemy.id });
        const outcome = checkElimination(s.armies, s.round);
        if (outcome) {
          finish(outcome);
          return;
        }
      }
    }
  }

  function move(army: BattleArmy, path: GridCell[]) {
    if (path.length <= 1) return;
    const end = path[path.length - 1];
    army.x = end.x;
    army.y = end.y;
    emit({ kind: 'MOVE', armyId: army.id, path });
  }
}

/** Step until the battle ends (or `maxSteps` turns), collecting every frame. Handy for tests/tools. */
export function runBattle(state: BattleState, maxSteps = 100_000): StepResult {
  let current = state;
  const frames: BattleFrame[] = [];
  for (let i = 0; i < maxSteps && !current.outcome; i++) {
    const r = stepBattle(current);
    current = r.state;
    frames.push(...r.frames);
  }
  return { state: current, frames };
}
