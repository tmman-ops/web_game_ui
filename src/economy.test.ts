import { describe, expect, it } from 'vitest';
import type { CatalogBuilding, CatalogUnit, Land } from './api';
import {
  buildCost,
  canTrainTier,
  cooldownRemaining,
  maxAffordable,
  productionPerHour,
  shortfall,
  soldierCapacity,
  trainCost,
} from './economy';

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

function land(buildings: Land['buildings']): Land {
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

  it('requires the unit building at the requested tier', () => {
    expect(canTrainTier(land([{ slot: 0, type: 'ARCHERY_RANGE', level: 2 }]), archerT3)).toBe(false);
    expect(
      canTrainTier(
        land([
          { slot: 0, type: 'ARCHERY_RANGE', level: 2 },
          { slot: 5, type: 'ARCHERY_RANGE', level: 3 },
        ]),
        archerT3,
      ),
    ).toBe(true);
  });

  it('computes production, capacity, affordability and cooldown', () => {
    expect(productionPerHour(farm, 3, 1.5)).toBe(90);
    expect(soldierCapacity(50)).toBe(1000);
    expect(soldierCapacity(73)).toBe(1460);
    expect(maxAffordable(archerT3.cost, { money: 100, wood: 13, iron: 100, food: 100 }, 1000)).toBe(3);
    expect(cooldownRemaining('2026-01-01T00:01:00Z', Date.parse('2026-01-01T00:00:00Z'))).toBe(60);
    expect(cooldownRemaining(null, 0)).toBe(0);
  });
});
