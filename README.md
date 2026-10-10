# web_game_ui

**Four Banners — economy alpha.** Browser UI for a seasonal, multiplayer country-war strategy game, built with React, TypeScript, Vite, and PixiJS. The companion [Java server](https://github.com/tmman-ops/web_game_server) owns all game rules and persists progress in PostgreSQL.

## Run the game

Follow the [Windows installation and hosting guide](docs/windows-hosting.md) to clone both repositories under `D:\`, create the database, build, and start the game. It includes a free temporary HTTPS address with Cloudflare Quick Tunnel; no Docker or paid domain is required.

Implemented: accounts and sessions, English/Traditional Chinese, a connected 200-city map, private 4×4 lands, offline resource production, warehouses, construction/upgrades, supply transfers, leader recruitment, and three soldier types across four training tiers.

**Not implemented yet:** army formations, marching, combat/spectating, conquest, groups/orders, game-controlled AI, kill progression, season resolution, or live balance publication. This is the first playable foundation, not the complete war game. Instant construction/training/transfers and startup-loaded balance values are temporary alpha choices.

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

Building runs TypeScript checks; tests cover balance-display helpers. Real database integration tests live in the server repository. Original procedural map and SVG art are included; external reference-game images are not redistributed.

## Design documents

- [Game specification](docs/game-specification.md): confirmed rules, player experience, and visual references.
- [Technical architecture](docs/technical-architecture.md): proposed React/PixiJS UI and Java server design.
- [Balance and open decisions](docs/balance-and-open-decisions.md): configurable values, unresolved mechanics, and suggested implementation stages.
- [Alpha API contract](docs/api-contract.md): implemented HTTP endpoints and prototype boundaries.
- [Windows hosting](docs/windows-hosting.md): installation, startup scripts, temporary internet access, and backups.

The full design documents capture the target discussed on 2026-10-10, not a claim that every feature exists. The alpha API contract describes this milestone. Confirmed requirements and proposed implementation choices are labelled separately.

The companion backend repository is [web_game_server](https://github.com/tmman-ops/web_game_server). These documents are the shared design reference for both repositories; backend rules should not be duplicated in a separate specification.
