import { totalSoldiers } from './presentation';
import type { Army, BattleState } from './types';

export interface BattleStatistics {
  countryId: string;
  ownerId: string | null;
  committed: number;
  survivors: number;
  losses: number;
  kills: number;
  foodSpent: number;
}

/** Use the full engine log, not the bounded presentation log. Pending armies never fought. */
export function battleStatistics(roster: readonly Army[], state: BattleState) {
  const pending = new Set(state.pending.map(a => a.id));
  const living = new Map(state.armies.map(a => [a.id, totalSoldiers(a)]));
  const countries = new Map<string, BattleStatistics>();
  const players = new Map<string, BattleStatistics>();
  const byArmy = new Map<string, [BattleStatistics, BattleStatistics]>();
  function row(map: Map<string, BattleStatistics>, key: string, army: Army, ownerId: string | null) {
    if (!map.has(key)) map.set(key, { countryId: army.countryId, ownerId, committed: 0, survivors: 0, losses: 0, kills: 0, foodSpent: 0 });
    return map.get(key)!;
  }
  for (const army of roster) {
    if (pending.has(army.id)) continue;
    const ownerId = army.ownerId ?? null;
    const rows: [BattleStatistics, BattleStatistics] = [
      row(countries, army.countryId, army, null),
      row(players, JSON.stringify([army.countryId, ownerId]), army, ownerId),
    ];
    byArmy.set(army.id, rows);
    for (const r of rows) {
      r.committed += totalSoldiers(army);
      r.survivors += living.get(army.id) ?? 0;
      r.losses = r.committed - r.survivors;
    }
  }
  for (const event of state.log) {
    if (event.kind !== 'ATTACK') continue;
    for (const r of byArmy.get(event.armyId) ?? []) {
      r.kills += event.kills;
      r.foodSpent += event.foodSpent;
    }
  }
  return { countries: [...countries.values()], players: [...players.values()] };
}
