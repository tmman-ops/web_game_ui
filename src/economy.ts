// Pure helpers that mirror the published cost rules from the API contract so the UI
// can explain prices and disable unaffordable actions. The server still decides.
import type { Catalog, CatalogBuilding, CatalogInventionTier, CatalogRules, CatalogUnit, Cost, Land, Me, ResourceKey } from './api';
import { RESOURCE_KEYS } from './api';

export const ZERO_COST: Cost = { money: 0, wood: 0, iron: 0, food: 0 };

/** Full five-slot attack rounds at current strength; losses and target availability can change this. */
export function attackRounds(food: number, soldiers: number, foodPerSoldier: number): number | null {
  if (soldiers <= 0) return null;
  return foodPerSoldier === 0 ? Infinity : Math.floor(food / (soldiers * foodPerSoldier));
}

export function scaleCost(cost: Cost, factor: number): Cost {
  return {
    money: cost.money * factor,
    wood: cost.wood * factor,
    iron: cost.iron * factor,
    food: cost.food * factor,
  };
}

/** Building/upgrade cost: catalogue base cost × destination level. */
export function buildCost(building: CatalogBuilding, targetLevel: number): Cost {
  return scaleCost(building.cost, targetLevel);
}

/** Round up each resource once for the complete training batch. */
export function trainCost(unit: CatalogUnit, count: number): Cost {
  const total = scaleCost(unit.cost, count);
  return {
    money: Math.ceil(total.money - 1e-9), wood: Math.ceil(total.wood - 1e-9),
    iron: Math.ceil(total.iron - 1e-9), food: Math.ceil(total.food - 1e-9),
  };
}

/** Money is player-wide; wood, iron and food belong to the land being spent from. */
export function availableFor(me: Me, land: Land | null): Cost {
  return {
    money: me.player.money,
    wood: land?.wood ?? 0,
    iron: land?.iron ?? 0,
    food: land?.food ?? 0,
  };
}

/** Resources still missing to pay `cost`, or null when it is affordable. */
export function shortfall(cost: Cost, available: Cost): Partial<Cost> | null {
  const missing: Partial<Cost> = {};
  let any = false;
  for (const key of RESOURCE_KEYS) {
    const gap = cost[key] - available[key];
    if (gap > 1e-9) {
      missing[key] = gap;
      any = true;
    }
  }
  return any ? missing : null;
}

export function costKeys(cost: Cost): ResourceKey[] {
  return RESOURCE_KEYS.filter((k) => cost[k] > 0);
}

/** Highest level among buildings of `type` on a land (0 when absent). */
export function highestLevel(land: Land, type: string): number {
  return land.buildings.reduce((max, b) => (b.type === type && b.level > max ? b.level : max), 0);
}

/** Building type that researches soldier tiers. */
export const TECHNOLOGY = 'TECHNOLOGY';
/** First tier that also needs a maximum-level barracks. */
export const ELITE_TIER = 3;
/** Published defaults, used only when an older catalogue omits the newer rule fields. */
export const DEFAULT_MILITARY_MAX_LEVEL = 10;
export const DEFAULT_TRAINING_TIME_FACTORS = [1, 2, 2, 4];

type TrainingRules = Pick<CatalogRules, 'trainingSecondsPerSoldier' | 'militaryMaxLevel' | 'trainingTimeFactorByTier'>;

export function militaryMaxLevel(rules: Pick<CatalogRules, 'militaryMaxLevel'> | null | undefined): number {
  return rules?.militaryMaxLevel ?? DEFAULT_MILITARY_MAX_LEVEL;
}

export function trainingTimeFactor(rules: Pick<CatalogRules, 'trainingTimeFactorByTier'> | null | undefined, tier: number): number {
  return (rules?.trainingTimeFactorByTier ?? DEFAULT_TRAINING_TIME_FACTORS)[tier - 1] ?? 1;
}

/** Invention key used by `Land.invented`. */
export function inventionKey(type: string, tier: number): string {
  return `${type}:${tier}`;
}

/** Tier 1 is always known; higher tiers must be researched on this land. */
export function isInvented(land: Land, type: string, tier: number): boolean {
  return tier <= 1 || (land.invented ?? []).includes(inventionKey(type, tier));
}

