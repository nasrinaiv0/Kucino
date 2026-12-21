# Security, privacy, reliability and release verification

Proposed controls and measurable engineering targets, not demonstrated compliance or benchmark results. Complete threat model, jurisdiction review and provider agreements before production.

## 1. Threats and mitigations

| Risk | Control and release proof |
| --- | --- |
| Account takeover | managed auth, MFA for privileged roles, secure recovery, short sessions/rotation, revocation and rate limits; auth negative tests |
| Cross-user/household data leak | server-side object/role authorization on every access, household invitation controls, tenant-scoped query tests, optional DB row policies as defense-in-depth |
| Merchant/creator privilege escalation | verified membership and branch scope, separate portals, least privilege, audited role grants, no user history exposure |
| QR/reward fraud | cryptographic random opaque short-lived tokens stored hashed, issuer/audience/claim binding, atomic single-use consume, idempotency, velocity limits, audit, refunds/reconciliation |
| Financial misrepresentation | actual/pending/estimated balances distinct; no raw card credentials, no wallet custody at launch; approved partner for settlement |
| Untrusted AI output/prompt injection | tool allowlist, user authorization, strict schemas, validated source retrieval, deterministic recomputation, no side effects without explicit user action, eval/red-team tests |
| Dietary/allergen/food safety | explicit allergen preferences, unknown labeling, hard conflict checks, verified safety instructions, no medical guarantees or unsafe time/temperature improvisation |
| Malicious content/uploads | file size/type limits, malware scan, isolated OCR, sanitized rich text, URL allowlist/SSRF protection, signed media access, abuse reporting |
| Recipe copyright/takedown | licensing and version lineage, author attribution, moderation, access checks, rights expiration/offline cache policy, takedown process |
| Data exposure | TLS, encrypted managed storage, scoped secrets, key rotation, no sensitive logs, encrypted private device cache, export/delete, retention rules |
| Abuse / scraping / cost spikes | request quotas, AI usage caps, throttling, queue limits, provider budget alerts, abuse moderation, cost attribution |
| Supply chain | dependency pinning, SBOM, vulnerability/license/secret scans, signed build provenance, reviewed CI workflows, patch SLAs |

Avoid storing raw PAN/PIN/CVV, bank credentials, continuous background location, full precise location history or unnecessary raw receipt images. Location optional, manual region works. Separate preferences that may reveal health/religion from public profiles; no targeted advertising based on sensitive traits. Consent granular for precise location, OCR, marketing, analytics and microphone; allow withdrawal. Data minimization, purpose limits and privacy notices. Define retention by data category, deletion and backup expiration SLA, legal hold exceptions, processor agreements, cross-border transfers, data subject access/export/correction/deletion and breach response with counsel. Public repo must not contain actual user data, credentials, signed QR tokens or partner confidential terms. Philippine privacy/consumer/promotion/payment requirements and all additional launch-market laws require current legal review; not a legal determination.

Account deletion: revoke sessions, queue data export if separately requested, remove private bookmarks/history/plans/cache and personal associations subject to legal ledger retention, anonymize permissible records, notify processors as applicable, track completion; do not remove other household members' data. Deletion of history does not silently reverse actual grocery use. Retention and exact obligations approval required. Users can disable personalization and clear history; retain minimum legally necessary fraud/audit data separately. Content reports and appeal workflow include response owner and audit.

## 2. Proposed nonfunctional targets

| Area | Initial target (validate under pilot load) |
| --- | --- |
| Availability | core read/write API 99.9% monthly excluding explicitly defined maintenance only if SLA permits; independent degraded status for providers |
| Latency | p95 core non-AI API <= 500 ms server-side; map query <= 1.5 s subject to provider; deterministic local edit preview <= 200 ms on reference devices |
| AI | first useful progress <= 3 s, bounded generation timeout 30 s for typical plan; longer jobs cancellable/pollable; no unbounded retries |
| Offline | cached entitled recipe text and cooking state usable without network; pending mutations survive process restart; no offline financial redemptions |
| Durability | acknowledged completion/redemption no duplicate logical effects; outbox retried; backup RPO <= 15 min and restore RTO <= 4 h proposed |
| Accessibility | WCAG 2.2 AA target for web; native screen reader, scalable text, contrast, captions, reduced motion, touch targets and map list alternative |
| Scalability | benchmark representative 1k concurrent sessions and map/search burst before pilot, adjust based on measured traffic; load test without real partner charges |
| Observability | trace IDs, error/latency/cost metrics, health checks, alert owner and runbooks; redacted structured logs |
| Currency / data | exact minor unit checkout/ledger, versioned provenance, timestamp, clear unknowns; no false feasible result |

Incident runbooks: auth outage, maps outage, AI timeout/cost, price feed stale, QR fraud/partner mismatch, timer notification failures, compromised credential, unsafe recipe report, data deletion failure and DB restore. On-call ownership, escalation, status communication, severity levels, incident review and follow-up must be assigned before launch. Alerts based on SLO error budget, queue depth/age, stale feeds, invalid redemptions, reconciliation mismatch, elevated auth denials and crash-free sessions. Graceful degradation: manual plan editing, cached recipes, list/manual location, suppress stale offers, pause settlements rather than guessing. Never retry non-idempotent operations blindly.

