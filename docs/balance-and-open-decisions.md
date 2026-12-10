# Balance and open decisions

Status: working design checklist as of 2026-10-10. Nothing marked TBD or proposed is an approved game rule. See the [game specification](game-specification.md) for confirmed requirements.

## 1. Confirmed constants and reference values

| Setting | Agreed value or status |
| --- | --- |
| Resources | Wood, iron, food, money; no bricks |
| Season duration | Maximum 30 days |
| New world | 150 cities, 4 countries, 4 initial cities per country |
| Season population target | Approximately 1,000 players, potentially 99% AI |
| City productivity distribution | 102 circles at 100%; 32 triangles at 150%; 16 squares at 300%; each starting region has 8 triangles and 4 squares; initial neighbours are circles and cross-region roads are guarded by triangles |
| Initial city productivity | 100% |
| Land ownership cap | 15 per player |
| Land dimensions | 4 columns × 5 rows (20 plots), one building per cell |
| Recruited leader cap | 20 per player |
| Leader rarity tiers | S, A, B, C, D, E |
| Army formation | 5 slots, one type per army, one tier per slot |
| Soldier tiers | 4 per troop type |
| Attack baseline | Attack 50 → 100% damage multiplier |
| Capacity baseline | Leadership 50 → 1,000 soldiers |
| Infantry movement/range | 3/1 cells |
| Cavalry movement/range | 6/1 cells |
| Archer movement/range | 3/2 cells |
| Counter bonus | +50% damage |
| Battle grid | 20×20 |
| Battle round cap | 100; surviving defenders win at the limit |
| Typical battle expectation | Around 15 rounds, not a guaranteed duration |
| Attack animation | Approximately 2 seconds per occupied slot |
| Movement animation | 2 cells per second |
| Food-depleted focus example | 1 second per army, not per soldier or slot |
| Inter-round gap | Approximately 10 seconds, once per round |

## 2. Configuration tables to design

These are proposed data categories, not a committed database schema. Initial values remain TBD unless present above.

| Category | Editable values to settle |
| --- | --- |
| Buildings | Type, production, level scaling, costs, build/upgrade time, prerequisites, demolition/refund rules |
| Warehouses | Initial capacity, capacity per level, shared versus per-resource limits |
| Soldiers | Costs and training time per type/tier, attack, defence, health, travel speed, food per attacking soldier |
| Combat | Base damage formula, integer rounding, counter multiplier, movement/range, timing |
| Leader recruitment | Money costs, cooldown duration/scope, rarity probabilities, initial stat ranges |
| Leader growth | Individual growth profiles, experience thresholds, level caps, stat limits |
| Player progression | Experience thresholds, level caps, daily money rewards |
| Group progression | Kill/experience thresholds, membership limits, level caps |
| Neutral cities | Initial garrison composition, tier distribution, leader abilities, replacement rules |
| Recovery | Starter land/buildings/resources and repeat-assistance safeguards |
| AI | Decision intervals, strategic priorities, assignment policy, recruitment/training choices |
| World generation | City counts, route constraints, starting separation, productive-city fairness |

Do not confuse an animation duration with travel speed or a soldier's movement allowance.

## 3. Combat decisions required before simulation implementation

- **Damage:** Choose how attack, defence, health, soldier count, troop tier, counters, and leader multipliers combine. Define minimum damage and rounding. Keep the agreed no-spill rule when a defending slot is eliminated.
- **Target selection:** Define nearest-enemy distance, tie-breaking, whether all five attacks retain a target, and retargeting after an army is destroyed.
- **Movement and range:** Diagonal movement is prohibited, but attack-distance measurement, occupied-enemy-cell blocking, obstacles, and path ties still need rules.
- **Speed ties:** Choose deterministic ordering for equal-Speed leaders.
- **Food shortage:** Define the amount per soldier and what happens when there is enough food for only part of a slot's attack. Decide whether battle resupply is possible.
- **Depleted-army timing:** Clarify whether walking-to-edge time replaces or adds to the one-second focus, and how movement overlaps the normal attack timeline.
- **Empty participants:** Define the result when there are no armies on either side, all defenders disappear at a round boundary, or a city has no garrison when attacked.
- **Boundary ordering:** Specify reinforcement admission versus victory evaluation versus the end of round 100. No-food armies still count as participants and do not cause an early outcome merely because they cannot attack.
- **Route gates:** Map multiple routes to the battlefield perimeter and specify spawn behaviour for crowded gates and the centre.
- **Battle interruption:** Choose restart/outage timing behaviour without allowing duplicate damage or rewards.

## 4. Economy, travel, and recovery decisions