export type TrainingBlock = 'BARRACKS_REQUIRED' | 'INVENTION_REQUIRED' | 'BARRACKS_MAX_LEVEL_REQUIRED';

/**
 * Why a tier cannot be trained on a land, in the order the server checks (null when trainable):
 * a matching barracks must exist, tiers 3+ need it at the military maximum level, and tiers 2+
 * must be researched on this land. Barracks level otherwise only changes training speed.
 */
export function trainingBlock(land: Land, unit: CatalogUnit, rules: Pick<CatalogRules, 'militaryMaxLevel'> | null | undefined): TrainingBlock | null {
  const barracks = highestLevel(land, unit.building);
  if (barracks <= 0) return 'BARRACKS_REQUIRED';
  if (unit.tier >= ELITE_TIER && barracks < militaryMaxLevel(rules)) return 'BARRACKS_MAX_LEVEL_REQUIRED';
  if (!isInvented(land, unit.type, unit.tier)) return 'INVENTION_REQUIRED';
  return null;
}

export function canTrainTier(land: Land, unit: CatalogUnit, rules: Pick<CatalogRules, 'militaryMaxLevel'> | null | undefined): boolean {
  return trainingBlock(land, unit, rules) === null;
}

/**
 * Training duration: ceil(count × trainingSecondsPerSoldier × tier factor / barracks level).
 * Returns null without a barracks. The server's finishesAt stays authoritative.
 */
export function trainingSeconds(rules: TrainingRules, tier: number, count: number, barracksLevel: number): number | null {
  if (barracksLevel <= 0) return null;
  return Math.ceil((count * rules.trainingSecondsPerSoldier * trainingTimeFactor(rules, tier)) / barracksLevel - 1e-9);
}

/** Catalogue research entry for a tier (index tier-1), or null when unpublished. */
export function inventionTier(catalog: Pick<Catalog, 'invention'>, tier: number): CatalogInventionTier | null {
  return catalog.invention?.tiers?.[tier - 1] ?? null;
}

/** Research duration: ceil(invention seconds / TECHNOLOGY level); null without a technology building. */
export function inventionSeconds(def: Pick<CatalogInventionTier, 'seconds'>, technologyLevel: number): number | null {
  if (technologyLevel <= 0) return null;
  return Math.ceil(def.seconds / technologyLevel - 1e-9);
}

/** Hourly output of a production building: base × level × city multiplier. */
export function productionPerHour(building: CatalogBuilding, level: number, cityMultiplier: number): number {
  return building.baseProductionPerHour * level * cityMultiplier;
}

/** Warehouse storage capacity for a land given its buildings. */
export function warehouseCapacity(catalog: Catalog, land: Land): number {
  const levels = land.buildings.filter((b) => b.type === 'WAREHOUSE').reduce((s, b) => s + b.level, 0);
  return catalog.baseCapacity + catalog.warehouseCapacityPerLevel * levels;
}

export function totalMoneyRate(me: Me): number {
  return me.lands.reduce((sum, land) => sum + land.production.money, 0);
}

/** Seconds until the recruit cooldown ends (0 when ready). */
export function cooldownRemaining(availableAt: string | null, nowMs: number): number {
  if (!availableAt) return 0;
  const at = Date.parse(availableAt);
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.ceil((at - nowMs) / 1000));
}

/** Spec rule: attack multiplier = Attack / 50. */
export function attackMultiplier(attack: number): number {
  return attack / 50;
}

/** Spec rule: soldier capacity = floor(1000 × Leadership / 50). */
export function soldierCapacity(leadership: number): number {
  return Math.floor((1000 * leadership) / 50);
}

/** Largest count (≤ limit) affordable at a per-unit cost. */
export function maxAffordable(unitCost: Cost, available: Cost, limit: number): number {
  let max = limit;
  for (const key of RESOURCE_KEYS) {
    if (unitCost[key] > 0) max = Math.min(max, Math.floor(available[key] / unitCost[key] + 1e-9));
  }
  return Math.max(0, max);
}
