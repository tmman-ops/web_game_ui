// Simulator form defaults and display helpers only. Java calculates all battle turns.
import type { Army, BattleState, CombatSettings } from './types';

export function createDefaultSettings(defenderCountryId: string): CombatSettings {
  return {
    defenderCountryId, tierAttack: [4, 6, 9, 13], tierHp: [40, 56, 76, 100],
    foodPerSoldier: .01, counterBonus: .5, attackBaseline: 50, maxRounds: 100,
    movement: { INFANTRY: 3, CAVALRY: 6, ARCHER: 3 },
    range: { INFANTRY: 1, CAVALRY: 1, ARCHER: 2 },
  };
}
export function soldierCapacity(leadership: number): number { return Math.floor(leadership * 20); }
export function totalSoldiers(army: Pick<Army, 'slots'>): number {
  return army.slots.reduce((sum, slot) => sum + slot.count, 0);
}
/** Add to the next simulation request; only the server decides admission. */
export function queueReinforcement(state: BattleState, army: Army): BattleState {
  return state.outcome ? state : { ...state, pending: [...state.pending, structuredClone(army)] };
}
