// Validation for sandbox army / settings forms. Framework-free so it can be tested.

import { soldierCapacity, totalSoldiers } from './presentation';
import { GRID_SIZE, MAX_SLOTS, type Army, type ArmySlot, type CombatSettings, type TroopType } from './types';

export const MAX_COUNTRIES = 2;
export const STAT_MIN = 1;
export const STAT_MAX = 999;

export interface ArmyDraft {
  name: string;
  countryId: string;
  type: TroopType;
  attack: number;
  speed: number;
  leadership: number;
  food: number;
  x: number;
  y: number;
  slots: ArmySlot[];
}

export type ArmyIssue =
  | { code: 'NAME_REQUIRED' }
  | { code: 'COUNTRY_REQUIRED' }
  | { code: 'TOO_MANY_COUNTRIES'; max: number }
  | { code: 'STAT_RANGE'; field: 'attack' | 'speed' | 'leadership'; min: number; max: number }
  | { code: 'FOOD_RANGE' }
  | { code: 'COORD_RANGE'; max: number }
  | { code: 'TOO_MANY_SLOTS'; max: number }
  | { code: 'SLOT_INVALID'; index: number }
  | { code: 'NO_SOLDIERS' }
  | { code: 'OVER_CAPACITY'; total: number; capacity: number }
  | { code: 'ENEMY_OCCUPIED'; x: number; y: number };

const isInt = (n: number) => Number.isInteger(n);

/**
 * @param others every army already on the field or queued (positions as currently shown).
 */
export function validateArmyDraft(draft: ArmyDraft, others: readonly Pick<Army, 'countryId' | 'x' | 'y'>[]): ArmyIssue[] {
  const issues: ArmyIssue[] = [];
  if (!draft.name.trim()) issues.push({ code: 'NAME_REQUIRED' });
  if (!draft.countryId) issues.push({ code: 'COUNTRY_REQUIRED' });
  else {
    const countries = new Set(others.map((a) => a.countryId));
    countries.add(draft.countryId);
    if (countries.size > MAX_COUNTRIES) issues.push({ code: 'TOO_MANY_COUNTRIES', max: MAX_COUNTRIES });
  }
  for (const field of ['attack', 'speed', 'leadership'] as const) {
    const v = draft[field];
    if (!isInt(v) || v < STAT_MIN || v > STAT_MAX) issues.push({ code: 'STAT_RANGE', field, min: STAT_MIN, max: STAT_MAX });
  }
  if (!Number.isFinite(draft.food) || draft.food < 0) issues.push({ code: 'FOOD_RANGE' });
  const coordOk = (n: number) => isInt(n) && n >= 0 && n < GRID_SIZE;
  if (!coordOk(draft.x) || !coordOk(draft.y)) issues.push({ code: 'COORD_RANGE', max: GRID_SIZE - 1 });
  if (draft.slots.length > MAX_SLOTS) issues.push({ code: 'TOO_MANY_SLOTS', max: MAX_SLOTS });
  draft.slots.forEach((s, index) => {
    if (![1, 2, 3, 4].includes(s.tier) || !isInt(s.count) || s.count < 0) issues.push({ code: 'SLOT_INVALID', index });
  });
  const total = totalSoldiers(draft);
  if (total <= 0) issues.push({ code: 'NO_SOLDIERS' });
  if (isInt(draft.leadership)) {
    const capacity = soldierCapacity(draft.leadership);
    if (total > capacity) issues.push({ code: 'OVER_CAPACITY', total, capacity });
  }
  if (
    coordOk(draft.x) &&
    coordOk(draft.y) &&
    others.some((a) => a.x === draft.x && a.y === draft.y && a.countryId !== draft.countryId)
  ) {
    issues.push({ code: 'ENEMY_OCCUPIED', x: draft.x, y: draft.y });
  }
  return issues;
}

export type SettingsIssue =
  | { code: 'TIER_ATTACK'; tier: number }
  | { code: 'TIER_HP'; tier: number }
  | { code: 'FOOD_PER_SOLDIER' }
  | { code: 'MAX_ROUNDS' }
  | { code: 'DEFENDER_REQUIRED' };

export function validateSettings(settings: CombatSettings): SettingsIssue[] {
  const issues: SettingsIssue[] = [];
  settings.tierAttack.forEach((v, i) => {
    if (!Number.isFinite(v) || v < 0) issues.push({ code: 'TIER_ATTACK', tier: i + 1 });
  });
  settings.tierHp.forEach((v, i) => {
    if (!Number.isFinite(v) || v <= 0) issues.push({ code: 'TIER_HP', tier: i + 1 });
  });
  if (!Number.isFinite(settings.foodPerSoldier) || settings.foodPerSoldier < 0) issues.push({ code: 'FOOD_PER_SOLDIER' });
  if (!isInt(settings.maxRounds) || settings.maxRounds < 1 || settings.maxRounds > 100) issues.push({ code: 'MAX_ROUNDS' });
  if (!settings.defenderCountryId) issues.push({ code: 'DEFENDER_REQUIRED' });
  return issues;
}