- Does a city multiplier apply to money production as well as wood, iron, and food?
- Can players own more than one land in the same city? Are there per-city land limits or establishment costs?
- How do resources move between lands, if at all? Which land supplies army food and training costs?
- Where do stationary soldiers and returned/disbanded food reside when a city has several lands or no land owned by that player? What happens if the destination warehouse is full?
- Do ordinary city captures destroy ungarrisoned soldiers, training queues, and construction queues? The confirmed rule explicitly destroys lands and their stored resources.
- Define warehouse caps precisely, production overflow, initial capacity, and what happens on capacity reductions.
- Define building/training concurrency, queue costs, cancellation/refunds, and higher-tier prerequisites.
- Choose inter-city travel times, legal transit through neutral/enemy cities, distance metrics, and handling of ownership changes en route.
- Define partial-route return travel and the meaning of nearest friendly city when routes are blocked.
- Choose the daily money reward timezone and handling of several missed days or a level change during a day.
- Specify automatic starter-land placement, repeat-assistance limits, and how humans without a country interact with the game while choosing their new country.
- Settle cross-season persistence independently from within-season recovery.

## 5. Progression, groups, AI, and visibility decisions

- **Kill credit:** Progress goes to leader, player, and group. Confirm whether higher-tier kills are worth more and whether neutral kills use the same weighting.
- **Leader recruitment:** Cooldown may be per player, per city, or per player/city pair. Choose costs, availability, dismissal rules, and duplicate leader policy.
- **Leader growth:** Choose whether growth is fixed on recruitment or sampled on level-up, and what live growth-table changes do to existing leaders.
- **Group roles:** Define creation, commander appointment, membership permissions, removal, leaving, and succession. Orders are already mandatory once validly issued.
- **Order conflicts:** Define priority between commanders, edits/cancellation after scheduling, membership changes, and what happens when the target changes ownership. Do not add voluntary battlefield retreat through order cancellation.
- **Visibility:** Battle troop counts are public and productivity is private. Decide visibility of marches, reserves, leader abilities, and neutral garrisons before combat.
- **AI:** Game-controlled AI may create groups and command human and AI members. Choose their group-creation and command strategies, autonomous priorities without orders, and assignment between surviving countries. AI must obey the same rules and visibility as humans.

## 6. Live configuration boundaries

| Change | Decision |
| --- | --- |
| Combat rules | Confirmed: new battles only; existing battles keep their starting version |
| Productivity | Intended to take effect immediately; proposed accounting uses old rates before publication and new rates afterward |
| Building/training costs and durations | TBD for existing queues versus new requests |
| Recruitment cooldowns and costs | TBD for cooldowns already running |
| Travel speed | TBD for marches already in progress |
| Leader growth and capacity | TBD for existing leaders, deployed armies, and reinforcements |
| Storage capacity | TBD when current balances exceed a reduced cap |
| World structure | Proposed: next season only; not an ordinary live numeric edit |

Immediate publication does not mean rewriting past earnings, completed attacks, or historical results.

## 7. Platform decisions

- Browser first is confirmed; desktop-only launch versus mobile browser support is not.
- Traditional Chinese and English are confirmed; default locale and user preference selection are not.
- Initial hosting is confirmed: the owner's Windows computer, repositories under `D:\`, internet access, and a free temporary address rather than a purchased domain. See the [initial hosting plan](technical-architecture.md#11-initial-hosting-plan).
- Authentication, account recovery, administrator roles, hardware capacity, backup arrangements, and installation method remain undecided. Docker is optional; a temporary tunnel must be checked against the expected load before testing.
- Approximately 1,000 players per season is a population target, not a benchmark. Set simultaneous battles, armies per battle, spectators, and connected-user targets before load testing.

## 8. Proposed implementation stages

Implementation has been authorized. The first economy alpha covers the playable foundation plus recruitment and reserve training; see the [alpha API contract](api-contract.md) for reversible prototype defaults. The stages below retain the full final scope; unimplemented rules still need resolution before their milestone.

1. **Settle rules and contracts:** resolve combat, inventory, timing, and recovery ambiguities; choose initial balance values and API contracts.
2. **Playable foundation:** authentication, bilingual UI, connected world map, city inspection, 4×5 land, storage, and offline production.
3. **Recruitment and armies:** leader recruitment/growth, four soldier tiers, barracks, five-slot formations, food loading, and travel.
4. **Authoritative battles:** simulation, paced live spectators, reinforcements, capture, return journeys, and recovery.
5. **Coordination and seasons:** groups, mandatory timed orders, AI population, progression, extinction, and season results.
6. **Administration and validation:** configuration publication, auditability, recovery tests, multiplayer tests, visual inspection, and representative load tests. Add configuration versioning early enough that prior stages do not hard-code mutable balance.

Start simulation validation with small, deterministic scenarios before testing the 200-city/1,000-player reference world. Do not represent a visual prototype or mocked battle as a completed multiplayer implementation.
