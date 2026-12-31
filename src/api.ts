// Typed client for the economy-alpha API (docs/api-contract.md).
// The server is authoritative; this module never invents or adjusts values.
import type { Army, ArmySlot, Gate, BattleState, BattleEvent, CombatSettings, StepResult } from './battle/types';

export interface LiveBattle {
  id: number; cityId: string; status: 'RUNNING' | 'DONE'; state: BattleState;
  roster: Army[]; event: BattleEvent | null; durationMs: number;
}

export interface CityArmy extends Omit<Army, 'classification'> {
  ownerId: string | null;
  leaderId: string | null;
  cityId: string;
  classification: string | null;
  destinationCityId: string | null;
  targetX: number | null;
  targetY: number | null;
  departsAt: string | null;
  arrivesAt: string | null;
}
export interface Battlefield { cityId: string; size: number; mode: string; gates: Gate[]; armies: CityArmy[]; foodPerSoldier: number }
export interface CityDefense { level: number; donations: number; nextThreshold: number; attackPercent: number; defensePercent: number; garrisonReadyAt: string | null; battleActive: boolean; countryId: string | null }
export interface Formation { landId: string; leaderId: string; type: string; slots: ArmySlot[]; food: number; x: number; y: number }
export interface AttackPlan { arrivesAt: string; departures: { armyId: string; departsAt: string; arrivesAt: string }[] }

