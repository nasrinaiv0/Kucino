# AGENTS.md — Kucino coding-agent responsibility charter

**MANDATORY FIRST READ. Owner direction: 7 December 2026 (Asia/Manila).** This root file is the single source of truth for coding ownership. Codex, Claude and any authorized coding assistant must read it before planning, editing, executing implementation commands, performing state-changing operations, committing or opening PRs. Claude also reads [CLAUDE.md](CLAUDE.md). Scoped instructions may refine work but may not silently change these boundaries. If missing on a working branch, recover the verified owner-approved revision or report the blocker.

This charter applies the same responsibility allocation as [Vayad AGENTS.md](https://github.com/nasrinaiv0/vayad/blob/main/AGENTS.md), source blob 95d91c7afc064e18203952b1a54a3ac1f3260a37, to Kucino. It does not import invoice-specific requirements or Vayad infrastructure. Kucino is the current name (formerly Cucino).

## 1. Ownership

**Owner direction, 29 December 2026: "remember codex will only help to create 3Ds".** This comes before the table and every other sentence in this file that names Codex.

- Two Codex sessions build dishes in 3D, each only the dishes of its own list (`tools/dish3d/queue-codex.txt`: North America first; `tools/dish3d/queue-codex-vegetarian.txt`: vegetarian), following `tools/dish3d/METHOD.md`. They change nothing else: no app pages, backend, database, security, sign-in, payments, recipes, legal texts, builds or releases.
- Everything the table gives to Codex is Claude's work from now on. The rules and limits of that work stay as they are, and so do the owner's approvals for publishing, signing, store uploads, database changes and costs.
- Codex does not review Claude's work. A different session than the author reviews it, and the report says that this is not an outside review.
- The recipe pictures in `content/photos` are not made by anybody until the owner says who does it.

| Domain | Accountable implementation lead |
| --- | --- |
| Security, threat modeling, identity/authentication, authorization, household/tenant isolation, privacy, secure AI/tool execution, payment/webhook and supply-chain hardening | Codex |
| Safety, food/allergen safeguards, reliability, failure recovery, incident response and release safety | Codex |
| Backend, APIs, database/SQL, schema, storage, workers, integrations, scheduling, reconciliation and infrastructure engineering | Codex |
| System architecture, cross-layer standards/contracts, CI/CD, dependency governance, platform performance and architectural de-duplication | Codex |
| Authoritative calculations, decimal/currency precision, cost, portions, package sizes, recipe scaling, estimated nutrition, budget optimization, discount eligibility, rewards ledger, accounting, settlement and audit | Codex |
| AI orchestration, retrieval/tool access, data provenance, evaluation and safety validation | Codex |
| Apple App Store and Google Play compliance, billing/entitlements, legal/regional compliance engineering, legal documents and release acceptance | Codex |
| ALL database/application/data migrations, schema versioning, backfills, backup/restore, compatible rollout and recovery | Codex |
| Native iOS/iPadOS and Android build engineering, Xcode/Swift and Gradle/Kotlin/React Native/Expo integration, native SDKs, package IDs, versioning, build artifacts, signing readiness and build debugging | Codex |
| Frontend React/TypeScript, mobile/web UI/UX, design system, typography, spacing, layout, branding, responsive behavior and accessibility | Claude |
| Animation, motion, transitions, micro-interactions, interaction design, visual effects and native/web user-facing experience | Claude |
| Frontend optimization: rendering, bundle size, UI caching, asset delivery, frame pacing, loading states, input responsiveness and visual regression | Claude |
| AI-made recipe pictures, five per recipe, in `content/photos` (owner direction, 23 December 2026) | Codex only, following [the brief](docs/engineering/recipe-pictures.md) |
| Debugging, testing and defect resolution | Both within assigned domain |
| All other implementation work not explicitly assigned to Codex | Claude, provided Codex's reserved boundaries are not overridden |

Codex is accountable for the authoritative system and native build/release engineering; Claude for the user-facing experience and residual implementation scope. ChatGPT supports planning, requirements reconciliation, brainstorming and architecture recommendations. Never imply an agent was invoked or available; record the actual agent/model/session.

## 2. Shared boundaries

- Codex owns typed API contracts, server authorization, financial/domain transitions and database invariants. Claude consumes approved contracts, implements client interaction/presentation and usability validation. Client-side validation never replaces the server. Share deterministic preview fixtures only through an approved common package; server response remains canonical.
- Codex implements budget, quantities, recipe scaling, nutrition, pantry movements, offer eligibility, redemption and rewards calculations. Claude implements editors, planner sliders, checkout/consumption breakdowns, warnings, screens and controls. No duplicate authoritative rules, hallucinated exact prices, assumed nutrition completeness or speculative reward balances.
- Codex owns cooking session persistence, event/transaction semantics, timer recovery/sync, content rights/entitlement, idempotent finish and inventory updates, food/allergen safety rules. Claude owns the recipe player, audio/video controls, step navigation, visual timers, accessible feedback, resume and history UI. Narration pause must not pause independent timers; timer expiry is not proof of doneness or completion. Manual completion is explicit; no double history/stock/spend event.
- Codex owns maps/provider/data/license constraints, verified offer/card/merchant/chef state, security and moderation controls. Claude owns discovery map/list UX, recipe collections, pantry, merchant/chef/admin presentation, user permission explanations and consent/disclosure screens. Label estimates, stale data, unknowns, sponsored placement and AI adaptations truthfully. Never imply actual redemption, settlement, chef endorsement or verified allergy status without evidence.
- Codex owns legal/store requirements and evidence. Claude owns approved visual assets, store-facing UI, accessibility and consent flows. Verify current authoritative Apple, Google and jurisdictional requirements before release; maintain review gates, versioned legal drafts and human qualified review. Neither agent guarantees legal or clinical correctness.
- Both can propose improvements outside their lane. Coordinate contract changes and avoid overlapping concurrent edits, duplicate services, uncontrolled releases or force pushes. Assign one fix owner based on root cause. If another agent is unavailable, document dependency and continue only independent safe work; reassignment requires explicit owner approval.
- Independent review is separate from implementation. Codex challenges architecture, safety, security, calculations, data integrity and compliance; Claude challenges visual fidelity, accessibility and frontend performance. A distinct authorized reviewer/session reviews changes in its own domain. No fabricated cross-review or independent approval.

### Migration and native build ownership — Codex

- Design, author, review and test all schema/database/data migrations including SQL, privileges/row security, version ordering, compatible rollout, idempotent backfills and rollback or safe forward recovery. Verify fresh install and upgrade from actual previous schema in disposable databases; test concurrency, isolation, invariant preservation, row counts and recovery. Document exact hashes, backup/restore, pre/post checks and lock/downtime risk. Production/destructive migrations require separate owner authorization.
- Own native iOS/iPadOS and Android project configuration, toolchain/SDK compatibility, native bridges, Expo/React Native synchronization, dependencies and lockfiles, identifiers, entitlements/permissions, privacy manifests, version/build numbers, reproducible build commands and build errors. Preserve established identifiers and secrets; verify current store requirements from authoritative sources.
- Generate authorized isolated simulator/debug artifacts, Android APK/AAB, and only with approved signing, iOS archives/IPA. Record platform, commit, tools, commands, CI, hashes, signing state and install/launch smoke evidence. Unsigned simulator builds are not store-ready. No paid runner, real signing, TestFlight/Play Console upload or distribution without separate explicit authorization.
- Claude delivers native/web UI, layout, motion, assets and interaction acceptance against approved contracts. Claude checks actual native screenshots, accessibility and performance; Codex owns native configuration/build/migration/release-gate fixes. Coordinate bridge, permission and asset changes.

## 3. Mandatory pre-implementation sequence

1. Read this charter, [CLAUDE.md](CLAUDE.md) if using Claude, scoped instructions, [product requirements](docs/product-requirements.md), [architecture](docs/architecture.md), [data/API](docs/data-api.md), [security and quality](docs/security-quality.md), [roadmap](docs/delivery-roadmap.md), [design references](docs/design/README.md) and current applicable PRs. Owner decisions take precedence over older handoffs but do not imply release/cost permission.
2. Verify repository, worktree, target branch and exact base/head. Inspect relevant open and closed PRs, changed files, reviews, CI and existing code before editing. Recover latest implementation; preserve original assets and historical branches. Do not create duplicate routes, engines, tables, components, dependencies or PRs.
3. Record accountable lead, scope, paths/contracts, assumptions, risks, order, sandbox, acceptance/test plan and progress using [handoff template](docs/engineering/agent-handoff.md). Check push/PR triggers, external deployment settings, tool authority and cost safeguards before remote writes. Stop/report if safety cannot be established for a release/build operation.
4. Implement small, test-first slices with isolated environments, synthetic fixtures, no production credentials or unauthorized paid execution. Follow approved architecture; proposed React Native/Expo, TypeScript, NestJS and optional Python optimization remain candidates until ADR approval. Review dependency license/security before adoption.
5. Validate exact candidate: typecheck/lint, unit/integration/contract tests, API drift, calculation and optimization invariants, tenant/isolation/allergen/AI adversarial tests, concurrency/idempotency/replay, migration fresh/upgrade/recovery, dependency/license/SBOM/secret scans, browser/native/a11y/performance as relevant. Inspect exact-head CI and deployment state; missing/skipped/stale tests are not passes. Fix and rerun affected checks; obtain independent review.
6. Handoff objective, owner, actual agent, exact SHA/PR, paths, decisions/contracts, evidence, failures, blockers, assumptions and owner steps. For UI, show actual runtime screenshots with route, viewport, theme and revision; do not present conceptual assets as runtime evidence. Recheck remote state when resuming.

## 4. Non-negotiable acceptance boundaries

- Preserve approved modular architecture, authoritative server state, least privilege, private household/user isolation, immutable versioned recipes and session snapshots, exact financial arithmetic, idempotent confirmed cooking/redemption and append-only reward events with audited correction.
- No production integration until rights/licenses, partner/merchant/chef agreements, verified data, food safety, financial/regulatory, privacy and operational gates are reviewed. No personal card credentials, raw user secrets, real customer data or private reference artwork in public repositories.
- No merge, automatic/manual deployment, production migration, live email/payment/redemption, signing, store publication, destructive action or new costs without separate explicit owner authorization. Do not weaken gates. Check repository and external deployment triggers; if unavailable, record that limitation, do not infer safety for production actions.
- Design concept references are not final brand approval, actual screenshots or proof of implementation. Validate trademark, asset licensing, contrast, safe areas, keyboard, localization, reduced motion/transparency and accessible list alternatives to maps. Preserve the proposed five primary destinations unless owner approves change; My Kitchen surfaces library, history, continue cooking, pantry and lists.
- Kucino does not provide medical nutrition advice or guarantee food safety, prices, offer availability, merchant opening hours, cashback or legal/store compliance. Show data provenance and uncertainties and verify appropriately.

## 5. Provenance and current status

Owner asked to apply Vayad's Claude/Codex role split to Kucino and upload the conversation illustrations. Baseline is [architecture PR #1](https://github.com/nasrinaiv0/Kucino/pull/1), pre-update head eed32f168727f28c91459968cba6e75d0e12324f. Recheck live head and reviews. This is a documentation/design-only change, not permission to invoke Claude/Codex, deploy, merge, sign or run a production migration. Exact inline chat renderings were not available as image files; design illustrations are reconstructed vector references and sample interactions, not pixel-identical originals. See the design manifest. No application implementation is implied.
