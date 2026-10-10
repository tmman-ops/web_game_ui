# Economy alpha API contract

Implementation milestone: accounts, world inspection, private land economy, buildings, recruitment, and soldier training. Combat, marching, groups, live battle transport, autonomous AI, and season resolution are not included yet. The full game specification remains the target.

All endpoints use JSON. Error responses are `{ "code": "STABLE_CODE", "message": "Human readable explanation" }` with an appropriate non-2xx HTTP status. Times are ISO-8601 UTC strings. IDs are strings. Mutations use `X-CSRF-TOKEN` from `GET /api/session`; authentication uses an HttpOnly session cookie. Fetch uses same-origin credentials. Anonymous callers can inspect the world/catalog but not player state.

## Authentication

- `GET /api/session` → `{ authenticated: boolean, csrfToken: string, user: {id, username} | null }`.
- `POST /api/auth/register` with `{username, password}` → same response as session. Username 3–24 ASCII letters/digits/underscore, password 10–128 characters. Assign the player to the least-populated surviving country and an initial city automatically. Do not send passwords in logs or query strings.
- `POST /api/auth/login` with `{username, password}` → session response.
- `POST /api/auth/logout` → `{ok:true}`. Refetch session afterward.

## Public world and catalogue

`GET /api/world` returns:

```ts
interface World {
  season: { id: string; name: string; startsAt: string; endsAt: string; status: string };
  countries: { id: string; name: string; nameZh: string; color: string; cityCount: number; playerCount: number }[];
  cities: { id: string; name: string; nameZh: string; x: number; y: number; countryId: string | null; multiplier: number; initial: boolean; neutralSoldiers: number }[];
  routes: { from: string; to: string }[];
  population: { human: number; ai: number };
}
```

Map coordinates fit a 1600×1000 logical canvas. Multipliers are 1, 1.5, 3. Start with exactly 200 seeded cities, four countries with four starting cities each, and 100/80/20 cities by multiplier. Starting cities are multiplier 1; high-value cities are in the interior. The route graph must be connected. Seed once into PostgreSQL; never regenerate on restart.

`GET /api/catalog` returns:

```ts
interface Cost { money: number; wood: number; iron: number; food: number }
interface Catalog {
  buildings: { type: string; resource: string | null; baseProductionPerHour: number; cost: Cost; maxLevel: number }[];
  units: { type: string; tier: number; cost: Cost; building: string; movement: number; range: number }[];
  recruitCost: number; recruitCooldownSeconds: number;
  landCost: number; maxLands: number; maxLeaders: number; baseCapacity: number; warehouseCapacityPerLevel: number;
}
```

Building types: `LUMBERYARD`, `IRON_MINE`, `FARM`, `MARKET`, `WAREHOUSE`, `INFANTRY_BARRACKS`, `CAVALRY_BARRACKS`, `ARCHERY_RANGE`. Resources: `wood`, `iron`, `food`, `money`. Unit types: `INFANTRY`, `CAVALRY`, `ARCHER`; tiers 1–4. Building upgrade cost is base cost multiplied by the destination level. Production is base rate × building level × city multiplier. Warehouse capacity is base capacity plus capacity-per-level summed over all warehouses. No money cap.

## Private state

`GET /api/me` returns:

```ts
interface Me {
  player: { id: string; username: string; countryId: string; money: number; level: number; kills: number };
  lands: {
    id: string; cityId: string; wood: number; iron: number; food: number; capacity: number;
    production: { wood: number; iron: number; food: number; money: number };
    buildings: { slot: number; type: string; level: number }[];
    soldiers: { type: string; tier: number; count: number }[];
  }[];
  leaders: { id: string; name: string; nameZh: string; rarity: string; level: number; attack: number; speed: number; leadership: number; attackGrowth: number; speedGrowth: number; leadershipGrowth: number }[];
  recruitAvailableAt: string | null;
}
```

Rates are per hour. Slots are row-major 0–15. Production is settled server-side before returning private state or spending, including elapsed offline time. Never include any other player's state in this response. Daily money uses UTC days; grant each eligible day once. Persist balances, leaders, buildings, soldiers, sessions, and cooldowns. Static map data never includes private balances or rates.

## Commands

All successful economy commands return the updated `Me` response. Serialize concurrent mutations of a player's economy and settle elapsed production at the old rate before changing buildings.

- `POST /api/lands` `{cityId}`: establish one land in a friendly city; maximum 15 total and one per player per city for this alpha. Charge catalogue land cost. New lands start empty; only a new account receives starter resources/buildings.
- `POST /api/lands/{landId}/build` `{slot,type}`: build into an empty cell or upgrade the same building type by one level. Reject occupied different types, invalid slots, insufficient balances, foreign land, and max-level upgrades.
- `POST /api/lands/{landId}/transfer` `{targetLandId,wood,iron,food}`: instant alpha transfer between different lands owned by this player. Quantities must be nonnegative integers with at least one positive amount. Reject insufficient source resources, foreign lands, or destination capacity overflow without partial transfers. Money stays player-wide. This makes new empty lands usable; final logistics rules remain open.
- `POST /api/leaders/recruit` `{cityId}`: friendly city with an owned land, global per-player cooldown, maximum 20 leaders, deduct money. Rarity S–E, varied starting stats and growth. No pay-to-reroll or dismissal in this milestone.
- `POST /api/lands/{landId}/train` `{type,tier,count}`: instant alpha training, count 1–1000. Require corresponding barracks at least the requested tier and charge per-soldier costs. Soldiers stay in this land's reserve. Marching and forming armies are not implemented.

## Prototype defaults and limitations

Use configurable startup values in a server-side balance JSON file; no public admin mutation endpoint yet. Restart to load changes, settling pre-restart production with persisted old values first. Live version publication is a later milestone. Building and training actions finish immediately in this alpha; permanent queues are deferred. No AI accounts should be advertised as running if not implemented. Display an explicit economy-alpha notice, not dummy battle/group controls.

Use a persistent, single-instance PostgreSQL backend. The built UI will be served by Spring Boot on the same port as `/api`, avoiding a second public origin or CORS wildcard. In development, Vite proxies `/api` to the loopback Java server. Build output must not be committed.
