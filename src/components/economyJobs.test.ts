import { describe, expect, it } from 'vitest';
import type { Job } from '../api';
import {
  buildJobFor,
  jobProgress,
  jobsOf,
  routeHops,
  secondsLeft,
  secondsUntilStart,
  trainingQueue,
  transferFee,
  transferSeconds,
} from './EconomyJobs';
import { applyDrafts, changedDrafts, invalidDrafts, numberPaths, pathKey } from './AdminView';

function job(partial: Partial<Job>): Job {
  return {
    id: 'j',
    kind: 'BUILD',
    landId: 'l1',
    targetLandId: null,
    type: 'FARM',
    slot: 0,
    targetLevel: 2,
    tier: null,
    count: null,
    wood: 0,
    iron: 0,
    food: 0,
    moneyCost: 0,
    startedAt: '2026-01-01T00:00:00Z',
    finishesAt: '2026-01-01T00:01:40Z',
    status: 'PENDING',
    ...partial,
  };
}

const T0 = Date.parse('2026-01-01T00:00:00Z');

describe('timed job display helpers', () => {
  it('counts down from server timestamps and never goes below zero', () => {
    const j = job({});
    expect(secondsLeft(j, T0)).toBe(100);
    expect(secondsLeft(j, T0 + 25_000)).toBe(75);
    expect(jobProgress(j, T0 + 25_000)).toBeCloseTo(0.25);
    expect(secondsLeft(j, T0 + 500_000)).toBe(0);
    expect(jobProgress(j, T0 + 500_000)).toBe(1);
    expect(secondsLeft(job({ finishesAt: 'garbage' }), T0)).toBe(0);
  });

  it('reports queued batches that have not started yet', () => {
    const later = job({ startedAt: '2026-01-01T00:01:00Z', finishesAt: '2026-01-01T00:02:00Z' });
    expect(secondsUntilStart(later, T0)).toBe(60);
    expect(jobProgress(later, T0)).toBe(0);
  });

  it('finds the job on a plot and orders training batches serially', () => {
    const jobs = [
      job({ id: 'a', slot: 3 }),
      job({ id: 't2', kind: 'TRAIN', slot: null, type: 'ARCHER', tier: 1, count: 5, finishesAt: '2026-01-01T00:05:00Z' }),
      job({ id: 't1', kind: 'TRAIN', slot: null, type: 'ARCHER', tier: 2, count: 5, finishesAt: '2026-01-01T00:02:00Z' }),
      job({ id: 'c', kind: 'TRAIN', slot: null, type: 'CAVALRY', tier: 1, count: 1 }),
    ];
    expect(buildJobFor(jobs, 'l1', 3)?.id).toBe('a');
    expect(buildJobFor(jobs, 'l1', 4)).toBeUndefined();
    expect(buildJobFor(jobs, 'l2', 3)).toBeUndefined();
    expect(trainingQueue(jobs, 'l1', 'ARCHER').map((j) => j.id)).toEqual(['t1', 't2']);
    expect(jobsOf({ jobs: undefined as unknown as Job[] })).toEqual([]);
  });

  it('quotes transfers by shortest two-way route and the published fee', () => {
    const routes = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'd' },
      { from: 'a', to: 'd' },
      { from: 'x', to: 'y' },
    ];
    expect(routeHops(routes, 'a', 'c')).toBe(2);
    expect(routeHops(routes, 'd', 'a')).toBe(1);
    expect(routeHops(routes, 'a', 'y')).toBeNull();
    expect(transferFee({ transferMoneyPerResource: 0.1 }, { wood: 10, iron: 1, food: 0 })).toBe(2);
    expect(transferFee({ transferMoneyPerResource: 0.1 }, { wood: 10, iron: 0, food: 0 })).toBe(1);
    expect(transferSeconds({ transferSecondsPerRoute: 90 }, 3)).toBe(270);
  });
});

describe('admin balance form helpers', () => {
  const balance = {
    starterBuilding: 'FARM',
    rules: { productionMultiplier: 2, travelSecondsPerRoute: { INFANTRY: 60 } },
    buildings: [{ type: 'FARM', cost: { money: 100 } }],
  };

  it('finds every nested number', () => {
    expect(numberPaths(balance)).toEqual([
      ['rules', 'productionMultiplier'],
      ['rules', 'travelSecondsPerRoute', 'INFANTRY'],
      ['buildings', 0, 'cost', 'money'],
    ]);
  });

  it('applies edits without touching read-only fields or the original', () => {
    const drafts = { [pathKey(['buildings', 0, 'cost', 'money'])]: '250', [pathKey(['rules', 'productionMultiplier'])]: '2' };
    const next = applyDrafts(balance, drafts) as typeof balance;
    expect(next.buildings[0].cost.money).toBe(250);
    expect(next.starterBuilding).toBe('FARM');
    expect(balance.buildings[0].cost.money).toBe(100);
    expect(changedDrafts(balance, drafts)).toEqual([pathKey(['buildings', 0, 'cost', 'money'])]);
  });

  it('flags blank, non-numeric and stale edits', () => {
    const drafts = {
      [pathKey(['rules', 'productionMultiplier'])]: '',
      [pathKey(['starterBuilding'])]: '3',
      [pathKey(['rules', 'travelSecondsPerRoute', 'INFANTRY'])]: '45.5',
    };
    expect(invalidDrafts(balance, drafts).sort()).toEqual([pathKey(['rules', 'productionMultiplier']), pathKey(['starterBuilding'])].sort());
  });
});
