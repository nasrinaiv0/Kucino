# Delivery plan and implementation backlog

Planning baseline only. Priorities define dependency order, not promised dates or staffing. Estimate effort after technical spikes and confirm team capacity. Maintain issue links, responsible owner, acceptance tests and decision records in implementation.

**Where it stands, 27 December 2026.** The plan below is unchanged and is not a record of progress. No epic has passed its exit gate. A technical evaluation exists with parts of the catalog, library, guided cooking and budget planning ([README](../README.md#what-is-not-done)). Discovery, merchants, rewards, the creator portal, pantry and accounts are not built.

## 1. Sequencing

| Epic | Scope | Depends on | Exit gate |
| --- | --- | --- | --- |
| P0 foundation | identity, repo scaffold, environments, CI, contracts, design tokens, local storage, database migrations, localization, privacy | product/technical decisions | reviewed CI and staging baseline, auth isolation tests |
| P1 catalog | canonical ingredients, units, allergen/nutrition provenance, licensed curated recipes, chef profiles, recipe versioning | P0 + rights/data source | approved catalog fixtures, quality and rights tests |
| P1 library | personal bookmarks, collections, saved recipes, private history model | P0/P1 catalog | cross-device idempotency and entitlement tests |
| P1 guided cooking | scalable ingredients, step player, TTS/media controls, timers, resume/local sync, completion/history | P1 catalog/library | offline restart, clock, concurrent finish, accessibility tests |
| P1 budget planning | budget-first inputs, manual/AI plan editor, optimizer, prices/pack sizes, nutrition, locks, shopping list | P1 catalog + price source | arithmetic and infeasibility tests; transparent estimates |
| P1 discovery | category search, list/map, place detail, saved places, public verified-offer discovery | P0 + provider rights | attribution, permission denial, stale/unknown data tests |
| P2 pantry and actual spend | manual inventory, shared households, receipt review, purchase/consume events, shopping optimizer | cooking/planning | no double deduction, receipt review and scoped sharing |
| P2 merchant | onboarding, verification, branches, menus, published campaign rules, voucher claim, QR redemption | discovery + agreements | partner test and fraud/race/reversal checks |
| P2 creator | verified chef portal, recipe editor, rights, moderation, media, collections | catalog + license policy | permission, takedown and version immutability tests |
| P3 loyalty | points/stamps ledger, verified rewards, merchant reconciliation, campaign reports | merchant + ledger approval | audit, balance and reconciliation sign-off |
| P3 advanced intelligence | better optimization, ingredient substitution quality, receipt/barcode, price coverage, household and accessibility improvements | pilot metrics | measured estimate and user experience improvements |
| P4 partner finance and expansion | card-linked rewards, cashback settlement, optional premium content/subscriptions, regional localization | contracts/legal/security/reconciliation | financial and privacy review, partner sandbox + live approval |

MVP is coherent only when Explore + budget planner + chef recipes + favorites/history + guided cooking work together. Public promotion discovery can launch without QR redemption, but show clearly what is verified and how it is redeemed. No live cashback/points balance without authoritative events. Basic shopping list included; advanced pantry and grocery integrations phased. Support manual price input and manual region where provider coverage is limited.

## 2. Implementation tickets (proposed)

- FND-01 monorepo structure, package contracts, lint/typecheck/test CI, secret scan, branch protection. FND-02 migrations, auth, household scopes, dev/staging fixtures, privacy/deletion workflow. FND-03 design system and navigation, offline storage abstraction, telemetry and localization.
- CAT-01 canonical ingredient/unit/source registry and conversion validation. CAT-02 recipe versioning, chef profile and rights/moderation model. CAT-03 recipe detail, portion scale, nutrition estimate and country/cuisine browse. CAT-04 licensed media/TTS and captions.
  - CAT-03 evaluation on [PR #2](https://github.com/nasrinaiv0/Kucino/pull/2) covers a version-bound recipe detail, optional real-time ingredient inspection, two asset tiers, scaled labels and a text-first path into CK-01–07. See [ADR-07](engineering/ADR-07.md) and the [asset pipeline](engineering/recipe-scenes.md).
  - Before accepting CAT-03, verify every edition and scaled ingredient, both native hosts on hardware, low-memory recovery, accessibility, thermals and frame pacing. Track service, rights, safety, localization, culinary review, nutrition and coverage gaps in the [handoff](engineering/CONTINUE.md#open-most-urgent-first). The evaluation leaves production stack approval open.
- LIB-01 bookmark API + unique constraint + UI across entry points. LIB-02 collections, filters, notes and sync conflict tests. LIB-03 private history list/detail/manual log/delete/cook-again.
- CK-01 preflight and immutable scaled session snapshot. CK-02 step player, narration controls, accessibility and step progress. CK-03 multi-timer state machine, persisted deadlines, OS notifications and clock tests. CK-04 local durable events, optimistic sync, entitlement, resume across devices. CK-05 finish transaction/history/optional stock movement, idempotency and race tests. CK-06 offline license cache and logout/deletion. CK-07 test matrix and instrumented completion/resume metrics.
- PLN-01 exact quantity and currency library. PLN-02 price observation/pack normalization. PLN-03 nutrition and allergy validation. PLN-04 deterministic optimizer and budget feasibility. PLN-05 plan version/edit/lock/reprice preview API and UI. PLN-06 AI tool orchestration with evals/guardrails/quotas. PLN-07 shopping aggregation and actual-vs-estimated display. PLN-08 infeasible/unknown price flows and end-to-end fixtures.
- EXP-01 maps adapter/provider contract review, categories, search and geospatial index. EXP-02 viewport/map/list and filters, accessibility, detail and directions. EXP-03 merchant/place attribution, data freshness, saved places, correction workflow. EXP-04 verified offer discovery and card program preferences.
- MKT-01 pantry movement/stock scope and purchase confirmation. MKT-02 OCR/barcode review, receipt dedup, restricted retention. MKT-03 list offline sync and merchant price comparison.
- RWD-01 campaign rule/offer versions, eligibility/stack calculator. RWD-02 claim/token/branch scanner and atomic redemption. RWD-03 reversal/reconciliation/ledger and reports. RWD-04 partner webhooks and optional settlement only after approvals.
- CHF-01 creator onboarding/verification. CHF-02 recipe editor/license/versioning/publish review. CHF-03 authorized adaptations and analytics. CHF-04 premium content/entitlements and payouts gated.
- OPS-01 admin support/moderation/audit. OPS-02 observability, SLO/load test, incident runbooks, backup restore. OPS-03 security/privacy/legal reviews, accessibility and mobile release readiness.

Every ticket has product and technical acceptance criteria from the linked PRD/quality docs; implementation PRs should be small and map to tickets. Suggested order: FND, CAT, LIB and CK alongside PLN and EXP; cross-module integration before pilot. Merchant/creator portal work may proceed with mocks after domain boundaries stabilize.

## 3. Release gates

Before alpha: architecture ADR approvals, rights-approved fixture catalog, deterministic calculation tests, auth/access tests, synthetic data only, no live money. Before closed beta: end-to-end mobile devices, offline cook recovery, price/offer provenance, reviewed privacy notices, abuse/report flows, backup restore and support ownership. Before public MVP: selected map/nutrition/AI provider contracts and budgets, current legal and privacy review, security and accessibility sign-off, app store requirements, monitoring/runbooks, rollback and analytics consent. Before merchant rewards: merchant contracts, offer terms, fraud and reconciliation tests, staff training, support/refund processes. Before any cash/card settlement: legal/payment-partner approval, test and live transaction verification, audit, disputes, tax and settlement ownership; otherwise disabled by feature flags.

## 4. Decisions and dependencies register

| Decision | Proposed default | Needed before |
| --- | --- | --- |
| Brand/trademark/domain | Kucino working name, no clearance assumed | public launch |
| Pilot geography/languages | Philippines-first; candidate city and currency/language validation | pilot recruitment |
| Pricing model | free core; possible Plus and merchant plans, paid classes/affiliate/sponsorship disclosed; pricing unvalidated | monetization |
| Map provider | evaluate coverage, terms, licensing, quotas, cost and caching | discovery implementation |
| Price data | merchant quotes + regional references + user estimates, no guaranteed live price | planner pilot |
| Nutrient data | licensed national/international tables, validate ingredient mapping and attribution | nutrition release |
| Recipe rights | verified curated/licensed recipes, explicit adaptation permission | content launch |
| AI model/vendor | evaluate quality/cost/privacy, structured tools, fallback and usage cap | AI pilot |
| Stack/hosting | candidate TypeScript + PostgreSQL, managed auth/storage; validate offline/native features | foundation |
| Dietary policy | allergy hard constraints and unknowns; no medical promises; specialist review | recipe/planner release |
| Privacy/retention | data minimization, user control, define TTL/legal holds/deletion | beta |
| Rewards economics | offer-funded by merchants, points policy, no unapproved cash custody | merchant launch |
| Commercial partners | grocery, merchant, issuer/loyalty, settlement arrangements unconfirmed | relevant integration |
| Team/cost | assign owners for mobile, backend, data/AI, design, QA, security, partnerships, content and operations; budget by measured usage | scheduling |
| Success metrics | baseline activation, completion/resume, estimate error, fraud and retention | pilot |

Open decisions are intentional, not hidden assumptions. Confirm with product owner and specialists, record ADRs, and update requirements/acceptance tests. No claim that documentation resolves external approvals, unselected integrations, staffing, implementation or production readiness.
