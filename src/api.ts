// Typed client for the economy-alpha API (docs/api-contract.md).
// The server is authoritative; this module never invents or adjusts values.

export interface SessionUser {
  id: string;
  username: string;
}

export interface Session {
  authenticated: boolean;
  csrfToken: string;
  user: SessionUser | null;
}

export interface Season {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: string;
}

export interface Country {
  id: string;
  name: string;
  nameZh: string;
  color: string;
  cityCount: number;
  playerCount: number;
}

export interface City {
  id: string;
  name: string;
  nameZh: string;
  x: number;
  y: number;
  countryId: string | null;
  multiplier: number;
  initial: boolean;
  neutralSoldiers: number;
}

export interface Route {
  from: string;
  to: string;
}

export interface World {
  season: Season;
  countries: Country[];
  cities: City[];
  routes: Route[];
  population: { human: number; ai: number };
}

export interface Cost {
  money: number;
  wood: number;
  iron: number;
  food: number;
}

export type ResourceKey = keyof Cost;
export const RESOURCE_KEYS: ResourceKey[] = ['money', 'wood', 'iron', 'food'];
export const LAND_RESOURCES: Exclude<ResourceKey, 'money'>[] = ['wood', 'iron', 'food'];

export type BuildingType =
  | 'LUMBERYARD'
  | 'IRON_MINE'
  | 'FARM'
  | 'MARKET'
  | 'WAREHOUSE'
  | 'INFANTRY_BARRACKS'
  | 'CAVALRY_BARRACKS'
  | 'ARCHERY_RANGE';

export type UnitType = 'INFANTRY' | 'CAVALRY' | 'ARCHER';
export const UNIT_TYPES: UnitType[] = ['INFANTRY', 'CAVALRY', 'ARCHER'];
export const UNIT_TIERS = [1, 2, 3, 4] as const;

export interface CatalogBuilding {
  type: string;
  resource: string | null;
  baseProductionPerHour: number;
  cost: Cost;
  maxLevel: number;
}

export interface CatalogUnit {
  type: string;
  tier: number;
  cost: Cost;
  building: string;
  movement: number;
  range: number;
}

export interface Catalog {
  buildings: CatalogBuilding[];
  units: CatalogUnit[];
  recruitCost: number;
  recruitCooldownSeconds: number;
  landCost: number;
  maxLands: number;
  maxLeaders: number;
  baseCapacity: number;
  warehouseCapacityPerLevel: number;
}

export interface Building {
  slot: number;
  type: string;
  level: number;
}

export interface SoldierStack {
  type: string;
  tier: number;
  count: number;
}

export interface Land {
  id: string;
  cityId: string;
  wood: number;
  iron: number;
  food: number;
  capacity: number;
  production: { wood: number; iron: number; food: number; money: number };
  buildings: Building[];
  soldiers: SoldierStack[];
}

export interface Leader {
  id: string;
  name: string;
  nameZh: string;
  rarity: string;
  level: number;
  attack: number;
  speed: number;
  leadership: number;
  attackGrowth: number;
  speedGrowth: number;
  leadershipGrowth: number;
}

export interface Player {
  id: string;
  username: string;
  countryId: string;
  money: number;
  level: number;
  kills: number;
}

export interface Me {
  player: Player;
  lands: Land[];
  leaders: Leader[];
  recruitAvailableAt: string | null;
}

/** Error raised for any failed request. `status` 0 means the network failed. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
  get isNetwork(): boolean {
    return this.status === 0;
  }
}

let csrfToken = '';

export function setCsrfToken(token: string): void {
  csrfToken = token;
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['X-CSRF-TOKEN'] = csrfToken;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'The server could not be reached.', 0);
  }
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const err = (data ?? {}) as { code?: unknown; message?: unknown };
    const code = typeof err.code === 'string' ? err.code : `HTTP_${response.status}`;
    const message = typeof err.message === 'string' ? err.message : response.statusText || 'Request failed';
    throw new ApiError(code, message, response.status);
  }
  if (data === null) {
    throw new ApiError('BAD_RESPONSE', 'The server returned an unreadable response.', response.status);
  }
  return data as T;
}

export const api = {
  session: () => request<Session>('GET', '/api/session'),
  register: (username: string, password: string) =>
    request<Session>('POST', '/api/auth/register', { username, password }),
  login: (username: string, password: string) =>
    request<Session>('POST', '/api/auth/login', { username, password }),
  logout: () => request<{ ok: boolean }>('POST', '/api/auth/logout'),
  world: () => request<World>('GET', '/api/world'),
  catalog: () => request<Catalog>('GET', '/api/catalog'),
  me: () => request<Me>('GET', '/api/me'),
  establishLand: (cityId: string) => request<Me>('POST', '/api/lands', { cityId }),
  build: (landId: string, slot: number, type: string) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/build`, { slot, type }),
  recruit: (cityId: string) => request<Me>('POST', '/api/leaders/recruit', { cityId }),
  train: (landId: string, type: string, tier: number, count: number) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/train`, { type, tier, count }),
  transfer: (landId: string, targetLandId: string, supplies: { wood: number; iron: number; food: number }) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/transfer`, { targetLandId, ...supplies }),
};
