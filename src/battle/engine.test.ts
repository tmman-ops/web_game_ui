import { describe, expect, it } from 'vitest';
import {
  computeCasualties,
  createBattle,
  createDefaultSettings,
  orderTurns,
  planApproach,
  queueReinforcement,
  runBattle,
  soldierCapacity,
  stepBattle,
} from './engine';
import type { Army, BattleEvent, BattleState, CombatSettings } from './types';
import { validateArmyDraft, type ArmyDraft } from './validation';
import { battleStatistics } from './statistics';
import { neutralScenario, quickAttacker } from './scenario';

const DEF = 'red';
const ATT = 'blue';

it('reports country and player totals including admitted but not blocked reinforcements', () => {
  const defender = army({ id: 'd', countryId: DEF, food: 0, speed: 1 });
  const attacker = army({ id: 'a', ownerId: 'Alice', countryId: ATT, x: 1, slots: [{ tier: 1, count: 40 }] });
  const reinforcement = army({ id: 'r', ownerId: 'Alice', countryId: ATT, x: 1, slots: [{ tier: 1, count: 10 }] });
  const blocked = army({ id: 'b', ownerId: 'Bob', countryId: ATT, slots: [{ tier: 1, count: 999 }] });
  let state = createBattle([defender, attacker], settings({ maxRounds: 1 }));
  state = queueReinforcement(queueReinforcement(state, reinforcement), blocked);
  const result = battleStatistics([defender, attacker, reinforcement, blocked], runBattle(state).state);
  expect(result.countries).toEqual([
    { countryId: DEF, ownerId: null, committed: 100, survivors: 50, losses: 50, kills: 0, foodSpent: 0 },
    { countryId: ATT, ownerId: null, committed: 50, survivors: 50, losses: 0, kills: 50, foodSpent: 50 },
  ]);
  expect(result.players).toEqual([result.countries[0], { ...result.countries[1], ownerId: 'Alice' }]);
});

it('preserves a destroyed player in battle results and credits only actual kills, not excess damage', () => {
  const defender = army({ id: 'd', ownerId: 'D', countryId: DEF, slots: [{ tier: 1, count: 7 }] });
  const attacker = army({ id: 'a', ownerId: 'A', countryId: ATT, x: 1, speed: 99 });
  const result = battleStatistics([defender, attacker], runBattle(createBattle([defender, attacker], settings())).state);
  expect(result.players).toEqual([
    { countryId: DEF, ownerId: 'D', committed: 7, survivors: 0, losses: 7, kills: 0, foodSpent: 0 },
    { countryId: ATT, ownerId: 'A', committed: 100, survivors: 100, losses: 0, kills: 7, foodSpent: 100 },
  ]);
});

it('provides valid ten-army neutral presets and five-slot quick attackers', () => {
  for (const percent of [100, 150, 400] as const) {
    const armies = neutralScenario(percent);
    expect(armies).toHaveLength(10);
    expect(armies.map(a => a.slots[0].tier)).toEqual([1, 1, 1, 1, 1, 1, 3, 3, 3, 4]);
    expect(armies.reduce((s, a) => s + a.slots[0].count, 0)).toBe(percent * 15);
    expect(new Set(armies.map(a => `${a.x},${a.y}`)).size).toBe(10);
    const attacker = quickAttacker({ id: ATT, name: 'Blue', nameZh: '藍', color: '#00f' }, 'CAVALRY', 'quick', 'P');
    expect(attacker.slots.map(s => s.count)).toEqual([200, 200, 200, 200, 200]);
    for (const a of [...armies, attacker]) expect(validateArmyDraft(a, [...armies, attacker])).toEqual([]);
  }
});

function settings(over: Partial<CombatSettings> = {}): CombatSettings {
  // Round-number values make casualty arithmetic easy to check by hand.
  return { ...createDefaultSettings(DEF), tierAttack: [10, 10, 10, 10], tierHp: [10, 10, 10, 10], ...over };
}

function army(over: Partial<Army> & Pick<Army, 'id' | 'countryId'>): Army {
  return {
    name: over.id,
    color: over.countryId === DEF ? '#c33' : '#33c',
    type: 'INFANTRY',
    x: 0,
    y: 0,
    attack: 50,
    speed: 50,
    leadership: 50,
    food: 100_000,
    slots: [{ tier: 1, count: 100 }],
    ...over,
  };
}

function kinds(events: BattleEvent[]) {
  return events.map((e) => e.kind);
}

