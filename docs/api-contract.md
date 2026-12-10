# Economy alpha API contract

Implementation milestone: accounts, economy with timed jobs, live admin balance edits, city deployments, friendly marching, and browser-only mock combat. Authoritative live battles, conquest, groups, autonomous AI, and season resolution are not included yet. See [data and flows](data-and-flows.md) for persistence and sequence diagrams.

All endpoints use JSON. Error responses are `{ "code": "STABLE_CODE", "message": "Human readable explanation" }` with an appropriate non-2xx HTTP status. Times are ISO-8601 UTC strings. IDs are strings. Mutations use `X-CSRF-TOKEN` from `GET /api/session`; authentication uses an HttpOnly session cookie. Fetch uses same-origin credentials. Anonymous callers can inspect the world/catalog but not player state.

## Authentication

- `GET /api/session` → `{ authenticated: boolean, csrfToken: string, user: {id, username, admin} | null }`.
- `POST /api/auth/register` with `{username, password, countryId}` → same response as session. Username 3–24 ASCII letters/digits/underscore, password 10–128 characters. Choose a surviving country; server assigns an initial city (or a remaining friendly city). Omitting countryId retains automatic least-populated assignment for older clients. The UI requires a choice. Do not send passwords in logs or query strings.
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

Map coordinates fit a 1600×1000 logical canvas. Multipliers are 1, 1.5, 3. New worlds have exactly 100 seeded cities, four countries with four starting cities each, and 50/40/10 cities by multiplier. Starting cities are multiplier 1; high-value cities are in the interior. The route graph must be connected. Seed once into PostgreSQL; never regenerate on restart. Existing 200-city databases are preserved; changing them requires a separately approved reset or migration.

The UI renders village/town/castle icons at these tiers. Owned cities keep their country-colour ownership plate and painted icon; neutral cities (`countryId: null`) are drawn entirely in grey (plate, castle ring and a desaturated copy of the painted sprite), so productivity tier never adds colour to an unowned city. It also accepts an optional `city.battleActive: boolean` to render roof fire and a battle label; **the current server does not send this field or start live wars**. Missing/false means no fire. This is presentation support for the future battle service, not an implemented server battle endpoint.

`GET /api/catalog` returns:

```ts
interface Cost { money: number; wood: number; iron: number; food: number }
interface Catalog {
  buildings: { type: string; resource: string | null; baseProductionPerHour: number; cost: Cost; maxLevel: number }[];
  units: { type: string; tier: number; cost: Cost; building: string; movement: number; range: number }[];
  invention: { tiers: { cost: Cost; seconds: number }[] }; // 4 entries, index tier-1; tier 1 is implicit
  recruitCost: number; recruitCooldownSeconds: number;
  landCost: number; maxLands: number; maxLeaders: number; baseCapacity: number; warehouseCapacityPerLevel: number;
  rules: { productionMultiplier: number; resourceMaxLevel: number; otherMaxLevel: number;
    militaryMaxLevel: number; // 10; barracks maximum level, required for tiers 3+
    buildingSecondsPerLevel: number; trainingSecondsPerSoldier: number;
    trainingTimeFactorByTier: number[]; // [1, 2, 2, 4], index tier-1
    transferSecondsPerRoute: number; transferMoneyPerResource: number;
    travelSecondsPerRoute: Record<string, number> };
}
```

