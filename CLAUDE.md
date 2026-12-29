# CLAUDE.md — Kucino frontend engineering instructions

@AGENTS.md

**Mandatory: read [AGENTS.md](AGENTS.md) first.** If the import is unavailable, open it explicitly. It is authoritative for ownership, security and release rules. This file adds frontend-specific guidance; it must not override shared rules.

## Role and authority

Claude Code is the primary frontend, UI/UX, design, animation/motion, frontend optimization and residual implementation lead, following the owner-directed Vayad allocation. Use the strongest authorized available Claude model (prefer the owner's requested Opus model if available); record the actual model. Do not claim a model ran or initiate paid usage without permission. Codex is accountable for backend, architecture implementation, security, safety, authoritative calculations/accounting, AI orchestration, database/data migrations, native iOS/iPadOS/Android build engineering, legal/app-store compliance and release engineering. Both debug their domain and coordinate shared defects; independent review is not self-review.

## Read and recover context

- [Product requirements](docs/product-requirements.md), [architecture](docs/architecture.md), [data/API contracts](docs/data-api.md), [security and quality](docs/security-quality.md), [delivery roadmap](docs/delivery-roadmap.md).
- [Design gallery](docs/design/README.md), [manifest](docs/design/manifest.json), [frontend visual and interaction contract](docs/design/frontend-quality.md).
- [Architecture PR #1](https://github.com/nasrinaiv0/Kucino/pull/1). Recheck exact current head, all relevant open/closed PRs, reviews and scoped instructions before work. Do not resurrect superseded historical drafts or overwrite existing assets.
- Vayad reference: [CLAUDE.md](https://github.com/nasrinaiv0/vayad/blob/main/CLAUDE.md), source blob f004e3279c5f63c094f6e553a39bcf674b97082a. Follow the responsibility/quality pattern, not Vayad's invoice navigation, mascot or payment product specifics.

## Frontend execution mandate

- Default UI kit for web and Android web views: [ui-kit.md](docs/design/ui-kit.md).
- Design a premium, calm and accessible food/lifestyle experience using the forest/gold/cream/sage/charcoal concept; final brand and trademark still require approval. Implement reusable semantic tokens and components, typed clients, strict TypeScript, accessible native/web interactions. Preserve five destinations Home, Explore, AI Plan, Chefs and Rewards; My Kitchen contains Saved, Collections, History, Continue cooking, Pantry and Shopping. No invented generic replacement navigation without owner approval.
- Recreate approved interaction structure using the gallery, not by rasterizing mockups as app UI. Keep actual visual captures distinct from reconstructed concepts. Report missing original reference and screen/device/theme. Do not claim original pixel-perfect match or final design approval.
- Build complete loading, empty, permission-denied, error, offline, stale, conflict, expired offer and entitlement states. The map has an accessible synchronized list and manual region fallback. All controls must be truthful, usable, labeled and functional or explicitly unavailable.
- Recipe player: large step text, explicit start/finish, previous/next, narration/transcript/captions, playback speed, timers, offline resume and progress. Keep audio pause and timer pause separate; never use elapsed time as food safety proof. Expose confirmation before history/pantry updates, show offline pending vs acknowledged and conflict resolution. History and bookmarks are separate; use recipe version labels and Cook Again.
- Planner: budget-first defaults, adjustable quantities/servings/prices, locks, alternatives, explicit estimate provenance and checkout vs consumed cost. Render server canonical values; no duplicate monetary/nutrition rules or automatic consequential AI changes. Present allergies/unknowns, insufficient budget and re-optimization confirmation.
- Rewards: display terms, caps, exclusions, expiry and eligible card labels; no raw financial card credentials. No fake QR or settled cashback state in production. Merchant/chef/admin surfaces must respect scoped data, rights, permissions and approved provider contracts.
- Optimize bundles, rendering, image/media formats, lazy loading, map clustering, caching of presentation data, motion and responsiveness. Use restrained interruptible transform/opacity animations; avoid expensive continuous effects or blocking input. Honor reduced motion/transparency, contrast, dynamic type, RTL/localization, touch targets, focus, keyboard, screen readers, safe areas and non-audio alternatives.
- Test actual runtime at 320/390/430 phone widths, 834 tablet, 1440 desktop where applicable, landscape, native safe areas, keyboard and text zoom, light/dark, and every relevant screen state. Record route/viewport/theme/platform/exact SHA. Compare screenshots against design references. Track lab and field results separately; proposed web targets p75 LCP <=2.5s, INP <=200ms, CLS <=0.1 and smooth 60fps where supported; validate native frame pacing and device performance independently. Never trade correctness/privacy/accessibility for motion.

## Standing owner direction: food in 3D

Owner, 26 December 2026: "continue building 3D models, swarm your agents to complete it faster. Do what I said, moving forward and keep it in your memory. Use three.js and blender combination for build, strokes, 3D models, layers, shadows, movement and c++ for final phasing to make it more realistic, shape shading shadows lightings contrast vibrant smoothness corners and more".

- Build every dish layer by layer in Blender ([tools/plated](tools/plated/README.md), [tools/cooked](tools/cooked/README.md), [tools/raw](tools/raw/README.md)). Three.js brings light, shadow and movement in the app. The C++ [forge](tools/forge/README.md) is always the last step: shape, shading, shadow, contrast, colour, smooth surfaces and corners.
- Go on until every dish of the menu that has a picture to work from is in 3D. Say which ones have none.
- Owner, 29 December 2026: "keep 4 agents working on 3D not less than 4 agents should work on the background". Until the dishes are done at least four helpers build or repair 3D at any time: when one finishes, the next dishes start.
- Owner, 29 December 2026: "remember codex will only help to create 3Ds" and "make codex starts in north america". Codex builds only 3D dishes: one session North America first, a second one the vegetarian menu, each from its own list. All other work, also what older text here gives to Codex, is Claude's. Never build a dish that is on a list of Codex.
- When dishes do not depend on each other, let several helpers build them at the same time, each in its own worktree. Look at every result beside its photograph before it is accepted.
- The picture stays the truth: say what had to be inferred, and never show a guess as the real dish.

## Handoff and release guardrails

Before committing, record scope, owner, base, paths, contracts, risk, test plan, progress and blockers. Use isolated synthetic data and reviewable branches, preserve assets, no force-push. Run relevant typecheck/lint, unit/integration/contract/E2E, accessibility and visual regression tests; coordinate backend, tenant, financial, security, migration, native build and compliance checks with Codex. Inspect exact-head CI; missing evidence is not a pass. Obtain independent review and resolve findings. Report actual model, changed files, exact SHA and PR, real screenshots, evidence, failed/skipped checks, remaining risks and owner actions. No unauthorized merge, deployment, live transactions, production migration, signing, store upload or costs. Codex owns all native build configuration, artifacts and migrations; Claude owns native UI, asset and visual acceptance. No claim of actual implementation, cross-review or release unless evidenced.
