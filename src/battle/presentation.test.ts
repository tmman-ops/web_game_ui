import { expect, it } from 'vitest';
import { createDefaultSettings, soldierCapacity, totalSoldiers } from './presentation';
import { neutralScenario, quickAttacker } from './scenario';
import { validateArmyDraft } from './validation';
import { battleStatistics, roundStatistics } from './statistics';
import type { BattleState } from './types';

it('provides valid neutral presets and five-slot quick attackers', () => {
  for (const [percent, tier, regularSlot, commandSlot, total] of [[100, 1, 30, 100, 2000], [150, 2, 100, 200, 6000], [300, 3, 250, 500, 15000]] as const) {
    const armies = neutralScenario(percent);
    expect(armies).toHaveLength(11);
    armies.forEach((army, i) => expect(army.slots).toEqual(Array.from({ length: 5 }, () => ({ tier: i === 10 ? tier + 1 : tier, count: i === 10 ? commandSlot : regularSlot }))));
    expect(armies.reduce((n, a) => n + totalSoldiers(a), 0)).toBe(total);
    const attacker = quickAttacker({ id: 'blue', name: 'Blue', nameZh: '藍', color: '#00f' }, 'CAVALRY', 'quick', 'P');
    expect(attacker.slots.map(s => s.count)).toEqual([200, 200, 200, 200, 200]);
    for (const a of [...armies, attacker]) expect(validateArmyDraft(a, [...armies, attacker])).toEqual([]);
  }
});

it('validates capacity, country count and hostile overlap without running combat', () => {
  const army = quickAttacker({ id: 'blue', name: 'Blue', nameZh: '藍', color: '#00f' }, 'INFANTRY', 'a', 'P');
  expect(soldierCapacity(51)).toBe(1020);
  expect(validateArmyDraft({ ...army, leadership: 1 }, []).map(i => i.code)).toContain('OVER_CAPACITY');
  expect(validateArmyDraft(army, [{ countryId: 'red', x: 1, y: 1 }, { countryId: 'green', x: 2, y: 2 }]).map(i => i.code)).toContain('TOO_MANY_COUNTRIES');
  expect(validateArmyDraft(army, [{ countryId: 'red', x: army.x, y: army.y }]).map(i => i.code)).toContain('ENEMY_OCCUPIED');
  expect(validateArmyDraft(army, [{ countryId: 'blue', x: army.x, y: army.y }])).toEqual([]);
});

it('reports destroyed participants, excludes pending armies and uses server kill events', () => {
  const a = quickAttacker({ id: 'blue', name: 'Blue', nameZh: '藍', color: '#00f' }, 'INFANTRY', 'a', 'Alice');
  const d = { ...a, id: 'd', ownerId: 'Bob', countryId: 'red', slots: [{ tier: 1 as const, count: 7 }] };
  const pending = { ...a, id: 'p', ownerId: 'Charlie' };
  const state: BattleState = { settings: createDefaultSettings('red'), round: 1, armies: [{ ...a, side: 'ATTACKER', foodDepleted: false }], pending: [pending], turnQueue: [], nextSeq: 2,
    outcome: { winner: 'ATTACKER', reason: 'ELIMINATION', round: 1 }, log: [{ kind: 'ATTACK', seq: 1, round: 1, armyId: 'a', targetId: 'd', slotIndex: 0, troopType: 'INFANTRY', targetType: 'INFANTRY', tier: 1, targetTier: 1, soldiers: 200, from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, distance: 1, counter: false, damage: 800, kills: 7, foodSpent: 200 }] };
  expect(battleStatistics([d, a, pending], state).players).toEqual([
    { countryId: 'red', ownerId: 'Bob', committed: 7, survivors: 0, losses: 7, kills: 0, foodSpent: 0 },
    { countryId: 'blue', ownerId: 'Alice', committed: 1000, survivors: 1000, losses: 0, kills: 7, foodSpent: 200 },
  ]);
  const attack = state.log[0];
  const next = { ...state, round: 2, log: [{ ...attack, kills: 4 }, { ...attack, seq: 2, round: 2, kills: 3 }] };
  const stats = roundStatistics([d, a, pending], next);
  expect(stats.round).toBe(2);
  expect(stats.countries.map(r => [r.countryId, r.committed, r.survivors, r.roundKills, r.roundLosses])).toEqual([
    ['red', 7, 0, 0, 3], ['blue', 1000, 1000, 3, 0],
  ]);
  expect(roundStatistics([d, a, pending], { ...next, round: 3, log: [...next.log, { kind: 'ROUND_START', round: 3, seq: 3 }] }).countries.map(r => r.roundKills)).toEqual([0, 0]);
});