Building types: `LUMBERYARD`, `IRON_MINE`, `FARM`, `MARKET`, `WAREHOUSE`, `INFANTRY_BARRACKS`, `CAVALRY_BARRACKS`, `ARCHERY_RANGE`, `TECHNOLOGY`. Resources: `wood`, `iron`, `food`, `money`. Unit types: `INFANTRY`, `CAVALRY`, `ARCHER`; tiers 1–4. Building upgrade cost is base cost multiplied by the destination level. Production is catalogue base rate × building level × city multiplier: the catalogue base rate **already includes** the global production multiplier (default 2). Resource buildings, including MARKET, default to level 10 maximum; barracks (`INFANTRY_BARRACKS`, `CAVALRY_BARRACKS`, `ARCHERY_RANGE`) to `rules.militaryMaxLevel` (10); others, including TECHNOLOGY, to level 4. Unit costs come only from the catalogue (current defaults: tiers 2 and 3 cost 2× and tier 4 costs 4× the earlier values). Warehouse capacity is base capacity plus capacity-per-level summed over all warehouses. No money cap.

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
    invented: string[]; // researched tiers on this land as "TYPE:tier", e.g. "ARCHER:3"; tier 1 is implicit
  }[];
  leaders: { id: string; name: string; nameZh: string; rarity: string; level: number; attack: number; speed: number; leadership: number; attackGrowth: number; speedGrowth: number; leadershipGrowth: number }[];
  recruitAvailableAt: string | null;
  jobs: { id: string; kind: 'BUILD' | 'TRAIN' | 'TRANSFER' | 'INVENT'; landId: string; targetLandId: string | null;
    type: string | null; slot: number | null; targetLevel: number | null; tier: number | null; count: number | null;
    wood: number; iron: number; food: number; moneyCost: number;
    startedAt: string; finishesAt: string; status: 'PENDING' | 'WAITING_STORAGE' }[];
}
```

Rates are per hour. Each land has 20 plots, slots row-major 0–19 on a 4-column × 5-row board (slot = row × 4 + column; existing slots 0–15 keep their positions and 16–19 form the fifth row). INVENT jobs use `type` and `tier`. Production is settled server-side before returning private state or spending, including elapsed offline time. Never include any other player's state in this response. Daily money uses UTC days; grant each eligible day once. Persist balances, leaders, buildings, soldiers, sessions, and cooldowns. Static map data never includes private balances or rates.

## Commands

All successful economy commands return the updated `Me` response. Serialize concurrent mutations of a player's economy and settle elapsed production at the old rate before changing buildings.

- `POST /api/lands` `{cityId}`: establish one land in a friendly city; maximum 15 total and one per player per city for this alpha. Charge catalogue land cost. New lands start empty; only a new account receives starter resources/buildings.
- `POST /api/lands/{landId}/build` `{slot,type}`: charge upfront and schedule construction/upgrade. Different plots run concurrently; the same plot rejects another job until completion. Duration = destination level × buildingSecondsPerLevel. Old production continues during upgrades. Reject occupied different types, invalid slots, insufficient balances, foreign land, and max-level upgrades.
- `POST /api/lands/{landId}/transfer` `{targetLandId,wood,iron,food}`: charge source cargo and ceil(total quantity × transferMoneyPerResource) upfront. Duration = shortest route hops × transferSecondsPerRoute. Quantities must be nonnegative integers with at least one positive amount. Reject insufficient funds/resources or foreign lands. Full destination storage holds arrived cargo intact in WAITING_STORAGE until space is available. Money stays player-wide.
- `POST /api/leaders/recruit` `{cityId}`: friendly city with an owned land, global per-player cooldown, maximum 20 leaders, deduct money. Rarity S–E, varied starting stats and growth. No pay-to-reroll or dismissal in this milestone.
- `POST /api/lands/{landId}/train` `{type,tier,count}`: timed training, count 1–1000. Requires a completed corresponding barracks on the land (`BARRACKS_REQUIRED`); tiers 3+ require that barracks at `rules.militaryMaxLevel` (`BARRACKS_MAX_LEVEL_REQUIRED`); tiers 2+ must be in the land's `invented` list (`INVENTION_REQUIRED`). Barracks level otherwise only sets speed. Charge per-soldier costs upfront. Duration = ceil(count × trainingSecondsPerSoldier × trainingTimeFactorByTier[tier-1] / highest matching barracks level). Training jobs serialize per land and troop type; other types/lands may train concurrently. Completed soldiers enter that land's reserves.
- `POST /api/lands/{landId}/invent` `{type,tier}` → `Me`: research one soldier tier (2–4) on an owned land with a TECHNOLOGY building (`TECHNOLOGY_REQUIRED`). Charge `invention.tiers[tier-1].cost` upfront (money player-wide, wood/iron/food from the land) and queue an `INVENT` job lasting ceil(`invention.tiers[tier-1].seconds` / highest TECHNOLOGY level). Any tier 2–4 may be researched in any order. Reject already researched tiers (`ALREADY_INVENTED`), duplicate in-progress research (`INVENTION_IN_PROGRESS`), invalid types/tiers, insufficient balances, and foreign lands. Research is per land; on completion the server adds `TYPE:tier` to that land's `invented`.

Jobs keep their booked costs and deadlines after admin changes. Completion is transactional and exactly once; settlement splits elapsed production at job deadlines. There is a 200-active-job safety limit per player.

## Administration

- `GET /api/admin/balance` → `{revision,balance}`. Admin only.
- `POST /api/admin/balance` `{revision,balance}` → updated snapshot. Admin and CSRF required; stale revision returns 409. Validate the complete numeric configuration before applying. Settle all existing players at old production rates, then publish and audit atomically. New rates apply from publication forward; existing jobs/marches keep their booked deadlines.

Default timings: build 60 seconds × destination level; train 5 seconds per soldier × tier factor [1, 2, 2, 4] ÷ barracks level; research 300/900/2400 seconds for tiers 2/3/4 ÷ technology level; transfer 60 seconds per route and 0.1 money per resource (rounded up); friendly march infantry/archer 120 and cavalry 60 seconds per route. These are editable prototype defaults. Migration V20 triples existing soldier training prices and multiplies the saved training time setting by five; already queued jobs keep their prices, quantities and deadlines. Battle food consumption is unchanged.

The Admin page covers persisted economy/leader/travel balance numbers, not structural rules such as 20×20 size or the future live battle engine. Mock combat damage/HP/food/round limits are separate controls in the sandbox and are not server-wide configuration.

## City deployments

- `GET /api/cities/{cityId}/battlefield` → `{cityId,size:20,mode:'PEACE',gates,armies}`. Authenticated players may see every city. Gates identify connected cities and perimeter cells. Fresh neutral garrisons persist 11 formations: 10 NORMAL and 1 COMMAND, each with five equal slots. Circle/triangle/square totals are 2,000/6,000/15,000; regular tiers are 1/2/3 and command tiers 2/3/4. Battle casualties persist; merely revisiting a city does not replenish its soldiers.
- `GET /api/armies` → own formations, including in-transit armies.
- `POST /api/armies` `{landId,leaderId,type,slots:[{tier,count}],food,x,y}` → own formations. Reserve one leader, deduct soldiers/food from owned land, enforce capacity leadership × 20. One type, up to five ordered slots; coordinates 0–19.
- `POST /api/armies/{id}/supplies` `{landId,slots:[{tier,count}],food}` → own formations. Replace the desired five-slot composition and carried food of your idle army in a friendly, non-combat city. Exchange the difference with your own land in that city atomically, retaining the army ID, leader, type and position. Empty slots stay in place; at least one soldier must remain, total cannot exceed leadership × 20, and returned food must fit the land's storage. Repeating the same desired state does not charge again.
- `POST /api/armies/{id}/position` `{x,y}` → own formations. Own idle army in a friendly city only. Persist movement deadline at 2 cells/second, Manhattan movement, friendly overlap allowed.
- `POST /api/armies/{id}/march` `{cityId}` → own formations. Directly connected friendly cities only, arrival at the connecting gate. Uses configured troop-type travel time; no leader-speed effect.
- `POST /api/armies/attack-plan` `{armyIds,cityId}` → `{arrivesAt,departures:[{armyId,departsAt,arrivesAt}]}`. Validates 1–100 distinct owned idle armies in friendly source cities directly connected to the destination. Preview only; shared arrival is now plus the longest troop-type travel duration.
- `POST /api/armies/attack-batch` uses the same request and response, revalidating and persisting the entire batch atomically. Faster armies depart later; waiting armies remain at their source and their departure is cancelled if admitted to a defensive battle. The confirmed times are recalculated at submission and survive server restarts.
- `POST /api/armies/{id}/disband` `{landId}` → own formations. Must have arrived; owned land in same city, with room for carried food. Return soldiers and food, free leader.

Formation fields include id, ownerId, leaderId, name, countryId, color, cityId, type, x/y, attack/speed/leadership, food, slots, classification, destinationCityId, targetX/Y, departsAt, arrivesAt. Due arrival is derived on reads and materialized on the next mutation. Empty slots are omitted. Neutral layout is generated once, not randomized on each visit.

## Prototype limits

The city grid can seed a sandbox copy without repositioning defenders. Sandbox Start freezes local settings; ordered actions/animations, reinforcement admission on the next round, and outcomes are browser-only. No rewards, casualties, or conquest reach PostgreSQL. Refresh discards the mock battle. Live combat preserving these deployments remains pending.

Admin settings persist across restarts. An explicitly changed GAME_BALANCE_PATH file can override them at startup; an unchanged file cannot. Old custom files must be updated with the new rules object. No AI accounts are running yet.

Use a persistent, single-instance PostgreSQL backend. The built UI will be served by Spring Boot on the same port as `/api`, avoiding a second public origin or CORS wildcard. In development, Vite proxies `/api` to the loopback Java server. Build output must not be committed.
