# Current storage and request flows

This describes the implemented economy/city-deployment milestone, not the complete war-game design.

## Shutdown does not reset the game

The Java server connects to PostgreSQL database `four_banners` by default. PostgreSQL stores data on the database computer's disk, outside either Git repository and outside the Java JAR. Cloning, rebuilding, closing the browser, or stopping Java does not delete that database. Changing DB_URL to another database can make the game appear empty without deleting the original data.

On Windows, use `SHOW data_directory;` in pgAdmin or SQL Shell as the PostgreSQL administrator to find the actual disk location. Do not move or edit files there manually. Use `pg_dump` backups; see [Windows hosting](windows-hosting.md).

An ordinary shutdown preserves committed transactions. A crash rolls back unfinished transactions. This is not protection against disk failure, deleting the database, or restoring an old backup. Back up before migrations. V2 and V3 are additive; they do not reset the original world or player state.

Production uses timestamps rather than a timer that writes every second. On a player read/command, the server locks the player, accrues elapsed production, completes due jobs in time order, and saves. Buildings finishing while offline begin producing from their booked completion time. Storage still caps wood/iron/food. Money is player-wide and uncapped. Daily money uses UTC dates. No continuous live battle or AI simulation runs while Java is stopped.

Army movement stores its departure, destination, and arrival deadline. Reads derive due arrivals from those persisted fields; the next mutation materializes the resulting position. Neutral deployments are saved on their first visit and remain stable across refresh/restart.

**Exception:** battle-sandbox state and edits exist only in the browser component's memory. Refreshing/leaving the sandbox discards them. Sandbox results never change the real world or grant kills/money.

## Actual PostgreSQL schema

SQL source of truth: server `src/main/resources/db/migration/V1__economy_alpha.sql`, `V2__live_balance_admin.sql`, and `V3__city_armies.sql`.

| Table | Key and important columns | Stores |
| --- | --- | --- |
| `game_user` | `id` PK; unique lowercase username; password_hash; created_at; is_admin | Account, PBKDF2 hash, explicit admin permission. No plaintext password. |
| `world_meta` | singleton id=1; seed; season_id/name; starts_at/ends_at/status | Seeded world and season metadata; automatic season resolution is pending. |
| `country` | id PK; name/name_zh/color/sort_order | Four country identities. |
| `city` | id PK; country_id FK nullable; name; x/y; multiplier; initial; neutral_soldiers | Owner (null = neutral), location, productivity, original garrison total. |
| `route` | (from_city,to_city) PK, both city FKs | Undirected connections, one ordered pair per route. |
| `player_state` | user_id PK/FK; country_id FK; home_city_id FK; state JSONB; updated_at | One private economy aggregate per account. |
| `army` | UUID id PK; user_id FK; leader_id; city_id FK; state JSONB; unique(user_id,leader_id) | Deployed armies; prevents using one leader twice. |
| `city_garrison` | city_id PK/FK; armies JSONB | Ten persistent neutral formations per visited neutral city. |
| `balance_state` | singleton id=1; balance JSONB; revision; loaded_at; updated_by FK; source_file_sha256 | Effective live configuration. |
| `balance_audit` | id PK; old/new_revision; old/new_balance JSONB; editor_id FK; source; published_at | Admin/file/seed/upgrade publication history. |
| `spring_session` | primary_id PK; unique session_id; times/expiry; principal_name | Persistent login sessions. |
| `spring_session_attributes` | (session_primary_id,attribute_name) PK; attribute_bytes | Session attributes, linked to session with cascade delete. |
| `flyway_schema_history` | Managed by Flyway | Applied schema versions. |

Lands/buildings/leaders/jobs are **not separate SQL tables yet**. They are nested records in `player_state.state`:

```text
state
  schemaVersion, money, level, kills
  settledAt, lastDailyDate, recruitAvailableAt
  lands[]
    id, cityId, wood, iron, food, createdAt
    buildings[] {slot, type, level}
    soldiers[] {type, tier, count}
  leaders[]
    id, name/nameZh, rarity, level
    attack/speed/leadership, attackGrowth/speedGrowth/leadershipGrowth
    recruitedAt, recruitedInCityId
  jobs[]
    id, kind (BUILD/TRAIN/TRANSFER), landId, targetLandId
    type, slot, targetLevel, tier, count
    wood/iron/food, moneyCost, startedAt, finishesAt
    status (PENDING/WAITING_STORAGE)
```

