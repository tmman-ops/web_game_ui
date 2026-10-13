# Technical architecture

Status: target architecture, not a claim that all components are implemented. The economy alpha uses React/PixiJS, Java 25/Spring Boot, PostgreSQL/Flyway, JDBC sessions, and HTTP polling. WebSockets and simulation are deferred; tests currently use JUnit against a local disposable PostgreSQL database, Vitest, and browser checks. See the [alpha API contract](api-contract.md) and [Windows hosting guide](windows-hosting.md). Product requirements are in the [game specification](game-specification.md).

## 1. Proposed stack

| Area | Technology | Purpose |
| --- | --- | --- |
| UI | React, TypeScript, Vite | Menus, land management, recruitment, groups, and administration |
| 2D rendering | PixiJS | World map, routes, isometric land, battlefield sprites, and animation |
| Backend | Java 25 LTS, Spring Boot, Maven | Authoritative game simulation, commands, and APIs |
| Durable storage | PostgreSQL, Flyway | Persistent state, transactions, and schema migrations |
| Live transport | Spring WebSocket | Battle updates, map changes, orders, and private notifications |
| Backend tests | JUnit, Testcontainers | Rules and transactional behaviour against disposable PostgreSQL |
| UI tests | Vitest, Playwright | UI logic and browser integration |

Confirm compatible stable framework/tool versions when implementation starts. Use standard WebSockets, not a Socket.IO browser client against a standard WebSocket server; these are different protocols.

Begin with a single backend deployment and PostgreSQL. Do not add Redis, message brokers, or microservices until a measured requirement justifies them. AI count alone does not determine capacity: active armies, simultaneous battles, and spectators matter more.

## 2. Repository ownership

- `web_game_ui`: UI, rendering, localization, browser tests, and these shared design documents.
- `web_game_server`: Java domain rules, simulation, persistence, API, administration authorization, and backend tests.
- Keep one authoritative product specification here instead of maintaining divergent copies.
- Proposed contract approach: publish HTTP schemas and typed WebSocket message schemas from the server, then generate or validate TypeScript contracts. The Java server remains authoritative even if the UI shares validation rules.

## 3. Authority and consistency

The browser submits intent, never final outcomes. The server validates identity, country/group permissions, balances, leader availability, troop counts, deadlines, and applicable battle rules.

- Resource spending, recruitment, and dispatch must be transactional and safe against duplicate requests.
- Process each battle's commands and simulation events sequentially. Independent battles may run concurrently.
- Coordinate shared city, army, and country changes transactionally; a battle queue alone does not protect cross-battle state.
- A soldier cannot belong to two armies, a leader cannot command two armies, and a scheduled army cannot simultaneously obey conflicting personal orders.
- Record battle results, land destruction, country extinction, and season completion consistently.
- Persist marches, cooldown deadlines, scheduled orders, and battle progress so a process restart does not lose them or repeat rewards.
- Define deterministic tie-breaking and random seeds where needed so combat defects can be reproduced.

## 4. Economy and offline progress

Track each land's buildings, balances, storage limits, and last-settled production time. Money belongs to the player, including income from money buildings on their lands.

Proposed production method: calculate elapsed production when state is accessed or changed, rather than updating every land every second. Settle production before spending, upgrading, capture, or a configuration boundary; enforce warehouse caps for wood, iron, and food only.

Production changes must not apply retroactively to already elapsed time. Versioned effective timestamps permit old rates before publication and new rates afterward, including for offline players. This requires settling affected production or retaining the historical rate intervals; simply reading the latest rate is insufficient.

Daily money rewards need a chosen server-day boundary and an idempotent reward record. The user's local timezone is not automatically the game's economic timezone.

The per-city placement of disbanded soldiers and food, and cross-land supply rules, remain open. Do not invent a shared resource pool to bypass separate land ownership.

## 5. Simulation and visible battle time

Maintain one authoritative battle clock. Casualties and progression are committed with the corresponding resolved action, not after a spectator reports animation completion.

- The server publishes ordered events with battle identifier, sequence number, round, and timing information.
- The timing model must respect approximately two seconds per occupied-slot attack, two cells per second of displayed movement, food-depleted focus periods, and one shared inter-round gap.
- The exact overlap of movement, focus, and attack time must be settled before coding the battle scheduler.
- Army admission uses server-defined round boundaries, not each browser's animation position.
- Viewers joining or reconnecting receive a current snapshot and updates after its sequence boundary, without a gap or duplicated action.
- A slow or closed browser never pauses a battle. Late viewers catch up to the current state rather than replaying the entire battle before joining live.
- Persist enough state and scheduled timing to resume a battle after restart. Outage catch-up behaviour is still a design decision.

The simulation cannot calculate the entire battle immediately and merely stream a prerecorded animation: new armies must be able to join while it unfolds.

## 6. Travel, groups, and synchronized orders

Use a connected city graph for legal travel. Route generation, costs, hostile transit, and gate mapping need explicit rules before implementation.

For a coordinated arrival:

