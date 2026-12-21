# System architecture and engineering decisions

Status: proposed; validate vendors and versions during implementation. No integration is configured.

## 1. Logical topology

```mermaid
flowchart TD
  M[Consumer mobile] --> G[Versioned API]
  W[Merchant / Chef / Admin web] --> G
  G --> A[Identity and access]
  G --> C[Modular domain core]
  C --> D[(PostgreSQL / spatial index)]
  C --> O[Transactional outbox]
  O --> J[Queue workers]
  J --> X[Provider adapters]
  C --> I[AI orchestrator]
  I --> T[Authorized read/draft tools]
  T --> C
  J --> S[Object storage / notification delivery]
  M --> L[Local cache and cook session store]
  X --> P[Places / prices / nutrition / AI / partners]
```

Trust boundary: clients are untrusted, API verifies auth/ownership; models and retrieved content are untrusted, adapters only expose validated data, partner events are signed and replay-safe. Private media accessed via short-lived scoped URLs; public media only if licensed. No service-role secrets or privileged provider keys in client bundles. Optional direct map tiles use appropriately restricted keys and attribution.

## 2. Architecture decisions

ADR-01: modular monolith with explicit domain packages and transactional relational database; avoid distributed transaction and operational overhead. Extract independently only when load, failure isolation or regulatory boundaries justify it.

ADR-02: TypeScript consumer mobile app (React Native/Expo candidate), web portals (Next.js candidate), API (NestJS candidate), PostgreSQL + spatial extension; optional Redis/queue when needed, object storage, managed identity, telemetry, deployment via containers/managed platforms. Validate compatibility, native timers/notifications/audio, accessibility, costs and provider terms via spikes. Do not lock to a provider without ADR approval. Use exact decimal libraries for quantities and integer minor units for money, never binary floating point for ledger amounts. Python/OR-Tools worker is an optional later optimization engine, not required for MVP.

ADR-03: source-of-truth domain services, not the language model. AI generates intents and structured drafts; deterministic engines own totals, quantities, nutrition, reward eligibility, stock and history. Prefer retrieval of licensed, validated recipes over ungrounded generation. Treat external text, including chef/merchant data, as data not instructions.

ADR-04: local-first cooking session and shopping drafts; server authoritative for account, entitlement, recipe versions, rewards, pantry stock and confirmed history. No offline money/offer redemption. Reconciliation explicit for competing changes; do not use last-write-wins for completion, inventory or ledger.

ADR-05: stable recipe IDs with immutable published versions; immutable session snapshots reference exact recipe/version and personal adaptations; allowed cached content governed by rights and takedown policy.

ADR-06: no regulated wallet or direct payment processing until partner agreements, threat model, legal review, reconciliation and settlement controls are approved.

Proposed monorepo layout (create in implementation PRs, not this documentation PR):

```
apps/mobile
apps/web-merchant
apps/web-chef
apps/web-admin
apps/api
apps/worker
packages/domain
packages/contracts
packages/calculation
packages/ui
packages/provider-adapters
packages/observability
db/migrations
tests/{unit,integration,contract,e2e,fixtures}
infra/
docs/
```

Keep dependency direction UI -> typed contracts -> API application -> domain -> repository/adapter interfaces. Domain has no mobile, HTTP or vendor imports. Compose implementations at runtime; enforce boundaries via lint rules. Shared UI tokens not platform-specific business state.

[ADR-07 · Interactive recipe feasibility](engineering/ADR-07.md) selects Three.js WebGL 2, an on-demand stage, shared browser UI and restricted UIKit and Android hosts for the isolated evaluation. A local typed API computes quantities, gates published editions and assets, and commits explicit cooking actions to disposable SQLite. [Scene schema 1](engineering/recipe-scenes.md) binds the exact edition to original GLBs and stills. Native stack, distribution and production storage decisions remain open.

## 3. Module ownership

