// Shared, framework-free types for the mock combat prototype.
// Nothing here talks to the server: the parent CityView adapts real city data
// into these shapes and renders them with <BattleGrid>.

export const GRID_SIZE = 20;
/** On an even grid, use the lower-right of the four central cells. */
export const CITY_CENTER: Readonly<GridCell> = Object.freeze({ x: 10, y: 10 });

export type TroopType = 'INFANTRY' | 'CAVALRY' | 'ARCHER';
export const TROOP_TYPES: readonly TroopType[] = ['INFANTRY', 'CAVALRY', 'ARCHER'];

export type Tier = 1 | 2 | 3 | 4;
export const TIERS: readonly Tier[] = [1, 2, 3, 4];
/** At most five slots per army (game specification §4). */
export const MAX_SLOTS = 5;

export interface GridCell {
  x: number;
  y: number;
}

export interface ArmySlot {
  tier: Tier;
  count: number;
}

/** Optional hint for adapters; the engine derives sides from `defenderCountryId`. */
export type ArmyClassification = 'DEFENDER' | 'ATTACKER' | 'NEUTRAL';

export interface Army {
  id: string;
  name: string;
  nameZh?: string | null;
  leaderRarity?: string | null;
  countryId: string;
  /** Player identity for result aggregation; null/absent represents a garrison. */
  ownerId?: string | null;
  ownerName?: string | null;
  /** Country identifying colour (cloth, capes, shields, horse coverings). */
  color: string;
  type: TroopType;
  /** 0-based battlefield cell, x = column (west→east), y = row (north→south). */
  x: number;
  y: number;
  /** Leader Attack; 50 = 100 % damage multiplier. */
  attack: number;
  /** Leader Speed; decides action order only. */
  speed: number;
  /** Leader Leadership; capacity = floor(1000 × leadership / 50). */
  leadership: number;
  /** Carried food. */
  food: number;
  /** Ordered front → back. Slot 0 is the front slot that receives damage. */
  slots: ArmySlot[];
  strengthHidden?: boolean;
  classification?: ArmyClassification;
  /** Set by the engine once the army can no longer pay for any attack. */
  foodDepleted?: boolean;
}

export interface Gate extends GridCell {
  id: string;
  label?: string;
  labelZh?: string;
}

export interface CountryLike {
  id: string;
  name: string;
  nameZh: string;
  color: string;
}

export type TierValues = [number, number, number, number];

/**
 * EXPERIMENTAL balance values. The specification has no settled damage formula;
 * these are sandbox knobs, frozen into a battle when it starts.
 */
export interface CombatSettings {
  /** Defending side = armies of this country. Every other country attacks. */
  defenderCountryId: string;
  cityDefenseLevel?: number;
  /** Damage dealt per attacking soldier, by attacker tier (1–4). */
  tierAttack: TierValues;
  /** Hit points per soldier, by defender tier (1–4). */
  tierHp: TierValues;
  /** Food consumed per soldier that actually attacks. */
  foodPerSoldier: number;
  /** Extra damage for a counter matchup (0.5 = +50 %). */
  counterBonus: number;
  /** Leader Attack value that equals a 100 % multiplier. */
  attackBaseline: number;
  /** Battle ends in a defender victory after this many rounds. */
  maxRounds: number;
  movement: Record<TroopType, number>;
  range: Record<TroopType, number>;
}

export type BattleSide = 'DEFENDER' | 'ATTACKER';

export interface BattleArmy extends Army {
  side: BattleSide;
  foodDepleted: boolean;
}

export interface BattleOutcome {
  winner: BattleSide;
  reason: 'ELIMINATION' | 'ROUND_LIMIT';
  round: number;
}

interface EventBase {
  /** Monotonic per battle; stable key for logs and animation restarts. */
  seq: number;
  round: number;
}

export type BattleEvent =
  | (EventBase & { kind: 'ROUND_START' })
  | (EventBase & { kind: 'REINFORCEMENTS'; armyIds: string[] })
  | (EventBase & { kind: 'REINFORCEMENT_DELAYED'; armyId: string })
  | (EventBase & { kind: 'TURN_START'; armyId: string })
  | (EventBase & { kind: 'FOOD_DEPLETED'; armyId: string })
  | (EventBase & { kind: 'NO_FOOD_FOCUS'; armyId: string })
  | (EventBase & { kind: 'MOVE'; armyId: string; path: GridCell[] })
  | (EventBase & { kind: 'NO_TARGET'; armyId: string })
  | (EventBase & {
      kind: 'SLOT_NO_FOOD';
      armyId: string;
      slotIndex: number;
      tier: Tier;
      soldiers: number;
      foodNeeded: number;
      foodLeft: number;
    })
  | (EventBase & {
      kind: 'ATTACK';
      armyId: string;
      troopType: TroopType;
      slotIndex: number;
      tier: Tier;
      soldiers: number;
      targetId: string;
      targetType: TroopType;
      targetTier: Tier;
      targetSlotIndex?: number;
      from: GridCell;
      to: GridCell;
      distance: number;
      counter: boolean;
      damage: number;
      kills: number;
      foodSpent: number;
    })
  | (EventBase & { kind: 'SLOT_DESTROYED'; armyId: string; tier: Tier })
  | (EventBase & { kind: 'ARMY_DESTROYED'; armyId: string })
  | (EventBase & { kind: 'BATTLE_END'; outcome: BattleOutcome });

export type BattleEventKind = BattleEvent['kind'];

export interface BattleState {
  completedRounds?: { round: number; countries: { countryId: string; committed: number; survivors: number; roundLosses: number; roundKills: number }[] }[];
  settings: Readonly<CombatSettings>;
  /** 0 before the first round starts. */
  round: number;
  armies: BattleArmy[];
  /** Reinforcements waiting for the next round boundary. */
  pending: Army[];
  /** Army ids still to act in the current round. */
  turnQueue: string[];
  outcome: BattleOutcome | null;
  log: BattleEvent[];
  nextSeq: number;
}

/** One event plus the army positions/counts immediately after it. */
export interface BattleFrame {
  event: BattleEvent;
  armies: BattleArmy[];
}

export interface StepResult {
  state: BattleState;
  frames: BattleFrame[];
}
