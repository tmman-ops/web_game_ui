import { describe, expect, it } from 'vitest';
import type { Catalog, CatalogBuilding, CatalogRules, CatalogUnit, Land } from './api';
import {
  attackRounds,
  buildCost,
  canTrainTier,
  cooldownRemaining,
  inventionSeconds,
  inventionTier,
  isInvented,
  trainingBlock,
  trainingSeconds,
  maxAffordable,
  productionPerHour,
  shortfall,
  soldierCapacity,
  trainCost,
} from './economy';

it('estimates full attack rounds using every soldier and the published food cost', () => {
  expect(attackRounds(1499, 500, 1)).toBe(2);
  expect(attackRounds(1500, 500, 1)).toBe(3);
  expect(attackRounds(1500, 500, 2)).toBe(1);
  expect(attackRounds(0, 500, 0)).toBe(Infinity);
  expect(attackRounds(100, 0, 1)).toBeNull();
});

const farm: CatalogBuilding = {
  type: 'FARM',
  resource: 'food',
  baseProductionPerHour: 20,
  cost: { money: 100, wood: 40, iron: 0, food: 10 },
  maxLevel: 10,
};

const archerT3: CatalogUnit = {
  type: 'ARCHER',
  tier: 3,
  cost: { money: 5, wood: 4, iron: 2, food: 3 },
  building: 'ARCHERY_RANGE',
  movement: 3,
  range: 2,
};

const archerT1: CatalogUnit = { ...archerT3, tier: 1 };
const archerT2: CatalogUnit = { ...archerT3, tier: 2 };
const archerT4: CatalogUnit = { ...archerT3, tier: 4 };

const rules: Pick<CatalogRules, 'trainingSecondsPerSoldier' | 'militaryMaxLevel' | 'trainingTimeFactorByTier'> = {
  trainingSecondsPerSoldier: 2,
  militaryMaxLevel: 10,
  trainingTimeFactorByTier: [1, 2, 2, 4],
};

function land(buildings: Land['buildings'], invented: string[] = []): Land {
  return {
    id: 'l1',
    cityId: 'c1',
    wood: 0,
    iron: 0,
    food: 0,
    capacity: 1000,
    production: { wood: 0, iron: 0, food: 0, money: 0 },
    buildings,
    soldiers: [],
    invented,
  };
}