| Module | Owns | Integration boundary |
| --- | --- | --- |
| Identity/households | profile, preferences, consent, roles/invites | authorization context; no card secrets |
| Catalog/discovery | places, branches, categories, search, place references | maps adapter and merchant published catalog |
| Offers/rewards | rule versions, claims, vouchers, redemption, ledger | partner/merchant confirmation; audited reversals |
| Chef/content | creator verification, rights, recipes, versions, media | read-only published catalog, moderation |
| Library | bookmarks, collections, notes | reference logical recipes, entitlement check |
| Cooking | sessions, step states, timers, completion and history | recipe snapshots, confirmed pantry transaction |
| Planning | constraints, drafts, versions, allocations | deterministic pricing/nutrition engines |
| Ingredient catalog | canonical ingredient/unit, aliases, yield, allergen tags | source versions and conversion validity |
| Pricing | SKU packs, observations, merchant quote, freshness | read-only pricing inputs; not payments |
| Nutrition | nutrient facts, calculation and provenance | edible quantities and preparation factors |
| Pantry/shopping | inventory batches, movements, lists and receipt review | confirmed cooking/purchase events |
| AI orchestration | intents, tool schemas, evaluation and quotas | permissioned reads and draft writes |
| Notifications | opt-in channels, scheduled jobs, delivery status | event subscriptions; OS local cook timers |
| Operations | moderation, audit, reconciliation, support | scoped privileged actions |
| Analytics | minimized product events and aggregates | not a copy of PII or financial ledger |

## 4. Discovery and price pipeline

Use geospatial index for Kucino-owned merchant locations and provider search for external places. Normalize category mappings, deduplicate via provider ID and reviewed matching, preserve attribution, distinguish merchant-verified data and provider data. Query viewport/cursor, debounce, cluster and rate-limit; never persist external content beyond contractual permissions. Merchant updates pass validation/moderation. Directions via supported provider handoff initially.

Pricing sources prioritized: verified merchant SKU/quote, user-entered estimate for their own plan, licensed regional reference, fallback range. Each observation stores currency, region/store, package size, price, tax/fee inclusion, availability, timestamp, validity and source/confidence. Do not merge private user-entered prices into public data without opt-in/validation. Select freshest eligible quote, expose unknown/stale lines; no invented exact values. Define freshness TTL by source and test regional coverage. Cache invalidation on price/offer changes. Future receipt matching improves estimates only with data governance.

## 5. AI and optimization engine

1. Resolve locale, user/household scope, explicit budget, servings, meals/days, dietary constraints, equipment, pantry and locks; visible assumptions. Validate hard constraints and conflicting inputs.
2. Retrieve licensed recipe candidates and canonical ingredients, conversion/yield facts, latest applicable price/pack observations, nutrient data, allergen and offer rules. Use structured filters first, optional embeddings with access filters only if needed.
3. Rank candidates and build bounded combinations. For MVP greedy/beam search with deterministic tie-break, feasibility validation and explicit fallback; later integer/constraint solver with benchmark. Objective configurable: satisfy hard constraints first, then affordability, variety, nutrition preference, time, pantry use and waste. No unsafe clinical optimization.
4. Normalize recipe quantities by servings and edible yield; allocate across meals and inventory; reserve only if explicitly committed and reconcile actual usage. Round purchase quantities up to actual pack sizes; compare purchase vs consumed quantities and track leftovers. Missing density/yield or unit incompatibility is a validation failure or marked unknown, never silently equate grams/ml.
5. Calculate checkout subtotal plus known fees/taxes minus confirmed eligible immediate discounts. Maintain uncertain ranges and future cashback separately. Budget feasibility requires all required costs known (or conservative bounded estimates explicitly labeled). If no feasible plan, return unmet constraints and user-approved alternatives, not hallucinated savings.
6. Nutrition: sum nutrients per edible ingredient amount using versioned source per 100g and appropriate preparation/yield/retention assumptions; divide by recipe yield/servings; report unknowns and confidence, do not sum incomplete data as complete. Allergy conflict is a blocking recommendation rule; cross-contact cannot be guaranteed.
7. Schema-validated response includes plan revision, quantities, prices/provenance, estimated checkout, consumption cost, nutrition estimates, warnings and suggested actions. Server recomputes every draft before persist; never accept model-calculated totals. Client can preview deterministic calculations with same shared fixtures; server canonical response wins.
8. On edits, increment revision; recalc dependency graph; preserve locks. Re-optimization is separately previewed. Version changes attributable (manual/AI/price refresh), user can restore.