export interface SessionUser {
  id: string;
  username: string;
  /** True when the account may publish balance changes (server still authorises). */
  admin?: boolean;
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

export interface CountryRelation {
  countryA: string;
  countryB: string;
  score: number;
  stance: 'WAR' | 'HOSTILE' | 'NEUTRAL' | 'FRIENDLY';
  updatedAt: string | null;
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
  /**
   * Presentation-only: true while a battle is being fought at this city. The backend does not
   * send this yet, so it is normally absent; the map never infers it from troops or ownership.
   */
  battleActive?: boolean;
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
  | 'ARCHERY_RANGE'
  | 'TECHNOLOGY';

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

/** Published timing and production rules for the active balance revision. */
export interface CatalogRules {
  /** Already folded into CatalogBuilding.baseProductionPerHour; shown for reference only. */
  productionMultiplier: number;
  resourceMaxLevel: number;
  otherMaxLevel: number;
  buildingSecondsPerLevel: number;
  trainingSecondsPerSoldier: number;
  /** Maximum level of military buildings (barracks); tiers 3+ require a barracks at this level. */
  militaryMaxLevel?: number;
  /** Per-tier training time multiplier, index tier-1 (default [1, 2, 2, 4]). */
  trainingTimeFactorByTier?: number[];
  transferSecondsPerRoute: number;
  transferMoneyPerResource: number;
  travelSecondsPerRoute: Record<string, number>;
}

/** Research of one soldier tier at a land's TECHNOLOGY building. */
export interface CatalogInventionTier {
  cost: Cost;
  /** Base seconds; the queued job takes ceil(seconds / highest TECHNOLOGY level). */
  seconds: number;
}

export interface Catalog {
  rules: CatalogRules;
  /** Four entries, index tier-1. Tier 1 is always known; may be absent on older servers. */
  invention?: { tiers: CatalogInventionTier[] };
  revision: number;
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
  /** Researched soldier tiers on this land as `TYPE:tier` keys (tier 1 is implicit). */
  invented?: string[];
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
  kills: number;
  nextLevelKills: number;
}

export interface Player {
  id: string;
  username: string;
  countryId: string;
  money: number;
  level: number;
  kills: number;
  nextLevelKills: number;
  dailyMoney: number;
}

export interface BattleReport {
  battleId: number; cityId: string; endedAt: string; read: boolean; won: boolean;
  winnerCountryId: string; reason: string; rounds: number; kills: number; levelBefore: number; levelAfter: number;
  countries: { countryId: string; soldiers: number; survivors: number; losses: number; kills: number }[];
  armies: { armyId: string; name: string; type: string; soldiers: number; survivors: number; losses: number;
    kills: number; foodUsed: number; levelBefore: number; levelAfter: number }[];
}

export type JobKind = 'BUILD' | 'TRAIN' | 'TRANSFER' | 'INVENT';
export type JobStatus = 'PENDING' | 'WAITING_STORAGE';

/** A server-owned timed job. Completion is only ever reported by the server. */
export interface Job {
  id: string;
  kind: JobKind;
  landId: string;
  targetLandId: string | null;
  type: string | null;
  slot: number | null;
  targetLevel: number | null;
  tier: number | null;
  count: number | null;
  wood: number;
  iron: number;
  food: number;
  moneyCost: number;
  startedAt: string;
  finishesAt: string;
  status: JobStatus;
}

export interface Me {
  player: Player;
  lands: Land[];
  leaders: Leader[];
  recruitAvailableAt: string | null;
  jobs: Job[];
}

/** Admin balance envelope; `revision` guards against concurrent publication (409). */
export interface BalanceEnvelope {
  revision: number;
  balance: Record<string, unknown>;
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

export async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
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
  register: (username: string, password: string, countryId: string) =>
    request<Session>('POST', '/api/auth/register', { username, password, countryId }),
  login: (username: string, password: string) =>
    request<Session>('POST', '/api/auth/login', { username, password }),
  logout: () => request<{ ok: boolean }>('POST', '/api/auth/logout'),
  world: () => request<World>('GET', '/api/world'),
  catalog: () => request<Catalog>('GET', '/api/catalog'),
  me: () => request<Me>('GET', '/api/me'),
  reports: (before = 0) => request<BattleReport[]>('GET', `/api/reports?before=${before}`),
  readReport: (id: number) => request('POST', `/api/reports/${id}/read`),
  establishLand: (cityId: string) => request<Me>('POST', '/api/lands', { cityId }),
  build: (landId: string, slot: number, type: string) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/build`, { slot, type }),
  recruit: (cityId: string) => request<Me>('POST', '/api/leaders/recruit', { cityId }),
  train: (landId: string, type: string, tier: number, count: number) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/train`, { type, tier, count }),
  invent: (landId: string, type: string, tier: number) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/invent`, { type, tier }),
  transfer: (landId: string, targetLandId: string, supplies: { wood: number; iron: number; food: number }) =>
    request<Me>('POST', `/api/lands/${encodeURIComponent(landId)}/transfer`, { targetLandId, ...supplies }),
  adminBalance: () => request<BalanceEnvelope>('GET', '/api/admin/balance'),
  publishBalance: (envelope: BalanceEnvelope) => request<BalanceEnvelope>('POST', '/api/admin/balance', envelope),
  adminRelations: () => request<{ relations: CountryRelation[] }>('GET', '/api/admin/relations'),
  updateAdminRelation: (countryA: string, countryB: string, score: number) =>
    request<CountryRelation>('POST', '/api/admin/relations', { countryA, countryB, score }),
  battlefield: (cityId: string) => request<Battlefield>('GET', `/api/cities/${encodeURIComponent(cityId)}/battlefield`),
  cityDefense: (cityId: string) => request<CityDefense>('GET', `/api/cities/${encodeURIComponent(cityId)}/defense`),
  donate: (cityId: string, amount: number) => request<CityDefense>('POST', `/api/cities/${encodeURIComponent(cityId)}/donations`, { amount }),
  battle: (cityId: string) => request<{ battle: LiveBattle | null }>('GET', `/api/cities/${encodeURIComponent(cityId)}/battle`).then(r => r.battle),
  armies: () => request<CityArmy[]>('GET', '/api/armies'),
  formArmy: (formation: Formation) => request<CityArmy[]>('POST', '/api/armies', formation),
  supplyArmy: (id: string, supplies: { landId: string; slots: ArmySlot[]; food: number }) =>
    request<CityArmy[]>('POST', `/api/armies/${encodeURIComponent(id)}/supplies`, supplies),
  moveArmy: (id: string, x: number, y: number) => request<CityArmy[]>('POST', `/api/armies/${encodeURIComponent(id)}/position`, { x, y }),
  marchArmy: (id: string, cityId: string) => request<CityArmy[]>('POST', `/api/armies/${encodeURIComponent(id)}/march`, { cityId }),
  attackArmy: (id: string, cityId: string) => request<CityArmy[]>('POST', `/api/armies/${encodeURIComponent(id)}/attack`, { cityId }),
  planAttack: (armyIds: string[], cityId: string) => request<AttackPlan>('POST', '/api/armies/attack-plan', { armyIds, cityId }),
  batchAttack: (armyIds: string[], cityId: string) => request<AttackPlan>('POST', '/api/armies/attack-batch', { armyIds, cityId }),
  triggerBattle: (cityId: string) => request<{status: string}>('POST', `/api/cities/${encodeURIComponent(cityId)}/battle`),
  createSimulation: async (armies: Army[], settings: CombatSettings) => {
    const session = await api.session();
    setCsrfToken(session.csrfToken);
    return request<BattleState>('POST', '/api/simulation/create', { armies, settings });
  },
  stepSimulation: (state: BattleState) => request<StepResult>('POST', '/api/simulation/step', { ...state, log: [] }),
  battleStream: (cityId: string) => new EventSource(`/api/cities/${encodeURIComponent(cityId)}/battle/stream`),
  reassignArmy: (armyId: string, username: string) => request('POST', '/api/admin/reassign-army', { armyId, username }),
  disbandArmy: (id: string, landId: string) => request<CityArmy[]>('POST', `/api/armies/${encodeURIComponent(id)}/disband`, { landId }),
};