function eventsOf(state: BattleState, kind: BattleEvent['kind']) {
  return state.log.filter((e) => e.kind === kind);
}

function attacks(state: BattleState) {
  return state.log.filter((e): e is Extract<BattleEvent, { kind: 'ATTACK' }> => e.kind === 'ATTACK');
}

function step(state: BattleState, n = 1): BattleState {
  for (let i = 0; i < n; i++) state = stepBattle(state).state;
  return state;
}

describe('turn order', () => {
  it('sorts by speed descending with a stable id tiebreak', () => {
    const order = orderTurns([
      { id: 'b', speed: 50 },
      { id: 'a', speed: 50 },
      { id: 'z', speed: 70 },
      { id: 'c', speed: 10 },
    ]).map((a) => a.id);
    expect(order).toEqual(['z', 'a', 'b', 'c']);
  });

  it('acts in that order within a round', () => {
    const state = createBattle(
      [
        army({ id: 'd2', countryId: DEF, x: 0, y: 0, speed: 40 }),
        army({ id: 'd1', countryId: DEF, x: 0, y: 1, speed: 40 }),
        army({ id: 'a1', countryId: ATT, x: 24, y: 24, speed: 90 }),
      ],
      settings(),
    );
    const after = step(state, 3);
    expect(eventsOf(after, 'TURN_START').map((e) => (e as { armyId: string }).armyId)).toEqual(['a1', 'd1', 'd2']);
  });
});

describe('movement, range and targeting', () => {
  it('archers attack from range 2 without moving; infantry must close in', () => {
    const archer = army({ id: 'a-arch', countryId: ATT, type: 'ARCHER', x: 10, y: 10, speed: 90 });
    const inf = army({ id: 'd-inf', countryId: DEF, type: 'INFANTRY', x: 12, y: 10, speed: 10, slots: [{ tier: 1, count: 1000 }] });
    let state = createBattle([archer, inf], settings());
    const first = stepBattle(state);
    expect(kinds(first.frames.map((f) => f.event))).not.toContain('MOVE');
    expect(first.frames.some((f) => f.event.kind === 'ATTACK')).toBe(true);
    state = first.state;
    const second = stepBattle(state);
    const move = second.frames.find((f) => f.event.kind === 'MOVE')?.event as Extract<BattleEvent, { kind: 'MOVE' }>;
    expect(move.path.at(-1)).toEqual({ x: 11, y: 10 });
  });

  it('uses Manhattan distance: a diagonal neighbour is out of melee range', () => {
    const state = createBattle(
      [army({ id: 'a', countryId: ATT, x: 5, y: 5, speed: 90 }), army({ id: 'd', countryId: DEF, x: 6, y: 6 })],
      settings(),
    );
    const { frames } = stepBattle(state);
    const move = frames.find((f) => f.event.kind === 'MOVE')!.event as Extract<BattleEvent, { kind: 'MOVE' }>;
    expect(move.path).toHaveLength(2); // exactly one orthogonal step
    const [a, b] = move.path;
    expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBe(1);
  });

  it('respects per-type movement allowance (infantry 3, cavalry 6)', () => {
    const mk = (type: Army['type']) =>
      createBattle(
        [army({ id: 'a', countryId: ATT, type, x: 0, y: 0, speed: 90 }), army({ id: 'd', countryId: DEF, x: 20, y: 0 })],
        settings(),
      );
    const inf = stepBattle(mk('INFANTRY')).state.armies.find((a) => a.id === 'a')!;
    const cav = stepBattle(mk('CAVALRY')).state.armies.find((a) => a.id === 'a')!;
    expect(inf.x).toBe(3);
    expect(cav.x).toBe(6);
  });

  it('targets the nearest enemy, breaking distance ties by lowest id', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, type: 'ARCHER', x: 10, y: 10, speed: 90 }),
        army({ id: 'd-b', countryId: DEF, x: 12, y: 10 }),
        army({ id: 'd-a', countryId: DEF, x: 10, y: 12 }),
        army({ id: 'd-far', countryId: DEF, x: 20, y: 20 }),
      ],
      settings(),
    );
    const first = attacks(stepBattle(state).state)[0];
    expect(first.targetId).toBe('d-a');
  });

  it('does not walk through enemy-occupied cells', () => {
    // An enemy wall at x=2, y=2..8 stands between the cavalry and its goal.
    const wall = [2, 3, 4, 5, 6, 7, 8].map((y) => army({ id: `w${y}`, countryId: DEF, x: 2, y }));
    const state = createBattle([army({ id: 'a', countryId: ATT, type: 'CAVALRY', x: 0, y: 5 }), ...wall], settings());
    const path = planApproach(state.armies[0], { x: 4, y: 5 }, state.armies, state.settings);
    expect(path.length).toBeGreaterThan(1);
    expect(path.length).toBeLessThanOrEqual(7);
    for (const c of path) expect(c.x === 2 && c.y >= 2 && c.y <= 8).toBe(false);
    for (let i = 1; i < path.length; i++) {
      expect(Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y)).toBe(1);
    }
  });

  it('preserves starting coordinates when the battle is created', () => {
    const input = [army({ id: 'a', countryId: ATT, x: 3, y: 17 }), army({ id: 'd', countryId: DEF, x: 12, y: 12 })];
    const state = createBattle(input, settings());
    expect(state.armies.map((a) => [a.id, a.x, a.y])).toEqual([
      ['a', 3, 17],
      ['d', 12, 12],
    ]);
  });
});

