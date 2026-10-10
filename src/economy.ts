// Pure helpers that mirror the published cost rules from the API contract so the UI
// can explain prices and disable unaffordable actions. The server still decides.
import type { Catalog, CatalogBuilding, CatalogUnit, Cost, Land, Me, ResourceKey } from './api';
import { RESOURCE_KEYS } from './api';

export const ZERO_COST: Cost = { money: 0, wood: 0, iron: 0, food: 0 };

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

/** Training cost: per-soldier cost × count. */
export function trainCost(unit: CatalogUnit, count: number): Cost {
  return scaleCost(unit.cost, count);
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

/** A tier can be trained when the unit's building on this land is at least that level. */
export function canTrainTier(land: Land, unit: CatalogUnit): boolean {
  return highestLevel(land, unit.building) >= unit.tier;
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
