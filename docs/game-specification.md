# Game specification

Status: agreed target product rules as of 2026-10-10. The economy alpha implements a subset; see the [README](../README.md) and [alpha API contract](api-contract.md) for current scope and temporary defaults.

This document records the owner's decisions. Explicitly labelled proposals and unresolved details are not approved rules. See [balance and open decisions](balance-and-open-decisions.md) before implementing an unspecified mechanic, and [technical architecture](technical-architecture.md) for the proposed implementation.

## 1. Game and terminology

A browser-first, seasonal strategy game in which players develop land, recruit leaders, train soldiers, and cooperate within countries to conquer connected cities. The UI supports Traditional Chinese and English.

- **Country:** a faction that owns cities and contains players and groups.
- **Group:** an organization of players within one country.
- **Group commander:** a player authorized to issue orders to group members' armies; distinct from a troop leader.
- **Troop leader:** a recruitable character with Attack, Speed, and Leadership abilities.
- **Army:** soldiers of one troop type assigned to one troop leader, arranged in up to five occupied slots.
- **Slot:** soldiers of one troop tier within an army. Slots are not separate battlefield armies.
- **Land:** one player's 4×5 (4 columns × 5 rows) building area in a city.
- **Round:** a battle cycle in which armies take their turns, followed by a shared inter-round gap.

The target is approximately 1,000 players per season, potentially 99% AI-controlled. This is not a confirmed simultaneous-connection target.

## 2. World and seasons

- Cities and their connecting routes form a randomly generated map. The UI displays both cities and routes.
- Worlds contain 150 cities and four countries located near four corners, each with four initial cities. The first map expansion adds 50 neutral cities to existing worlds exactly once, preserving existing cities, ownership, lands and roads, and adding alternate connections.
- Remaining cities start neutral with 10 regular armies plus 1 command army. Circle cities total 2,000 soldiers (10 × 150 tier 1 + 500 tier 2); triangles total 6,000 (10 × 500 tier 2 + 1,000 tier 3); squares total 15,000 (10 × 1,250 tier 3 + 2,500 tier 4). Every army has five equal slots.
- Clicking a city opens an illustrated inner-city hub. City outside opens the deployment/live-battle screen; My land opens the player's land in that city or its establishment options. Decorative buildings in the hub do not change the player's actual buildings.
- A season ends when one country owns every city, or after 30 days, whichever happens first.
- At the time limit, the country with the most cities wins. Countries tied for the highest city count win together.
- A country is destroyed immediately when it owns no cities. Its players must join a surviving country; humans choose, while AI is assigned automatically.
- Cross-season persistence and reset rules have not been specified.

### City productivity

| Share of all cities | Productivity multiplier |
| --- | --- |
| 102 of 150 | 100% |
| 32 of 150 | 150% |
| 16 of 150 | 300% |

All initial cities and their directly connected neighbours are circles. Each geographic starting region has exactly 8 triangles and 4 squares, regardless of later conquest and ownership. Cross-region roads connect triangle forts; new maps select up to two corridors per region pair, while existing maps retain their roads. Other triangles and squares are shuffled by world seed; squares stay at least 350 map units from starting cities. Existing city positions and ownership are retained when applying this layout.

The current generator targets 150 cities; distributions for other map sizes remain unspecified.

## 3. Land, resources, and buildings

- A player may own at most 15 lands, including lands in different friendly cities.
- Each land has 20 cells (4 columns × 5 rows), with at most one building per cell.
- Enemy capture destroys the player's land in that city, including its stored land resources.
- Production is private per player and continues while the player is offline. Other players cannot view that player's productivity.

There are exactly **four resources**. Bricks were explicitly removed.

| Resource | Ownership and storage | Established use |
| --- | --- | --- |
| Wood | Per land; warehouse-limited | Building/training costs to be balanced |
| Iron | Per land; warehouse-limited | Building/training costs to be balanced |
| Food | Per land; warehouse-limited, except food carried by an army | Army attacks; other costs to be balanced |
| Money | Player-wide; no storage cap or warehouse requirement | Constructing buildings and recruiting leaders |

- Resource-producing buildings increase productivity; money has its own production building.
- Warehouses increase the storage limits of wood, iron, and food.
- Barracks (maximum level 10) speed up training: time = count × seconds per soldier × tier factor ÷ barracks level. Tiers 2–4 must first be researched per land at a Technology academy (any order); tiers 3–4 also need the barracks at level 10. Higher tiers cost more resources.
- Player levels grant daily money automatically, including while offline.
- Player-wide money survives land loss and country changes.
- Exact building catalogues, upgrade costs, queues, transfer rules, and the daily reward boundary are not yet chosen.

### Land appearance

Use the supplied land screenshot as a visual reference: an isometric arrangement on grass, distinct building sprites, visible building levels, and a highlighted selected building. Each land has **20 cells**, arranged in four columns and five rows.

Use original or appropriately licensed art. Wood, iron, and food displays refer to the selected land; money is displayed as a separate player-wide balance. The exact layout remains a design proposal, not an approved mockup.

## 4. Soldiers and army composition