describe('slots and casualties', () => {
  it('hits only the front slot; excess damage never carries over', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, speed: 90, slots: [{ tier: 1, count: 1000 }] }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [{ tier: 1, count: 5 }, { tier: 2, count: 300 }] }),
      ],
      settings(),
    );
    const after = stepBattle(state).state;
    const atk = attacks(after);
    expect(atk).toHaveLength(1);
    expect(atk[0].kills).toBe(5);
    const d = after.armies.find((x) => x.id === 'd')!;
    expect(d.slots).toEqual([{ tier: 2, count: 300 }]); // empty slot removed, next untouched
    expect(eventsOf(after, 'SLOT_DESTROYED')).toHaveLength(1);
  });

  it('every surviving slot attacks in slot order before the next leader acts', () => {
    const slots: Army['slots'] = [
      { tier: 1, count: 50 }, { tier: 2, count: 60 }, { tier: 3, count: 70 },
      { tier: 4, count: 80 }, { tier: 1, count: 90 },
    ];
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, speed: 90, slots }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [
          { tier: 1, count: 1 }, { tier: 2, count: 200 }, { tier: 3, count: 200 },
        ] }),
      ],
      settings(),
    );
    const { frames } = stepBattle(state);
    const ev = frames.map((f) => f.event);
    const slotOrder = ev.filter((e) => e.kind === 'ATTACK').map((e) => (e as { slotIndex: number }).slotIndex);
    expect(slotOrder).toEqual([0, 1, 2, 3, 4]);
    // Each viewer frame retains that strike's casualties, including a destroyed
    // front slot until its removal event. Later strikes must not mutate it.
    expect(frames.filter(f => f.event.kind === 'ATTACK')
      .map(f => f.armies.find(a => a.id === 'd')!.slots.map(s => s.count)))
      .toEqual([[0, 200, 200], [140, 200], [70, 200], [0, 200], [110]]);
    expect(ev.filter((e) => e.kind === 'TURN_START')).toHaveLength(1);
  });

  it('removes an army with zero soldiers and declares elimination', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, speed: 90, slots: [{ tier: 1, count: 100 }] }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [{ tier: 1, count: 50 }] }),
      ],
      settings(),
    );
    const after = stepBattle(state).state;
    expect(after.armies.map((a) => a.id)).toEqual(['a']);
    expect(after.outcome).toEqual({ winner: 'ATTACKER', reason: 'ELIMINATION', round: 1 });
    expect(kinds(after.log).slice(-2)).toEqual(['ARMY_DESTROYED', 'BATTLE_END']);
  });

  it('has no retaliation: the defender loses soldiers but deals none on the attacker turn', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, speed: 90, slots: [{ tier: 1, count: 10 }] }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [{ tier: 1, count: 1000 }] }),
      ],
      settings(),
    );
    const after = stepBattle(state).state;
    expect(after.armies.find((a) => a.id === 'a')!.slots).toEqual([{ tier: 1, count: 10 }]);
    expect(after.armies.find((a) => a.id === 'd')!.slots[0].count).toBe(990);
  });
});

