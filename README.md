# Kucino

**Discover. Save. Plan. Cook.**

Kucino is a proposed food and lifestyle platform combining location-based discovery, verified offers and loyalty benefits, budget-first AI meal planning, chef-curated recipes, personal recipe libraries and guided cooking.

## Project status

The recipe experience is now a runnable, isolated engineering evaluation. It includes nine attributed recipes, interactive 3D models, English, Filipino and Italian text, bookmarks, a cooking guide, timers and local recovery. The wider platform remains a proposal. No production service, payments, personal accounts, store release or live pricing.

## Run the recipe experience

Use Node 24.22 or later within major 24, npm and a browser with WebGL 2. Without WebGL the recipe and its instructions remain available.

```sh
npm ci --ignore-scripts
npm run dev
```

Open [Chicken Adobo](http://127.0.0.1:4173/#/recipe/adobo) on the same machine. The first build validates and compresses the GLBs. Drag or use arrow keys to rotate, pinch or use + and − to zoom, tap or press Enter to see the ingredients and use Home to reset. Use the arrow buttons for more groups. Select a row to focus it in the viewer. When a source gives no yield, adjust batches instead of inferred servings. Keep this local demo on loopback and use synthetic data only.

Dish pictures come from the owner's picture library ([how to add more](content/menu/README.md)). A dish without one shows its 3D model. A dish without a recipe is listed as coming soon.

To add or change single photos, run `npm run console` and open the link it prints. It runs on your computer only. Press **Update app** when you are done, then commit `content/photos`.

`npm run host` prepares the web copy for Vercel, which runs it on every push. A merge to `main` publishes it.

Chef profiles are in `content/chefs/chefs.json`. Their portraits are listed in `tools/photos/chefs.json` and downloaded with `python3 -I tools/photos/fetch.py`. A chef without a portrait is not shown.

See [the handoff for coding agents](docs/engineering/CONTINUE.md), [change record](docs/engineering/change-log.md), [browser evidence](docs/evidence/b9d5afe/README.md), [recipe credits](content/recipes/README.md) and [market gates](docs/engineering/worldwide.md). `npm run handoff` writes a local inventory. `npm run review` collects fresh engineering checks, including browser and native host tests when dependencies are available. It flags missing tools and cannot approve a release.

## Engineering specifications

| Document | Purpose |
| --- | --- |
| [Product requirements](docs/product-requirements.md) | User journeys, screens, business rules and acceptance criteria |
| [System architecture](docs/architecture.md) | Components, boundaries, AI and calculation engines, offline behavior and infrastructure |
| [Data model and API contracts](docs/data-api.md) | Domain entities, invariants, API surface, state machines and events |
| [Security, reliability and testing](docs/security-quality.md) | Privacy, food safety, abuse prevention, operational targets and verification |
| [Delivery roadmap](docs/delivery-roadmap.md) | Prioritized implementation backlog, dependencies and release gates |

These documents propose a Philippines-first pilot with localization and international expansion built into the design. All numeric targets, technology candidates, commercial terms and provider choices are proposals subject to validation. The name Kucino is the working product name; legal clearance remains open.

## Core principles

- AI proposes; deterministic software calculates; authoritative sources verify.
- A recipe view or bookmark is not a completed cooking event.
- Keep original chef recipes distinct from personal adaptations.
- Protect personal location, dietary information and reward ledgers by design.
- Show provenance, uncertainty and freshness for prices, nutrition, offers and content.
- Build a modular monolith first; split services only when measured needs warrant it.
- No production integration until its contractual, regulatory and security gates are met.

## Design references and coding-agent responsibilities

- [Design illustration gallery](docs/design/README.md): 30 SVG reconstructions of the conversation's concept illustrations, including current and historical architecture and UI concepts.
- [Design manifest](docs/design/manifest.json) and [local interactive reference demo](docs/design/interactive-demo.html).
- [AGENTS.md](AGENTS.md): mandatory shared responsibility charter following Vayad; Codex owns authoritative engineering and builds, Claude owns frontend/user-facing implementation and residual scope.
- [CLAUDE.md](CLAUDE.md): Claude frontend execution mandate; read AGENTS.md first.
- [Frontend visual contract](docs/design/frontend-quality.md) and [agent handoff template](docs/engineering/agent-handoff.md).

The original illustrations are reconstructed concepts. [Runtime captures](docs/evidence/b9d5afe/README.md) and the [active handoff](docs/engineering/CONTINUE.md) track the implemented experience. The owner assigned this entire feature to Codex under the charter’s reassignment rule. Production deployment, signing and merge require separate authorization.