There are three troop types, each with four tiers. Every type/tier combination needs distinguishable imagery, resource costs, and abilities.

Approved visual direction: original Japanese-cartoon-inspired chibi characters, following the approved twelve-soldier concept in the [design discussion](https://ampcode.com/threads/T-01a12389-ee30-774f-bead-168d99e89d6b). Soldier colours identify their country, not their troop type: infantry, cavalry, and archers from the same country share its identifying colour, including during attack animations. This supersedes the concept sheet's red infantry, blue cavalry, and green archers. Weapons and mounts distinguish troop types; equipment becomes more elaborate across the four tiers. The UI now uses transparent cutouts from the supplied illustration, with separate cloth masks for country colouring, in barracks, city formations, and the combat sandbox. Sandbox attacks animate those cutouts; authoritative live battles remain unimplemented.

Proposed application: use country colours on cloth, capes, shield markings, and horse coverings while retaining natural skin, hair, horse, and metal colours. Pair colour with a country emblem or label so colour alone is not required to identify allegiance. Neutral-army styling remains to be chosen.

| Type | Battlefield movement per turn | Attack range | Counters |
| --- | --- | --- | --- |
| Infantry | 3 cells | 1 cell | Archers |
| Cavalry | 6 cells | 1 cell | Infantry |
| Archers | 3 cells | 2 cells | Cavalry |

A counter matchup causes 50% additional damage. Base damage, defence, health, and tier scaling remain unspecified.

- One army contains only one troop type, but may mix tiers across its five slots.
- Each occupied slot contains one tier. Players choose the soldier distribution.
- Example: 1,000 soldiers may be distributed as 1, 1, 500, 200, and 298.
- Slots attack in order. Incoming damage reaches the front surviving slot; excess damage does not carry into the next slot.
- Empty slots disappear and receive no further attack turn or animation. An army with no occupied slots leaves the battlefield.
- Soldiers have inter-city travel time based on troop type. Troop leaders do not have independent travel time.

## 5. Troop leaders and progression

- Each player may hold at most 20 troop leaders.
- Leaders are recruited from cities, cost money, and have a recruitment cooldown. The cooldown's scope is not yet specified.
- Leader rarity tiers are S, A, B, C, D, and E. S is strongest and rarest.
- Individual leaders differ in initial abilities and growth rates.
- Levels automatically increase all three abilities; players do not allocate points manually.

| Ability | Rule |
| --- | --- |
| Attack | Army attack multiplier = Attack / 50; 50 gives 100%, 60 gives 120% |
| Speed | Determines battle action order, highest first; does not determine travel speed or movement distance |
| Leadership | Soldier capacity = floor(1,000 × Leadership / 50); 50 permits 1,000, 100 permits 2,000 |

- Kills award progression to the attacking troop leader, its owning player, and that player's group.
- Troop leaders do not die when their armies are destroyed.
- One leader commands at most one army at a time.
- An army may be disbanded only while stationed in a friendly city, outside combat and travel.
- Disbanding leaves surviving soldiers and unused food at that city and releases the leader immediately. Exact inventory placement within the city remains open.
- The same leader may then form an army in another city using soldiers already present there. Soldiers are not teleported.

## 6. Battle participation and battlefield

- Hostile armies meeting in a city start an automatic battle, including battles against neutral defenders.
- The battlefield is a 20×20 grid, with the city marker at its centre.
- Route gates appear near the battlefield boundary/corners according to connected cities. Attackers enter through the gate corresponding to their arrival route; defenders enter from the centre.
- Friendly armies may overlap on a cell.
- Armies move and attack automatically. An army can move and attack during the same turn. Diagonal movement is not allowed.
- Automatic targeting approaches and attacks the nearest enemy; tie-breaking and distance/range conventions need specification.
- The city owner is the defending side; the first hostile country to arrive becomes the attacking side.
- Only those two sides may participate. A third country's arriving armies are rejected and return to their origin, or the nearest friendly city if their origin was captured.
- Reinforcements for participating sides enter at the start of the next round.
- There is no voluntary retreat.
- Everyone, including enemies, may spectate battles and see troop counts by opening the city.

## 7. Battle sequence, food, and timing

1. Admit eligible reinforcements at the round boundary.
2. Armies act in descending leader Speed order. Equal-speed ordering is unresolved.
3. An army moves as needed and resolves all surviving slots' attacks in slot order before the next leader acts.
4. Defending means receiving damage, with no immediate retaliatory attack. Defenders still receive their own normal turns.
5. The next round follows a shared gap of approximately 10 seconds.

### Food

- Carried food is deducted from the player's land stock when dispatching; the exact source land must be defined.
- Each attack consumes 0.01 food per attacking soldier (100 times less than the previous 1.0). Five slots totalling 500 soldiers consume 5 food if all five attack. Training costs are unchanged. New simulator scenarios use the same default; custom simulator settings remain editable.
- Food-depleted armies walk toward the nearest edge without attacking, then remain stationary and vulnerable.
- Food depletion by itself never ends a battle. Reinforcements may still join.
- The food-depleted-army timing example is one second of focus per army, then the shared round gap: 60 such armies take approximately 70 seconds per round, excluding any additional movement animation. Clarify movement/focus overlap before implementation.

### Presentation and outcomes

- Each occupied slot attack has approximately a two-second animation.
- Confirmed: the chibi soldiers themselves animate while attacking, rather than showing only a static image or changing troop counts. Each attack shows the acting slot's troop type and tier.
- The sandbox attack viewer puts the receiving army on the left and the acting army on the right, with five slot positions and the leader's name, attack, speed, and leadership above each side. It advances through individual strikes; destroyed slots disappear before the next strike. Unoccupied positions are placeholders, not attacking slots.
- The defender's visible slots run **5–4–3–2–1** from left to right, opposite the attacker's **1–2–3–4–5**. This mirrors presentation only; logical slot 1 still receives damage first.
- Battlefield icons show five slot counts beneath them. Movement highlights the acting army, names it, shows its route, and dims the others.
- Implemented cutout choreography separates weapon arms from the supplied illustration: infantry swing bladed polearms, cavalry lower/thrust lances, and archers draw/release their bow or crossbow with an arrow projectile. Wind-up, impact, and recovery fit within the existing per-slot animation interval. Weapon animation honours pause, playback speed, and reduced motion. A visual lunge does not grant extra battlefield movement or range, and a target's hit reaction is not a retaliatory attack.
- The same sandbox also has an independent static build and port, requiring no game server, database, or login. Each browser runs its own temporary simulation; it is not a separate multiplayer battle service.
- Movement is displayed at two cells per second; this is animation speed, not a change to the movement allowance.
- Ordinary battles are expected to finish around 15 rounds; this is an expectation, not a forced cutoff.
- Every battle has a maximum of 100 rounds. Defenders win if the attacker has not won by then.
- Victory is by defeating all opposing armies. Winning attackers capture the city.
- After the round limit, surviving attackers return to the nearest friendly city.
- If no friendly cities remain, country destruction and recovery take precedence over returning to a city.
- Combat balance configuration is fixed for a battle at its start; later changes apply to new battles.

## 8. Groups, orders, and AI

- Groups are restricted to one country and may include human and AI players.
- Group levels increase membership limits based on troop kills.
- Alliances are the player groups. Commanders publish objectives for their members, not every army belonging to their country.
- Orders are advisory. AI members weigh readiness, food, travel and visible opposing strength, then accept, partially contribute or decline with a reason. Human armies remain manually controlled.
- The order channel supports ASSEMBLE, ATTACK and DEFEND with a target city, arrival deadline and priority from 1 to 5. Publishing replaces the active objective; existing travel cannot be recalled.
- Assembly orders specify a city and deadline.
- Coordinated attacks must arrive together so the selected armies enter the same battle round; departure times must account for travel speeds.
- Armies unable to meet the departure time are excluded rather than delaying the entire attack.
- Commanders need statistics for the troops they can control. Proposed fields include location, counts by type/tier, carried food, arrival estimates, scheduling state, and exclusion reasons.
- AI players are controlled by the game server itself, without a human operator or browser session. They autonomously develop land, recruit leaders, train and form armies, and choose attacks or defence when not following group orders.
- AI players may create alliances and serve as commanders, with the same advisory authority as human commanders. They prioritize threatened friendly cities, then reachable neutral cities.
- AI obeys the same resource, recruitment, movement, and information rules as humans, with no hidden bonuses.
- Rules run in the game server without paid inference. Strategic selection runs every 30 minutes; readiness reviews and movement scheduling run more frequently. Objectives, responses and assignments persist in PostgreSQL.
- Initial tuning: 20 members, +10 capacity per 1,000 alliance kills, capped at 100. Eligible armies need at least 500 soldiers and food for three attacks. Attack estimates require 1.15× neutral strength or 1.6× enemy-country strength, with an additional safety margin for incoming hostiles. These are provisional balance values, not immutable game rules.
- DEFEND sends reinforcements to a friendly city; it does not promise a permanent minimum garrison or automated resupply. Completed movements leave armies stationed at their destination.

## 9. Loss, rebuilding, and country changes

- Losing every land triggers rebuilding assistance; losing just one land does not.
- A rebuilding player receives one starter land and a configurable starter resource package, with safeguards against repeatedly claiming assistance.
- Rebuild in a friendly initial city, or another remaining friendly city if the initial cities were lost.
- Players retain their level, recruited leaders, leader levels/abilities, and player-wide money during rebuilding and country changes.
- Destroyed lands and their stored resources are lost.
- When a country is destroyed, its remaining soldiers are removed and its players must join a surviving country.
- Human players choose the new country; AI is assigned automatically.
- Players leave their old group when changing country.
- These are within-season recovery rules, not promises about persistence into a new season.

## 10. References

- [Original game announcement and battle screenshot](https://gnn.gamer.com.tw/detail.php?sn=43718)
- [Original world-map screenshots](https://kn.gamme.com.tw/201101184650.html)
- User-supplied land screenshot in the [design discussion](https://ampcode.com/threads/T-01a12389-ee30-774f-bead-168d99e89d6b).

The references establish visual direction, not rules to copy where this specification differs. Private attachment URLs and third-party image files are not bundled in this repository.