Tool contract examples: search_places(filters), find_recipes(filters), lookup_ingredients(ids), get_price_quotes(scope), estimate_nutrition(recipe_version, servings), optimize_plan(constraints, locks), preview_plan_edit(plan_id, revision, patch), get_eligible_offers(branch_id, basket, card_labels). No direct tool access to redeem, spend, publish, delete, send data, or confirm cooking; those are explicit authenticated app actions. Validate JSON schema, allowlisted arguments and scope, timeout, rate/budget limits, deterministic fallback, redact sensitive data, reject injected instructions. AI logs contain metadata rather than raw personal prompts by default. Model/provider versions tracked in internal provenance. Maintain evaluation corpus for budget, allergy, hallucination, tool authorization, localization and prompt injection; block release on critical failures.

## 6. Guided cooking engine

Recipe player uses a session-scoped snapshot: recipe_version_id, adaptation version if applicable, chosen servings, scaled quantities, ordered step IDs, authorized content references, safety flags, locale and snapshot hash. Each step has text, optional media and narration/transcript, equipment, ingredient references, timer suggestions and safety checks. Structured steps permit text-only operation even when media or TTS fails. Prefer native/local TTS where appropriate; licensed recordings and captions for chef content. No voice cloning. Media controls and cooking progress are separate; pause audio does not pause timers or mark steps done. Background audio/notifications require platform-specific capability checks and user controls.

Session store keeps current step, completed IDs, playback offset, actual servings, timers, revision and local mutation IDs. Use monotonic time while process alive and persisted deadline/remaining duration for recovery; reconcile wall clock changes and server time when available. Timer expiry signals elapsed time, never food safety. Schedule OS local notifications opportunistically; handle permissions, OS suppression and expired timers on foreground. Keep multiple timers per session, label each, clear completed/abandoned session's alerts with explicit confirmation. No timer tick network calls.

Sync: local encrypted store (keychain/keystore protected), durable outbox with client event UUID, base revision, sequence, timestamps and operation. API validates entitlement and session ownership. Independent step completion can union when safe; conflicting cursor/timer transitions return revision conflict with server state. Client prompts choose/resume server state or intentional separate session; never silently overwrite terminal states. Completion event deduplicated transactionally. Offline completion is pending confirmation until server acknowledges and may need entitlement/inventory conflict resolution; preserve user's local cooking note and resolve with explicit review. Cache only entitled recipe content within license/offline validity; handle takedowns/expiry without exposing restricted payload. Delete local sensitive cache on logout; recovery from storage exhaustion and corrupt state tested.

Cooking completion: explicit finish review, transaction persists terminal session and immutable history snapshot plus optional confirmed inventory movements, or returns conflict without partial writes. Outbox schedules analytics/notifications and noncritical derived updates after commit. User may finish cooking without inventory deduction; show unresolved pantry discrepancy. Manual log is separately labeled. Cook again starts new session, never rewrites history.

## 7. Reliability and deployment design

Environments: local/dev, isolated staging, production; separate DB/keys/partner test accounts, synthetic fixtures; no production data copied to dev. CI enforces typecheck/lint/tests/contracts/security/dependency/license/secret scan; migration dry-run and backup restore in staging. Small PRs, review, protected main, artifact provenance, staged rollout/feature flags, rollback plan. Use backward-compatible expand/migrate/contract DB changes and API compatibility for older mobile clients. Rolling or canary deploy with monitoring; destructive migrations separate, approved and backed up. Mobile stores have review/release lag, so backend feature flags and min supported version messaging.

API stateless scaling, connection pooling, bounded cache and queue, CDN for licensed public assets, job retry exponential backoff/jitter, dead-letter and manual replay, transactional outbox, consumer dedup. Provider timeouts/circuit breakers; stale data only if labeled/allowed. Partition/scale ledgers and price observations after measured need. Backups encrypted and tested. Metrics/logs/traces with correlation IDs and no raw PII; per-provider latency/errors/cost, queue lag, session sync conflicts, offer redemption/reconciliation, plan infeasibility and calculation failures. See quality targets in [security-quality](security-quality.md).

Internationalization: UTC instants with IANA timezone for local business dates and offers, ISO currency with configured minor unit precision, localized units and recipe names, language fallback and right-to-left readiness. Geographical availability and legal restrictions per market; avoid exchange-rate-dependent plans without quote/time/source. Accessible semantic controls and list alternative to maps.