## 3. Test matrix

Unit: exact money/currency rounding, pack ceil, unit/density conversions, edible yield, nutrient missing/zero, serving scaling, cost vs checkout, pantry allocation, coupon cap/minimum/stack/timezone/DST, recipe version and rights checks, session transitions, timer state and clock changes. Property tests: plan sum equals line totals, purchase covers need, locks unchanged, nonnegative stock, terminal history uniqueness, ledger balance derived from entries, no mixed currencies, no invalid allergy recommendation.

Integration: real test database constraints, concurrent completion and QR claims, expired/replayed token, idempotency key mismatch, optimistic revision conflicts, rollback when pantry/ledger write fails, outbox retry/replay, scoped ownership queries, creator publish moderation, partner signature verification, migration forward/backwards compatibility and restore. Use deterministic fixtures rather than real payment or personal records.

Contract: API schema compatibility and error codes, mobile older client handling, provider adapter sandbox/mocks and malformed data, missing place hours, stale prices, quota/timeout, deleted media, webhook duplicate/out-of-order events. Never publish unverified live availability.

E2E journeys:
- guest selects city, filters nearby restaurants and map/list, sees verified offers, saves place after sign-in;
- budget-only input -> valid plan -> edit servings/quantity/price -> compare estimated checkout and nutrition -> save -> grocery list, include locked item and infeasible budget;
- chef cuisine -> original recipe -> bookmark -> collections -> personal adaptation with attribution -> unbookmark without history deletion;
- play recipe -> pause narration while timers run -> previous/next -> airplane mode -> app kill/restart -> timer recovery -> reconnect -> finish once -> one history record -> optional pantry consumption -> cook again new session;
- two devices edit active session, stale revision rejected/resolved, repeated finish doesn't duplicate, abandoned session not in completed history;
- offline licensed cache expiry, entitlement revocation and content takedown, logout cache cleared, no leaked private history;
- receipt OCR uncertain -> user corrects -> confirm purchase once, duplicate receipt detection; shared pantry conflicting deduction;
- verified merchant offer claim, single-use QR, concurrent redeem, expired offer, refund/reversal, partner failure, pending vs settled;
- screen reader, large text, low contrast check, keyboard access, captioned media, denied GPS/notifications/mic, slow network and low storage; locales/timezones and currency precision;
- export/delete personal data, revoked household access, cross-tenant IDs denied, administrative actions audited.

AI evaluation fixtures: low budget, impossible quantities, unknown prices, missing nutrition, excluded ingredients, severe allergy conflict, stale offer, malicious retrieved recipe instructions, unauthorized tool request, dietary ambiguity, local ingredient aliases and bilingual input. Release blocks for fabricated confirmed facts, unsafe recommendation, scope bypass or arithmetic inconsistency. Human review of safety and quality samples; track model/prompt/config versions and compare before switching. No raw sensitive prompt analytics.

## 4. Definition of done

Requirement linked to issue/PR and acceptance cases; threat/privacy review for changed data; tests passing (unit/integration/contract/e2e as relevant); accessible loading/empty/error/offline states; migrations reversible or documented forward recovery, reviewed backup; observability and runbook; API docs and user copy updated; feature flag/rollback; provider/license approval if applicable; product/engineering/security sign-off and staging evidence. No claiming production readiness merely from documentation or passing mocked tests. Release gate checklist maintained in delivery roadmap.

## 5. Recipe evaluation checks

The [local contract](data-api.md#6-implemented-recipe-evaluation-contract) and [decision record](engineering/ADR-07.md) define an isolated, first-party test service. The public demo disallows third-party runtime scripts, cross-origin writes and arbitrary asset URLs. It uses disposable identities, a loopback allowlist, strict bodies, actor-scoped queries, idempotency records and immutable version snapshots. [Asset intake](engineering/recipe-scenes.md) is an offline operation. A signed test policy exercises restricted links. Production keys, accounts, rights clearance, CDN configuration, abuse handling and legal review remain open.

- Verify stale tab reads and writes, wrong cookies, invalid origins, replay with changed bodies, conflicting updates and denied content before trusting a build. A reset confirms server-side closure before local erasure. Interrupted resets need a retry. A rejected stale tab can erase only its matching vault generation.
- Test session restoration with missing media, expired grants, backward clocks, stopped monotonic clocks, duplicate responses, lost requests, concurrent tabs, unavailable browser storage and retirement of one of multiple pending meals. Encrypted IndexedDB reduces exposure at rest. Code running in a compromised same origin or a compromised device can still access session state. No secrets, payment details, inferred faith, medical information or private customer data belong in the demo.
- Safety checks and allergen information require regional and culinary review. Never infer doneness from a timer, safety from a filter, or permission for a commercial recipe from a public URL. Follow [worldwide review gates](engineering/worldwide.md).
- Run `npm run review` using [the current handoff](engineering/CONTINUE.md). It generates local, auditable evidence. Release still requires independent review, exact-revision CI, applicable platform builds and runtime, privacy, accessibility, food safety and licensing checks.
