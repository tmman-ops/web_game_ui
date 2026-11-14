# web_game_ui

**Four Banners — economy alpha.** Browser UI for a seasonal, multiplayer country-war strategy game, built with React, TypeScript, Vite, and PixiJS. The companion [Java server](https://github.com/tmman-ops/web_game_server) owns all game rules and persists progress in PostgreSQL.

## Run the game

Follow the [Windows installation and hosting guide](docs/windows-hosting.md) to clone both repositories under `D:\`, create the database, build, and start the game. It includes a free temporary HTTPS address with Cloudflare Quick Tunnel; no Docker or paid domain is required.

Implemented: accounts with country choice, English/Traditional Chinese, a connected 200-city map, private 4-column × 5-row (20-plot) lands, offline production, timed concurrent construction, training queues, per-land soldier-tier research, paid timed supply transfers, recruitment, persistent city deployments, friendly marching, an admin balance editor, and an isolated animated combat sandbox.

Live battles now run on the Java server: hostile arrivals trigger combat, survivors and food are checkpointed, and the final transaction updates ownership, destroyed lands and player kill counts. The city viewer observes that battle and can be closed without stopping it. The sandbox uses the same Java rules engine but never changes real troops, resources, or ownership. Groups/orders, level progression and season resolution remain separate unfinished features.

## Standalone combat simulator

Run the simulator on a separate port from the main application. Start the Java backend first; the simulator proxies `/api` to port 8080 (override with `API_TARGET`). No game account is required. From this repository:

```sh
npm ci
npm run build:simulator
npm run start:simulator
```

On your computer, open **http://127.0.0.1:4174**. The main game can continue on port 8080. For another simulator port, use `npm run start:simulator -- --port 4180`. The standalone build is in `dist-simulator/`; building it never overwrites the main UI's `dist/`. Stop it with Ctrl+C. Reloading discards mock armies and results.

For development, `npm run dev:simulator` serves it on port 5174 with hot reload. For a temporary internet address, follow the [separate simulator tunnel instructions](docs/windows-hosting.md#standalone-simulator-on-a-separate-port). Do not expose the development server.

Use **Neutral city 100% / 150% / 400%** to replace the deployment with ten defending armies (6 normal, 3 elite, 1 command) and one attacker. These repeatable testing fixtures have 1,500 / 2,250 / 6,000 defenders; they do not change the live world's 100% / 150% / 300% balance. **Add Infantry / Cavalry / Archers** adds 1,000 tier-2 soldiers in five equal slots. Change the **Player** field before adding armies to test several players' results.

After playback ends, the result popup shows country and player totals for committed soldiers, survivors, losses, kills and food spent, including admitted reinforcements but excluding those still waiting. Close/Escape dismisses it; **Battle results** reopens it. The grid hides names and slot bars; detailed leader/slot information remains in the attack viewer and army panel. Body and weapon animations share each strike's timing; no prerecorded videos are used.

## UI development

Use Node.js 24 LTS and a running Java backend on port 8080:

```sh
npm ci
npm run dev
```

Vite proxies `/api` to the local backend. For a single-origin deployment, `npm run build` creates `dist`; point the server's `GAME_UI_PATH` at that directory. Never expose the Vite development server as the public game server.

```sh
npm run build
npm test
```

Building runs TypeScript checks; tests cover balance displays, jobs, and sandbox combat rules. Real database integration tests live in the server repository. Original procedural map and SVG art are included; external reference-game images are not redistributed.

## Design documents

- [Game specification](docs/game-specification.md): confirmed rules, player experience, and visual references.
- [Technical architecture](docs/technical-architecture.md): proposed React/PixiJS UI and Java server design.
- [Balance and open decisions](docs/balance-and-open-decisions.md): configurable values, unresolved mechanics, and suggested implementation stages.
- [Alpha API contract](docs/api-contract.md): implemented HTTP endpoints and prototype boundaries.
- [Persistence and sequence diagrams](docs/data-and-flows.md): current PostgreSQL schema, shutdown behavior, login, timed jobs, and mock combat.
- [Windows hosting](docs/windows-hosting.md): installation, startup scripts, temporary internet access, and backups.

The full design documents capture the target discussed on 2026-10-10, not a claim that every feature exists. The alpha API contract describes this milestone. Confirmed requirements and proposed implementation choices are labelled separately.

The companion backend repository is [web_game_server](https://github.com/tmman-ops/web_game_server). These documents are the shared design reference for both repositories; backend rules should not be duplicated in a separate specification.