`army.state` holds owner/leader/country identifiers, troop type, leader stats, food, ordered `{tier,count}` slots, cityId/x/y, optional targetX/targetY/destinationCityId/departsAt/arrivesAt. `city_garrison.armies` holds a list of the same formation shape with NORMAL/ELITE/COMMAND classifications.

This aggregate design lets one row lock protect a player's money, all lands, and deductions atomically. It is intended for this single-instance alpha, not a claim of measured capacity for 1,000 players or multiple Java servers. Public city endpoints expose troop counts but not private resources or productivity.

## Login sequence

```diagram
Browser                    Java server                   PostgreSQL
   │ GET /api/session           │                             │
   │───────────────────────────▶│ create/read session         │
   │◀── CSRF token + cookie ─────│◀────────────────────────────│
   │ POST /api/auth/login       │                             │
   │ username/password + CSRF ─▶│ read password hash ─────────▶│
   │                            │◀── account ─────────────────│
   │                            │ verify hash; rotate session │
   │                            │ persist session ───────────▶│
   │◀── signed-in response ─────│                             │
   │ GET /api/me ──────────────▶│ lock, settle, save player ──▶│
   │◀── private current state ──│◀── committed state ──────────│
```

Registration additionally validates the chosen surviving country and creates account + player + starter land in one transaction. Failed registration leaves no partial account. There is no cross-server account directory yet.

## Building upgrade (training and transfers use the same job mechanism)

```diagram
Browser                    Java server                   PostgreSQL
   │ POST land/build + CSRF ──▶│ BEGIN; read balance          │
   │                           │ lock player FOR UPDATE ────▶│
   │                           │ settle elapsed production   │
   │                           │ validate ownership/plot/cost │
   │                           │ deduct; append dated job ──▶│
   │◀── job + remaining funds ─│◀── COMMIT ───────────────────│
   │ display countdown         │                             │
   │ GET /api/me when due ────▶│ lock; settle to deadline     │
   │                           │ apply level; remove job      │
   │                           │ settle remaining time ─────▶│
   │◀── completed building ────│◀── COMMIT ───────────────────│
```

Separate plots can upgrade concurrently; one plot cannot hold two upgrades. Training batches of the same type/land queue sequentially. Transfers deduct cargo and ceil(quantity × fee) at departure, use shortest-path travel time, and retain arrived cargo if destination storage is full. Costs/deadlines do not change after booking.

## Admin publication

```diagram
Admin browser              Java server                   PostgreSQL
   │ GET admin/balance ──────▶│ verify is_admin; read ───────▶│
   │◀── balance + revision ───│◀─────────────────────────────│
   │ edit; POST + revision ──▶│ verify admin/CSRF; validate   │
   │                          │ lock balance; reject stale   │
   │                          │ settle players at old rates ▶│
   │                          │ write new balance + audit ──▶│
   │◀── published revision ───│◀── COMMIT ────────────────────│
```

The server applies new production rates immediately from publication time. Clients see them on refresh/poll; existing jobs/marches keep their original deadlines. Admin permission is checked on the server for each request, not trusted from a hidden menu.

## Mock combat sequence (implemented)

```diagram
Player                    Browser sandbox                Java / database
   │ Open city ───────────────▶│ GET battlefield ────────────▶│
   │                           │◀── saved army positions ────│
   │ Test deployment ────────▶│ clone into local memory      │
   │ add/edit army forms ────▶│ validate five slots/settings │
   │ Start ──────────────────▶│ freeze configuration         │
   │                           │ order leaders by speed      │
   │                           │ move → slot attacks → log   │
   │◀── timed animations ─────│                             │
   │ add reinforcements ─────▶│ admit at next round          │
   │◀── result ───────────────│ NO writes to Java/database  │
```

The sandbox uses an explicitly provisional damage/HP formula. Five ordered slots resolve before the next leader; only the front defending slot takes damage, with no excess spill. One troop type per army, Manhattan movement, per-attacking-soldier food, counter damage, next-round reinforcements, and the defender round-limit win are simulated. Existing city positions are kept when copied. A third country is rejected.

**Future, not implemented:** a Java battle scheduler that snapshots balance, persists battle rounds/results, admits real marching reinforcements, broadcasts spectator events, and commits city ownership/casualties. It must use saved city positions rather than spawning defenders again. Browser sandbox code is not an authoritative server battle.