1. Validate commander authority and identify eligible member armies.
2. Compute legal routes and travel durations to a common arrival time.
3. Schedule each departure at arrival time minus its travel duration.
4. Revalidate at departure and exclude unavailable armies, reporting the reason.
5. Admit valid arrivals to the same battle round using a consistent boundary rule.

Arrival must never grant faster movement than an army normally has. Define an explicit policy for changes of ownership, battles that start/end en route, and return journeys. An already launched army does not automatically become eligible for cancellation merely because its group order changes.

Structured orders should be executable game data, with readable messages in the order channel. AI should not need to interpret arbitrary chat text to obey a mandatory order.

## 7. AI players

Run AI decisions server-side through the same rule validation as human commands. AI should see only information available to the equivalent human player, even though the backend has access to the database.

The game server controls AI players directly, without browser sessions or human operators. AI may create groups and act as commanders of human and AI members; their orders use the same authorization, scheduling, and conflict checks as human-issued orders.

Start with configurable, rule-based priorities for building, recruitment, training, autonomous attack/defence, group creation, and assembly or coordinated-attack orders. An external AI/LLM service is not required. Stagger decisions and wake agents for relevant events rather than polling all players at a high frequency.

Load-test representative battles and coordinated orders for a season with approximately 990 AI players. Do not claim a supported concurrency limit without measuring it.

## 8. Visibility and UI

Separate payloads by audience:

| Audience | Intended information |
| --- | --- |
| All players | Public map ownership and live battle troop counts |
| Owner | Own land balances, production, warehouses, money, recruitment, and armies |
| Authorized group commander | Required member-army statistics and order status |
| Administrator | Authorized balance publication and audit operations |

Private production must not be sent to unauthorized browsers and merely hidden in the UI. Group-command permissions do not automatically grant access to members' production or wallets.

Use stable translation keys for English and Traditional Chinese, including unit names, errors, order states, and administrator-visible labels. Keep game identifiers separate from translated text. Desktop-versus-mobile launch support remains undecided.

Render battle and world state through PixiJS; use React for accessible controls and textual details. The land renderer should preserve logical 4-column × 5-row coordinates beneath an isometric projection. Overlapping armies need a selectable stack/detail view rather than silently hiding units.

## 9. Live configuration

Proposed administration flow: edit a draft, validate values, publish an immutable version with an effective time, and retain an audit trail. Reverting balance should publish another version rather than altering historical records.

- Confirmed: existing battles retain the combat rules from their start; new battles use newly published combat values.
- Reinforcements should use the receiving battle's combat version, avoiding mixed damage rules inside one battle. Admission/capacity effects of leader configuration changes still need definition.
- Intended: productivity edits become effective for all players without a deployment or restart, including offline accrual across the change boundary.
- Unresolved: existing building/training queues, recruitment cooldowns, travel already in progress, and existing leaders' stats when growth formulas change.
- Resource values, multipliers, timings, progression tables, and probabilities must be validated; do not expose arbitrary server code execution as configuration.

Not every mechanic is safely hot-editable. Changes to world structure or the fixed four-resource model should not be represented as harmless numeric balance edits.

## 10. Verification targets

Keep tests focused on observable contracts:

- No double spending or duplicate dispatch when requests race or retry.
- Offline production respects caps and crosses rate-change times correctly.
- Capture removes land resources but preserves player money.
- Five-slot attacks preserve ordering and discard excess damage rather than spilling it.
- Counter damage, food use, Speed order, movement, and reinforcement boundaries follow the selected rules.
- Old and new battles use the correct configuration versions.
- Mandatory group orders prevent conflicts; excluded armies and reasons appear to commanders.
- Country extinction, starter assistance, daily rewards, and season results occur once.
- Unauthorized users cannot receive private economy data.
- Multiple browser sessions agree on the battle state, including after reconnecting.
- Inspect rendered map, land, stacked-army, battle, and bilingual UI states; structural tests alone do not verify their appearance.

## 11. Initial hosting plan

Confirmed: host on the owner's Windows computer, with repositories under `D:\`, and allow players to connect over the internet using a **free temporary address first**. Do not require a paid domain for initial testing.

- Use a Cloudflare Quick Tunnel as the initial tunnel option, subject to checking its current limits and WebSocket behaviour during setup. Its temporary address may change when the tunnel restarts; it is for testing, not a production availability guarantee.
- Expose the game UI, HTTP API, and secure WebSocket endpoint through one public origin. Keep PostgreSQL and management/debug endpoints private; a tunnel does not replace application authentication or authorization.
- Docker Desktop is optional and is not installed on the owner's computer. Direct Windows installation of Java, PostgreSQL, and the tunnel client is the proposed alternative, not a completed setup.
- Keep database files persistent, provide backups, and arrange service startup. The computer must stay powered on, awake, and online for continuous simulation and public access.
- Verify HTTP access and live battle connections from outside the home network before sharing the actual generated address. Do not invent an address or describe an orb preview as hosting on the owner's computer.
- The economy alpha now runs in a Linux orb, with PowerShell startup helpers and a [Windows guide](windows-hosting.md). No Windows runner is connected. Cloning to `D:\`, installing prerequisites, and opening the actual Windows tunnel remain the owner's setup steps; battle connections cannot be verified until battles exist.
