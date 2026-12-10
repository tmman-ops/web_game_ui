// Default gates and demo scenario for the sandbox. Pure data helpers.

import { CITY_CENTER, GRID_SIZE, TROOP_TYPES, type Army, type CountryLike, type Gate, type TroopType, type Tier } from './types';

const LAST = GRID_SIZE - 1;

/** Placeholder perimeter route gates; the real CityView passes gates derived from connected cities. */
export const DEFAULT_GATES: readonly Gate[] = [
  { id: 'north', x: CITY_CENTER.x, y: 0, label: 'North gate', labelZh: '北關' },
  { id: 'east', x: LAST, y: CITY_CENTER.y, label: 'East gate', labelZh: '東關' },
  { id: 'south', x: CITY_CENTER.x, y: LAST, label: 'South gate', labelZh: '南關' },
  { id: 'west', x: 0, y: CITY_CENTER.y, label: 'West gate', labelZh: '西關' },
  { id: 'northwest', x: 1, y: 1, label: 'Northwest road', labelZh: '西北路' },
  { id: 'southeast', x: LAST - 1, y: LAST - 1, label: 'Southeast road', labelZh: '東南路' },
];

/** A small two-country scenario used when the sandbox receives no initial armies. */
export function demoScenario(countries: readonly CountryLike[]): Army[] {
  const [def, att] = countries;
  if (!def) return [];
  const armies: Army[] = [
    {
      id: `${def.id}-guard`,
      name: 'City Guard',
      countryId: def.id,
      color: def.color,
      type: 'INFANTRY',
      x: CITY_CENTER.x,
      y: CITY_CENTER.y,
      attack: 50,
      speed: 48,
      leadership: 50,
      food: 12000,
      slots: [
        { tier: 2, count: 400 },
        { tier: 1, count: 300 },
        { tier: 3, count: 200 },
        { tier: 4, count: 100 },
      ],
    },
    {
      id: `${def.id}-bows`,
      name: 'Wall Archers',
      countryId: def.id,
      color: def.color,
      type: 'ARCHER',
      x: CITY_CENTER.x,
      y: CITY_CENTER.y,
      attack: 52,
      speed: 46,
      leadership: 40,
      food: 8000,
      slots: [
        { tier: 3, count: 300 },
        { tier: 2, count: 300 },
        { tier: 1, count: 200 },
      ],
    },
  ];
  if (att) {
    armies.push(
      {
        id: `${att.id}-riders`,
        name: 'Raiders',
        countryId: att.id,
        color: att.color,
        type: 'CAVALRY',
        x: 0,
        y: CITY_CENTER.y,
        attack: 55,
        speed: 60,
        leadership: 50,
        food: 10000,
        slots: [
          { tier: 3, count: 300 },
          { tier: 2, count: 400 },
          { tier: 1, count: 300 },
        ],
      },
      {
        id: `${att.id}-bows`,
        name: 'Skirmishers',
        countryId: att.id,
        color: att.color,
        type: 'ARCHER',
        x: CITY_CENTER.x,
        y: 0,
        attack: 50,
        speed: 52,
        leadership: 45,
        food: 1500,
        slots: [
          { tier: 4, count: 100 },
          { tier: 2, count: 400 },
          { tier: 1, count: 400 },
        ],
      },
      {
        id: `${att.id}-foot`,
        name: 'Vanguard',
        countryId: att.id,
        color: att.color,
        type: 'INFANTRY',
        x: CITY_CENTER.x,
        y: 0,
        attack: 50,
        speed: 50,
        leadership: 50,
        food: 10000,
        slots: [
          { tier: 1, count: 500 },
          { tier: 2, count: 300 },
          { tier: 3, count: 200 },
        ],
      },
    );
  }
  return armies.map(a => ({ ...a, ownerId: a.countryId === def.id ? 'Defender 1' : 'Player 1' }));
}

/** Repeatable formations matching live neutral-city tiers; positions are sandbox-only. */
export function neutralScenario(percent: 100 | 150 | 300): Army[] {
  const positions = [[6, 4], [14, 3], [18, 8], [4, 14], [13, 18], [18, 16], [8, 9], [14, 12], [9, 16], [10, 8], [10, 5]];
  const tier = percent === 300 ? 3 : percent === 150 ? 2 : 1;
  return positions.map(([x, y], i) => {
    const command = i === 10;
    const count = command ? (tier === 3 ? 2500 : tier === 2 ? 1000 : 500) : (tier === 3 ? 1250 : tier === 2 ? 500 : 150);
    return {
      id: `neutral-${i}`, name: `Neutral ${command ? 'Command' : 'Normal'} ${i + 1}`,
      countryId: 'neutral', color: '#77736a', type: TROOP_TYPES[i % 3], x, y,
      classification: 'NEUTRAL', attack: command ? 80 : 50, speed: command ? 80 : 50,
      leadership: Math.max(50, Math.ceil(count / 20)), food: count * 20,
      slots: Array.from({ length: 5 }, () => ({ tier: (command ? tier + 1 : tier) as Tier, count: count / 5 })),
    };
  });
}

export function quickAttacker(country: CountryLike, type: TroopType, id: string, ownerId: string): Army {
  return {
    id, name: `${type} ${id}`, ownerId, countryId: country.id, color: country.color, type,
    x: 0, y: CITY_CENTER.y, attack: 60, speed: 60, leadership: 50, food: 20000,
    slots: Array.from({ length: 5 }, () => ({ tier: 2, count: 200 })),
  };
}