describe('economy contract helpers', () => {
  it('prices builds as base cost times destination level', () => {
    expect(buildCost(farm, 1)).toEqual({ money: 100, wood: 40, iron: 0, food: 10 });
    expect(buildCost(farm, 4)).toEqual({ money: 400, wood: 160, iron: 0, food: 40 });
  });

  it('prices training per soldier', () => {
    expect(trainCost(archerT3, 10)).toEqual({ money: 50, wood: 40, iron: 20, food: 30 });
  });

  it('reports only missing resources', () => {
    expect(shortfall(buildCost(farm, 2), { money: 500, wood: 50, iron: 0, food: 20 })).toEqual({ wood: 30 });
    expect(shortfall(buildCost(farm, 1), { money: 100, wood: 40, iron: 0, food: 10 })).toBeNull();
  });

  it('trains tier 1 with any matching barracks; barracks level does not gate tiers 1–2', () => {
    expect(trainingBlock(land([]), archerT1, rules)).toBe('BARRACKS_REQUIRED');
    expect(trainingBlock(land([{ slot: 0, type: 'INFANTRY_BARRACKS', level: 10 }]), archerT1, rules)).toBe('BARRACKS_REQUIRED');
    expect(canTrainTier(land([{ slot: 0, type: 'ARCHERY_RANGE', level: 1 }]), archerT1, rules)).toBe(true);
    // Tier 2 needs research on this land, not a higher barracks level.
    expect(trainingBlock(land([{ slot: 0, type: 'ARCHERY_RANGE', level: 1 }]), archerT2, rules)).toBe('INVENTION_REQUIRED');
    expect(canTrainTier(land([{ slot: 0, type: 'ARCHERY_RANGE', level: 1 }], ['ARCHER:2']), archerT2, rules)).toBe(true);
    // Research keys are per type: another type's research does not count.
    expect(canTrainTier(land([{ slot: 0, type: 'ARCHERY_RANGE', level: 1 }], ['INFANTRY:2']), archerT2, rules)).toBe(false);
  });

  it('requires a maximum-level barracks and research for tiers 3 and above', () => {
    const lv9 = [{ slot: 0, type: 'ARCHERY_RANGE', level: 9 }];
    const lv10 = [
      { slot: 0, type: 'ARCHERY_RANGE', level: 4 },
      { slot: 5, type: 'ARCHERY_RANGE', level: 10 },
    ];
    expect(trainingBlock(land(lv9, ['ARCHER:3']), archerT3, rules)).toBe('BARRACKS_MAX_LEVEL_REQUIRED');
    expect(trainingBlock(land(lv10), archerT3, rules)).toBe('INVENTION_REQUIRED');
    expect(canTrainTier(land(lv10, ['ARCHER:3']), archerT3, rules)).toBe(true);
    // No sequence requirement: tier 4 research works without tier 2 or 3.
    expect(canTrainTier(land(lv10, ['ARCHER:4']), archerT4, rules)).toBe(true);
    expect(canTrainTier(land(lv10, ['ARCHER:4']), archerT3, rules)).toBe(false);
    // Older catalogues without militaryMaxLevel fall back to the published default of 10.
    expect(trainingBlock(land(lv9, ['ARCHER:3']), archerT3, {})).toBe('BARRACKS_MAX_LEVEL_REQUIRED');
    expect(isInvented(land([]), 'ARCHER', 1)).toBe(true);
    expect(isInvented({ ...land([]), invented: undefined }, 'ARCHER', 2)).toBe(false);
  });

  it('times training by tier factor divided by the highest barracks level, rounded up', () => {
    // ceil(count × trainingSecondsPerSoldier × factor[tier-1] / level)
    expect(trainingSeconds(rules, 1, 10, 1)).toBe(20);
    expect(trainingSeconds(rules, 1, 10, 3)).toBe(7);
    expect(trainingSeconds(rules, 2, 10, 4)).toBe(10);
    expect(trainingSeconds(rules, 3, 7, 10)).toBe(3);
    expect(trainingSeconds(rules, 4, 1000, 10)).toBe(800);
    expect(trainingSeconds(rules, 1, 5, 0)).toBeNull();
  });

  it('prices and times research from the catalogue and the technology level', () => {
    const catalog: Pick<Catalog, 'invention'> = {
      invention: {
        tiers: [
          { cost: { money: 0, wood: 0, iron: 0, food: 0 }, seconds: 0 },
          { cost: { money: 500, wood: 300, iron: 300, food: 200 }, seconds: 300 },
          { cost: { money: 1500, wood: 800, iron: 800, food: 500 }, seconds: 900 },
          { cost: { money: 4000, wood: 2000, iron: 2000, food: 1200 }, seconds: 2400 },
        ],
      },
    };
    const t3 = inventionTier(catalog, 3);
    expect(t3?.cost.money).toBe(1500);
    expect(inventionSeconds(t3!, 1)).toBe(900);
    expect(inventionSeconds(t3!, 4)).toBe(225);
    expect(inventionSeconds(inventionTier(catalog, 2)!, 7)).toBe(43);
    expect(inventionSeconds(t3!, 0)).toBeNull();
    expect(inventionTier({}, 2)).toBeNull();
  });

  it('computes production, capacity, affordability and cooldown', () => {
    expect(productionPerHour(farm, 3, 1.5)).toBe(90);
    expect(soldierCapacity(50)).toBe(1000);
    expect(soldierCapacity(73)).toBe(1460);
    expect(maxAffordable(archerT3.cost, { money: 100, wood: 13, iron: 100, food: 100 }, 1000)).toBe(3);
    expect(cooldownRemaining('2026-01-01T00:01:00Z', Date.parse('2026-01-01T00:00:00Z'))).toBe(60);
    expect(cooldownRemaining(null, 0)).toBe(0);
  });

  it('rounds fractional soldier prices once per batch and matches affordability', () => {
    const unit = { ...archerT3, cost: { money: 0.2, wood: 0.6, iron: 0.4, food: 1 } };
    expect(trainCost(unit, 1)).toEqual({ money: 1, wood: 1, iron: 1, food: 1 });
    expect(trainCost(unit, 3)).toEqual({ money: 1, wood: 2, iron: 2, food: 3 });
    expect(trainCost(unit, 5)).toEqual({ money: 1, wood: 3, iron: 2, food: 5 });
    expect(maxAffordable(unit.cost, { money: 10, wood: 2, iron: 10, food: 10 }, 1000)).toBe(3);
  });
});