describe('damage modifiers', () => {
  const s = settings();
  it('applies +50% for each counter pair and nothing in reverse', () => {
    const slot = { tier: 1 as const, count: 100 };
    const hit = (a: Army['type'], t: Army['type']) =>
      computeCasualties(s, { type: a, attack: 50 }, slot, { type: t }, { tier: 1, count: 10_000 }).kills;
    expect(hit('INFANTRY', 'ARCHER')).toBe(150);
    expect(hit('ARCHER', 'CAVALRY')).toBe(150);
    expect(hit('CAVALRY', 'INFANTRY')).toBe(150);
    expect(hit('ARCHER', 'INFANTRY')).toBe(100);
    expect(hit('INFANTRY', 'CAVALRY')).toBe(100);
    expect(hit('INFANTRY', 'INFANTRY')).toBe(100);
  });

  it('scales by leader Attack / 50 and uses tier attack and target tier HP', () => {
    const custom = settings({ tierAttack: [1, 2, 3, 4], tierHp: [1, 2, 3, 4] });
    const r = computeCasualties(custom, { type: 'INFANTRY', attack: 60 }, { tier: 3, count: 100 }, { type: 'INFANTRY' }, { tier: 4, count: 10_000 });
    expect(r.damage).toBeCloseTo(360); // 100 × 3 × 1.2
    expect(r.kills).toBe(90); // floor(360 / 4)
  });
});

describe('food', () => {
  it('charges food per attacking soldier', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, speed: 90, food: 1000, slots: [{ tier: 1, count: 30 }, { tier: 1, count: 20 }] }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [{ tier: 1, count: 1000 }] }),
      ],
      settings({ foodPerSoldier: 2 }),
    );
    const after = stepBattle(state).state;
    expect(after.armies.find((a) => a.id === 'a')!.food).toBe(1000 - 2 * 50);
    expect(attacks(after).map((e) => e.foodSpent)).toEqual([60, 40]);
  });

  it('skips a slot that cannot pay, but a cheaper later slot still attacks', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, speed: 90, food: 25, slots: [{ tier: 1, count: 100 }, { tier: 1, count: 20 }] }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [{ tier: 1, count: 1000 }] }),
      ],
      settings(),
    );
    const after = stepBattle(state).state;
    expect(kinds(after.log)).toContain('SLOT_NO_FOOD');
    expect(attacks(after).map((e) => e.slotIndex)).toEqual([1]);
    expect(after.armies.find((a) => a.id === 'a')!.food).toBe(5);
  });

  it('a food-depleted army walks toward the nearest edge, then stays; battle continues', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 5, y: 12, speed: 90, food: 0 }),
        army({ id: 'd', countryId: DEF, x: 12, y: 12, slots: [{ tier: 1, count: 1 }], food: 0 }),
      ],
      settings({ maxRounds: 5 }),
    );
    let s1 = stepBattle(state);
    expect(kinds(s1.frames.map((f) => f.event))).toEqual(['ROUND_START', 'TURN_START', 'FOOD_DEPLETED', 'NO_FOOD_FOCUS', 'MOVE']);
    expect(s1.state.armies.find((a) => a.id === 'a')).toMatchObject({ x: 2, y: 12, foodDepleted: true });
    let s = s1.state;
    s = step(s, 3); // d turn, round 2 a turn (reaches x=0? 2→0), d turn
    expect(s.armies.find((a) => a.id === 'a')).toMatchObject({ x: 0, y: 12 });
    s1 = stepBattle(s); // round 3: stationary at the edge
    expect(kinds(s1.frames.map((f) => f.event))).not.toContain('MOVE');
    expect(s1.state.outcome).toBeNull();
    const end = runBattle(s1.state).state;
    expect(end.outcome).toEqual({ winner: 'DEFENDER', reason: 'ROUND_LIMIT', round: 5 });
  });

  it('a stationary food-depleted army can still be attacked', () => {
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 12, food: 0, speed: 90 }),
        army({ id: 'd', countryId: DEF, x: 1, y: 12, speed: 10, slots: [{ tier: 1, count: 500 }] }),
      ],
      settings(),
    );
    const end = runBattle(state).state;
    expect(end.outcome?.winner).toBe('DEFENDER');
    expect(end.outcome?.reason).toBe('ELIMINATION');
  });
});

describe('round limit and reinforcements', () => {
  it('declares a defender victory after maxRounds (default 100)', () => {
    expect(createDefaultSettings(DEF).maxRounds).toBe(100);
    // Too weak to ever kill (1 × 10 / 1000 floors to 0), so nobody dies.
    const state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, slots: [{ tier: 1, count: 1 }] }),
        army({ id: 'd', countryId: DEF, x: 1, y: 0, slots: [{ tier: 1, count: 1 }] }),
      ],
      settings({ maxRounds: 100, tierHp: [1000, 1000, 1000, 1000] }),
    );
    const end = runBattle(state).state;
    expect(end.round).toBe(100);
    expect(end.outcome).toEqual({ winner: 'DEFENDER', reason: 'ROUND_LIMIT', round: 100 });
  });

  it('admits mid-round reinforcements only at the next round start', () => {
    let state = createBattle(
      [
        army({ id: 'a', countryId: ATT, x: 0, y: 0, slots: [{ tier: 1, count: 1 }] }),
        army({ id: 'd', countryId: DEF, x: 20, y: 20, slots: [{ tier: 1, count: 1 }] }),
      ],
      settings(),
    );
    state = step(state, 1); // round 1, first turn
    state = queueReinforcement(state, army({ id: 'r', countryId: ATT, x: 0, y: 24, speed: 999 }));
    expect(state.armies.map((a) => a.id)).not.toContain('r');
    const rest = stepBattle(state); // second turn of round 1
    expect(rest.state.round).toBe(1);
    expect(rest.state.armies.map((a) => a.id)).not.toContain('r');
    const next = stepBattle(rest.state); // round 2 begins
    expect(kinds(next.frames.map((f) => f.event)).slice(0, 3)).toEqual(['ROUND_START', 'REINFORCEMENTS', 'TURN_START']);
    expect(next.frames[2].event).toMatchObject({ armyId: 'r', round: 2 });
  });

  it('is deterministic for identical inputs', () => {
    const input = [
      army({ id: 'a1', countryId: ATT, type: 'CAVALRY', x: 0, y: 12, speed: 60, slots: [{ tier: 2, count: 400 }, { tier: 1, count: 300 }] }),
      army({ id: 'a2', countryId: ATT, type: 'ARCHER', x: 12, y: 0, speed: 55, slots: [{ tier: 3, count: 200 }] }),
      army({ id: 'd1', countryId: DEF, type: 'INFANTRY', x: 12, y: 12, speed: 55, slots: [{ tier: 2, count: 800 }] }),
    ];
    const a = runBattle(createBattle(input, settings())).state;
    const b = runBattle(createBattle(input, settings())).state;
    expect(a.log).toEqual(b.log);
    expect(a.outcome).not.toBeNull();
  });

  it('freezes settings at creation', () => {
    const cfg = settings();
    const state = createBattle([army({ id: 'a', countryId: ATT }), army({ id: 'd', countryId: DEF, x: 9 })], cfg);
    cfg.tierAttack[0] = 999;
    expect(state.settings.tierAttack[0]).toBe(10);
    expect(Object.isFrozen(state.settings)).toBe(true);
  });
});

describe('form validation', () => {
  const draft = (over: Partial<ArmyDraft> = {}): ArmyDraft => ({
    name: 'Test',
    countryId: ATT,
    type: 'INFANTRY',
    attack: 50,
    speed: 50,
    leadership: 50,
    food: 100,
    x: 0,
    y: 0,
    slots: [{ tier: 1, count: 1000 }],
    ...over,
  });

  it('enforces leadership capacity floor(1000 × L / 50)', () => {
    expect(soldierCapacity(50)).toBe(1000);
    expect(soldierCapacity(51)).toBe(1020);
    expect(soldierCapacity(1)).toBe(20);
    expect(validateArmyDraft(draft(), [])).toEqual([]);
    expect(validateArmyDraft(draft({ slots: [{ tier: 1, count: 1001 }] }), []).map((i) => i.code)).toContain('OVER_CAPACITY');
  });

  it('allows at most two countries', () => {
    const others = [{ countryId: DEF, x: 5, y: 5 }, { countryId: ATT, x: 6, y: 6 }];
    expect(validateArmyDraft(draft({ countryId: 'green' }), others).map((i) => i.code)).toContain('TOO_MANY_COUNTRIES');
  });

  it('allows same-country overlap but blocks enemy-occupied cells', () => {
    const others = [{ countryId: ATT, x: 3, y: 3 }, { countryId: DEF, x: 4, y: 4 }];
    expect(validateArmyDraft(draft({ x: 3, y: 3 }), others)).toEqual([]);
    expect(validateArmyDraft(draft({ x: 4, y: 4 }), others).map((i) => i.code)).toEqual(['ENEMY_OCCUPIED']);
  });
});
