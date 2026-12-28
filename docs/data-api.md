# Data model, API contracts and invariants

Proposed relational schema and versioned REST surface; identifiers UUID unless external IDs are explicitly namespaced. All records have appropriate timestamps, revision, provenance and deletion policy. Use UTC instants, local date/timezone for schedules, integer money minor units and currency code, exact decimal quantities and canonical units. The sections up to 5 have no executable form; what exists is in section 6 and db/migrations, and there is no generated OpenAPI.

## 1. Domain model

| Entities | Key fields / relationships |
| --- | --- |
| users, profiles, devices, consents, notification_preferences | user ID, auth subject, locale, currency, region, consent type/version/time, role; separate sensitive preference record |
| households, household_members, invites | household ID, user ID, role, status, expiry; membership scoped |
| merchants, merchant_members, branches, branch_categories, place_refs | owner/roles, spatial location, timezone, hours/source, verification/status, external provider + ID unique |
| menus, menu_items, merchant_products | branch, name, price/currency, source/time, status, SKU/pack |
| offers, offer_versions, offer_branches, eligibility_rules, card_programs, saved_offers | merchant/branch, type, validity, cap/quota, conditions, version, source, state |
| claims, redemption_tokens, redemptions, partner_events | user, offer version, expiry, token hash, status, transaction reference, unique idempotency/partner event ID |
| reward_accounts, reward_ledger, reconciliation_runs | owner/program/currency or points unit, delta, pending/available/reversed/expired classification, reference, reversal link; immutable entries |
| chefs, creator_members, specialties, cuisines, chef_collections | owner, verification, region, specialty relation, license/rights status |
| recipes, recipe_versions, recipe_ingredients, recipe_steps, media_assets, licenses | recipe logical ID, version unique, author, original/adaptation lineage, title, yield, units, safety/allergen metadata, ordered step IDs, media rights, status |
| ingredients, ingredient_aliases, conversions, nutrient_facts, allergen_facts | canonical ID, locale, base unit, conversion factor/source, edible yield, nutrients per reference amount, preparation/source version, unknown vs zero |
| products, pack_sizes, price_observations | canonical ingredient/SKU/store/region, pack unit/count, currency/amount, validity, availability, provenance |
| bookmarks, collections, collection_members, saved_places | user + recipe unique, saved version optional, collection membership user-scoped, timestamps/notes |
| cooking_sessions, cooking_step_states, cooking_timers, cooking_events | user/optional household, recipe/version, snapshot/hash, scale, state, cursor, revision, actual servings; timer ID/deadline/remaining/state; client event unique per actor/session |
| cooking_history | unique completed session ID or manual event ID, owner, recipe/version, snapshot reference, completed time/source, actual servings, private notes/rating/actual cost; deletion/tombstone policy |
| budgets, meal_plans, plan_versions, planned_meals, meal_allocations, plan_locks | scope, budget/currency/time window, recipe version, portions, ingredient quantities, locks, pricing/nutrition snapshot references, state/revision |
| pantry_items, inventory_batches, inventory_movements | owner scope, canonical ingredient, quantity, unit, optional expiry, movement delta, source, unique event ID and reversal link |
| shopping_lists, shopping_items, receipts, receipt_lines | scope, plan version optional, required/purchase quantity, pack, estimate/actual, item status, revision, confirmed receipt source, limited raw receipt retention |
| ai_conversations, ai_requests, tool_audits | scoped conversation ID, minimal permitted history, model/tool versions, status, usage, trace ID; sensitive payload retention policy |
| outbox_events, idempotency_keys, notifications, moderation_reports, audit_events | event/version/actor/correlation ID, dispatch attempts, dedup keys, scoped reason and retention |

Add FK integrity, uniqueness, nonnegative bounded decimal constraints and valid status enums; use scoped composite keys or validated access joins to prevent cross-tenant references. Index branch geospatial data, public recipe cuisine/status, user bookmarks/history by timestamp, active offer validity/branch, latest price by region/SKU/currency, and outbox pending queue. Cursor pagination with stable (timestamp, ID) sort. Separate sensitive columns/encryption keys from general data and sanitize rich text.

## 2. State machines and business invariants

- Recipe: draft -> review -> published -> retired/takedown. Published versions immutable; edits create draft version. Rights/entitlement checked before serving or adapting. History snapshots may retain permitted minimal metadata, but not revoked media/content.
- Session: in_progress <-> paused -> completed or abandoned (terminal). In_progress -> completed/abandoned directly; paused -> completed only via explicit finish review. Reopen means new session. Local pending_sync is client transport status, not authoritative state. Timer: running <-> paused -> elapsed/canceled; reset creates a new timer generation; deadline and remaining duration nonnegative. Timer events don't finalize session.
- History: completion record created only on explicit authenticated finish; one per session enforced unique. Manual log unique event key; history deletion does not erase unrelated reward/stock ledger. No duplicate analytics event on retries.
- Plan: draft -> saved/active -> archived; revision conflicts resolved via preview; saved versions immutable, current pointer advances. Original recipe untouched by plan edits.
- Offer: draft -> review -> scheduled/active -> paused/expired/retired. Claim: claimed -> redeemed/expired/canceled. Redemption: pending -> confirmed/rejected -> reversed if confirmed and authorized. Token consumed atomically, validity/rules re-evaluated on confirmation. Offer rules versioned; define at publication whether outstanding claims are honored under old terms.
- Rewards: append-only credit/debit/reversal entries with unique event reference; available balances derived from valid entries, pending separate; currency/points not mixed. Never silently edit balances. Reconcile partner statement before settlement. Refund rules versioned.
- Inventory: confirmed signed movements within scope, one logical event per source/action; quantity never negative without explicit discrepancy resolution. Corrections compensating movements. Use row lock/optimistic revision and atomic transactions.
- Budget: purchase quantity rounded to pack, estimated checkout spend includes known taxes/fees and immediate discount only, pantry consumption nonnegative, future cashback not reducing checkout. Nutrition values distinguish missing vs zero. Every estimate has source/version and freshness.
- All state changes authorization checked server-side, with audit where sensitive. Unique constraints and transactions enforce invariants even if clients retry simultaneously.

## 3. API conventions

Base /v1; JSON typed request/response with OpenAPI generated from contracts in implementation. Auth bearer/session via managed identity; public reads use throttling; server scopes by authenticated subject not user_id supplied in request. Idempotency-Key required for retryable mutations (completion, redemption, inventory, receipt, partner events); key scoped to actor+operation and request hash; different payload on same key -> conflict. If-Match/expected_revision for mutable records; 409 returns current revision and resolvable conflict. Cursor pagination; stable error envelope { code, message, details, request_id, retryable }; 400 malformed, 401 auth, 403 forbidden, 404 unavailable/resource not found, 409 conflict, 422 business constraint, 429 throttled, 503 provider degraded. No sensitive details in errors. Read endpoints redact fields based on role/entitlement. All request sizes and filters bounded. Use request IDs, tracing and API version deprecation policy.

| Endpoints (proposed) | Scope / behavior |
| --- | --- |
| GET/PATCH /me; GET/POST/DELETE /me/consents; POST /me/export; DELETE /me | own account, export/deletion jobs |
| GET/POST /households; POST /households/{id}/invites; POST /invites/{id}/accept; DELETE /households/{id}/members/{userId} | membership/role checked |
| GET /places; GET /places/{id}; GET /places/{id}/offers; PUT/DELETE /me/saved-places/{id} | public place query, user saves |
| GET /offers; GET /offers/{id}; POST /offers/{id}/eligibility-preview; PUT/DELETE /me/saved-offers/{id}; GET/PATCH /me/card-programs | public plus personalized eligibility |
| POST /offers/{id}/claims; GET /me/claims; POST /claims/{id}/token; POST /claims/{id}/cancel | consumer claims |
| POST /merchant/redemptions/validate; POST /merchant/redemptions/confirm; POST /merchant/redemptions/{id}/reverse | scoped branch, token/receipt and audit |
| GET /me/reward-accounts; GET /me/reward-transactions; POST /partners/{provider}/events | own ledger; signed partner webhook, later |
| GET /chefs; GET /chefs/{id}; GET /recipes; GET /recipes/{id}; GET /recipes/{id}/versions/{version} | published, authorized content |
| POST /recipes/{id}/adaptations | licensed source, private draft with provenance |
| GET /me/bookmarks; PUT/DELETE /me/bookmarks/{recipeId}; GET/POST /me/collections; PATCH/DELETE /me/collections/{id}; PUT/DELETE /me/collections/{id}/recipes/{recipeId} | idempotent personal library |
| POST /cooking-sessions; GET /cooking-sessions; GET /cooking-sessions/{id}; PATCH /cooking-sessions/{id}; POST /cooking-sessions/{id}/events | scoped session start, resume, progress, timer transitions |
| POST /cooking-sessions/{id}/complete; POST /cooking-sessions/{id}/abandon | explicit terminal transitions |
| GET /me/cooking-history; GET/PATCH/DELETE /me/cooking-history/{id}; POST /me/cooking-history/manual; POST /me/cooking-history/{id}/cook-again | own history, notes or new session |
| POST /plans/generate; GET/POST /plans; GET/PATCH /plans/{id}; POST /plans/{id}/preview-edit; POST /plans/{id}/optimize; POST /plans/{id}/restore; GET /plans/{id}/versions | scoped validated draft and revisions; asynchronous jobs optional |
| POST /ai/conversations; POST /ai/conversations/{id}/messages; GET /jobs/{id} | structured streamed/draft output or poll; cancel where feasible |
| GET /ingredients; GET /prices; POST /nutrition/estimate | reference, quote and deterministic estimates |
| GET/POST /pantry/items; PATCH /pantry/items/{id}; POST /pantry/movements; GET/POST /shopping-lists; GET/PATCH /shopping-lists/{id}; POST /shopping-lists/{id}/items | scoped inventory and lists |
| POST /receipts/import; GET /receipts/{id}; POST /receipts/{id}/confirm | upload intent, OCR review, confirm |
| POST/PATCH /merchant/branches; POST/PATCH /merchant/menus; POST/PATCH /merchant/offers; GET /merchant/reports | merchant-specific authorization |
| POST/PATCH /creator/recipes; POST /creator/recipes/{id}/submit; GET /creator/analytics | chef ownership, license and review |
| POST /reports; GET/PATCH /admin/moderation/{id}; GET /admin/audit | support/moderation role restrictions |
| GET/PATCH /me/notification-preferences; POST/DELETE /me/devices | opted-in delivery and device cleanup |

Bulk list changes and deletions require scoped operations; final method/path details and media upload flows to be finalized in OpenAPI. Provider webhook paths and auth intentionally abstract until partner chosen.

## 4. Representative payloads

Start cooking: POST /v1/cooking-sessions
```json
{"recipe_id":"recipe-uuid","recipe_version_id":"version-uuid","servings":"2","locale":"en-PH","client_event_id":"uuid"}
```
Response:
```json
{"id":"session-uuid","state":"in_progress","revision":1,"snapshot":{"recipe_version_id":"version-uuid","servings":"2","ordered_step_ids":["step-1","step-2"],"hash":"server-generated"},"current_step_id":"step-1","completed_step_ids":[],"timers":[]}
```
Actual response includes authorized scaled ingredients/steps or a scoped snapshot reference.

Session event: POST /v1/cooking-sessions/{id}/events with expected_revision, client_event_id, event_type (step_completed, step_selected, playback_position_changed, timer_started, timer_paused, timer_resumed, timer_canceled, session_paused/resumed), payload, client timestamp. Server validates step IDs, transitions and timer duration, returns canonical revision and timers. Timer deadlines stored with source and recovery metadata; never trust an arbitrary deadline from client without validation.

Complete: POST /v1/cooking-sessions/{id}/complete with Idempotency-Key header and body:
```json
{"expected_revision":8,"client_event_id":"uuid","actual_servings":"2","confirm_cooked":true,"consume_pantry":false,"notes":"Optional private note"}
```
Returns session state, history ID, revision, optional inventory result. If already completed with same intent return original result; differing terminal intent conflicts. If requested inventory update conflicts return reviewable 409 without partial completion; user may retry with corrected quantities or no pantry update.

Generate plan: POST /v1/plans/generate
```json
{"budget":{"amount_minor":50000,"currency":"PHP"},"region":"PH","days":1,"servings":2,"meal_types":["breakfast","lunch","dinner","snack"],"constraints":{"excluded_ingredients":[],"allergy_status":"unspecified"},"locks":[]}
```
Response schema: plan_id, revision, status (feasible/estimated_feasible/infeasible/needs_data), assumptions, meal allocations with recipe_version_id and scaled quantities, shopping lines with required/purchase quantities, packs, currency and source/time, checkout subtotal/discounts/fees/total, unknown cost count, estimate range, pantry allocation, consumed-cost estimate, estimated nutrients per serving and missing values, warnings, remaining budget, alternatives. If unknown totals cannot be bounded, total may be null and feasibility needs_data; never label as guaranteed budget fit. Allergen status unspecified is visible and does not imply allergy-free food.

## 5. Events and transactions

Outbox envelope: event_id, type, schema_version, occurred_at, aggregate_id, aggregate_revision, scope_id, correlation_id, minimal payload. Events include recipe.published/retired, bookmark.saved/removed, cooking.session.started/paused/completed/abandoned, cooking.history.logged/deleted, pantry.movement.recorded, plan.version.saved, price.observed, offer.published/expired, claim.created, redemption.confirmed/reversed, reward.entry.posted, receipt.confirmed. Consumers dedup by event_id; ordering only guaranteed per aggregate with revision checks. Keep private data out of event payload unless required and authorized. Publish after commit via durable outbox, retry safely, dead-letter with alert and replay. Partner webhooks verify signature, timestamp and unique event ID before processing.

Transaction boundaries: session completion+history+optional inventory+outbox; voucher confirmation+quota+redemption+eligible ledger+outbox; receipt confirmation+purchase movements+outbox; plan save+version pointer+outbox. Lock consistent resource order and retry serialization conflicts. No cross-provider transaction assumed; external operations use pending status, reconciliation and compensating records.

## 6. Implemented recipe evaluation contract

The implemented service (on your computer and as the hosted web copy) uses camelCase JSON and the exact [request schemas](../apps/api/requests.ts), [recipe](../packages/contracts/recipe.ts), [session types](../packages/contracts/cooking.ts) and [scene schema](engineering/recipe-scenes.md). The broader payloads in sections 3–5 remain proposals. Use a temporary profile, synthetic data and a disposable database. Server-calculated ingredient lines are the authority for text, the checklist and viewer labels.

| Resource under `/v1` | Implemented behavior |
| --- | --- |
| `POST /demo` with `{}` | Bootstrap a random local profile or reuse the HttpOnly cookie. Returns an opaque account ID, server time, access deadline and currently visible recipe cards. The cookie is the credential. When reconnecting, include the expected profile ID. |
| `DELETE /demo` | Erase what is held for the current cookie and matching profile: hearts, cooking sessions and history, then end access. Cooking tied to the append-only pantry ledger stays without notes (`apps/api/store.ts`). The hosted copy reaches only the server that answers. It is not a production data-erasure service. |
| `GET /recipes` | Public cards for approved versions, with localized titles, origin, author, ingredient identifiers, verified previews where available and `facts` (`packages/contracts/nutrition.ts`): `allergens.contains`, `allergens.may`, and `nutrition` per serving, or per batch where `servings` is null. `atLeast` names nutrients there is more of, `uncounted` and `similar` name recipe lines. All estimated, none guaranteed. |
| `GET /menu/{id}?portions=&locale=en\|fil\|it` | The recipe of a dish on one of the owner's menus (`content/menu/recipes`, [type](../packages/contracts/draft.ts) `ServedDraft`). Public, the same for everyone. `portions` is 1–24 whole people and defaults to the recipe's own number. Amounts are worked out by the server and rounded to what a scale or spoon can show. Steps keep their written amounts and times. `nutrition` is the book's figure per serving or null. 404 for a dish without one, 422 for a bad number. |
| `GET /recipes/{id}/versions/{version}` | Use `locale=en`, `fil` or `it`. Optional `portions` is a decimal string. Use 1–24 whole servings when the source declares a yield, otherwise 0.5–8 batches in half increments. A missing amount remains unspecified. |
| `GET /recipes/{id}/versions/{version}/scene?tier=lite` | Default `full`. Cooks and raw ingredients, material and camera bindings and immutable media revision. No independent quantities. An unavailable scene leaves approved text usable. |
| `POST /plans/generate` | Dishes, a day's menu and a shopping list for a budget and a household ([schema](../packages/contracts/plan.ts)). Needs the demo session. Prices and sums are the server's. Nothing is stored: a typed line is read and dropped. With `allow`, and only where the server has a model set up, the line may be read by that company's model; otherwise by fixed rules. |
| `POST /plans/week` | A dish for every meal in `fill` that is still open on one to seven days, around the dishes already chosen, and one shopping list for all of them ([types](../packages/contracts/plan.ts), [schema](../apps/api/requests.ts)). Needs the demo session. Days are sent by their order and never by date. A chosen dish is never changed: one that cannot be cooked is named in `unsuited` with its reason and is in no total. `raise` is the smallest budget that covers the week where the one named does not. Nothing is stored. |
| `GET /me/bookmarks` and `PUT` or `DELETE /me/bookmarks/{id}` | PUT pins `{version}`. Return the current actor’s list. |
| `GET /popular` | How many different people saved a dish, finished cooking it, and did both, as `[{dish, loved, cooked, both}]`. Versions of one dish count together and a number under 3 is sent as 0. Needs the demo session. A hosted copy answers `[]`: one short-lived server has not met everyone. |
| `POST /cooking-sessions` | Submit `{recipeId, version, portions, locale}`. The server authorizes, computes and freezes the session snapshot and returns the initial revision. |
| `GET /cooking-sessions` and `GET /cooking-sessions/{id}` | Retrieve active sessions or one authorized snapshot, including projected timers. Recheck entitlement even on replay. |
| `POST /cooking-sessions/{id}/events` | Submit `{expectedRevision,event}`. Includes step, safety check, playback, pause, resume, abandon and independent timer transitions. [Recovery semantics](engineering/offline.md) cover the optional observed timestamp and bounded remaining time. |
| `POST /cooking-sessions/{id}/complete` | Require confirmation, actual portions, expected revision and explicit pantry choice. The demo UI leaves pantry use off. Transactions, idempotency and isolated pantry consent tests are described in [session storage](engineering/session-store.md). |
| `GET /me/cooking-history` | Confirmed meals for the current profile including edition, time and actual portions. No viewing or gesture creates a history entry. |

### 6a. Accounts: what the pages may call

Built on the server and not yet used by any page. **Off unless the owner names a project** in the server's environment (`KUCINO_SUPABASE_URL`, `KUCINO_SUPABASE_KEY`, see [review request, section 48](engineering/review-request.md)): then every route below answers `404 accounts_unavailable`, `POST /demo` says `accounts: false`, and everything else is as before. Types: [account contract](../packages/contracts/account.ts). Code: `apps/api/account`. Not reviewed by Codex yet.

| Resource under `/v1` | Behavior |
| --- | --- |
| `POST /demo` with `{}` | As before, and three more fields: `person` (`{email}`, or `null` when nobody is signed in), `accounts` (whether signing in is offered) and `guest` (`{saved: 20, plannedDays: 3}`, what is kept without signing in; the field keeps its old name). `account` is the person's id when signed in, the profile of the device otherwise. The page sends it back as `X-Kucino-Profile`. |
| `POST /account/code` with `{email}` | Has a code sent. Always `{sent: true}` after the same wait, whether the address has an account, has none or is the owner's. `429 too_soon` is said only for what this caller did itself: asked for this address a minute ago or five times this hour, or asked ten times from this place. When others asked for the same address meanwhile (once a minute and twenty times an hour over everybody, and ten more an hour for callers who have not asked for it this hour), or the project refuses for a reason that may depend on the address, the answer is `{sent: true}` and no second mail goes out, so **the page says "if no mail comes, ask again in a minute"**. `503 mail_unavailable`: this code could not be sent just now. When the project takes nothing from Kucino (`401`, `404`) it is said for every address alike, for a minute without the project being asked again. When sending failed at the project (`5xx`, no answer) it is said for that sending only, because the failure may be about the one address: the next address is tried all the same, and one code that goes out ends it. **The page says the same for both: "no mail could be sent just now, try again in a minute".** |
| `POST /account/enter` with `{email, code}` | `code` is 8 to 10 digits. Answers `{account, person}` and sets the cookies. **From then on the page sends `account` as `X-Kucino-Profile`** and opens again with `POST /demo`. `401 code_wrong`, `401 code_old` (this caller itself asked for this address more than ten minutes ago, as far as this server remembers; never because of what others did), `429 too_soon` (five guesses at one address from one place in a quarter of an hour, twenty from one place, thirty wrong ones at one address over everybody), `503 accounts_unavailable`. |
| `POST /account/leave` with `{}` | Signs this device out: `{left: true, ended}`. Always works here. `ended: false` means the project was not told: it did not answer (it was tried twice), the cookies held no token that this server could check on this request (the project is never asked about one it could not), or this caller signed out more than ten times in a quarter of an hour. A copy of the cookies, if somebody made one, is then not ended everywhere. Afterwards the page opens again with `POST /demo` and **no** `X-Kucino-Profile`: it is the guest of this device again. |
| `DELETE /account` | Deletes the account and every row, then the cookies. Needs `X-Kucino-Profile`. The project is asked first whether this sign-in still exists: `401 changed_profile` when it was ended, `503 accounts_unavailable` when that cannot be found out. Other devices are guests from their next `POST /demo`. |
| `DELETE /demo?stay=1` | Signed in: erases every row and stays signed in. Without `stay=1` it erases, signs this device out and ends the guest profile, as it always did. Signed in, it asks the project first, like `DELETE /account`, with the same two refusals. |
| `GET /me/week`, `PUT /me/week` with `{revision, days}` | The week of a signed-in person: `days` names each day of the person's own calendar (`2026-12-26`, eight at most) with its dishes by meal, and nothing else. A kept week has to know its dates, or it would slide on another day; `POST /plans/week` still sends none. `revision` is 0 before the first write and is sent back as it was read. `409 revision_conflict` with `details.revision` when another device wrote meanwhile. `401 sign_in` for a guest, whose week stays on the device. |
| `/me/bookmarks`, `/me/cooking-history`, `/cooking-sessions…` | Unchanged for the page. For a signed-in person they are kept in that person's own rows and are the same on every device. New: `422 too_many` (ten cookings under way), `429 rate_limit` (the writing allowance of an hour, counted by the hour in UTC), `503 accounts_unavailable` (retryable: go on from the copy on the device). |

- The page never holds a token. They are in `__Host-kucino-in` and `__Host-kucino-stay` (HttpOnly, Secure, SameSite=Strict), renewed by the server. `connect-src 'self'` stays.
- `401 changed_profile` means what it always meant: open again with `POST /demo` and compare `account`. It also comes when an account was deleted on another device, and when this sign-in was ended. It comes for a person's rows only when the database says the token is no longer taken or the person is gone. Anything else it refuses with, such as the project not taking Kucino's key, is `503 accounts_unavailable`, so that a page which opens again and compares does not go round in a circle.
- `503 accounts_unavailable` also comes when one sign-in was renewed more than six times in a quarter of an hour on one server (an honest device renews once an hour), or one address more than sixty times. Renewals that fail are counted too. After a renewal of its own that the project failed to answer, a sign-in is not asked about again for ten seconds, and after a second one in a row for two and a half minutes; everybody waits ten seconds only when the renewals of three different sign-ins failed within half a minute. It passes by itself.
- **Recipes never wait for accounts.** `GET /recipes…`, `GET /menu/…`, `GET /popular`, `POST /plans/generate` and `POST /plans/week` are answered without asking the project who it is, also when it is asleep and the hour of a sign-in is over, on a server that has just started and has not fetched the project's keys yet, and for a device whose guest cookie has run out (it lasts a week, a sign-in sixty days). Everything else of a signed-in person then answers `503 accounts_unavailable`, **`POST /demo` included: the page must take that as "go on from the copy on this device and ask again later", not as an error and not as signed out.** `apps/mobile/data.ts` does so: the person stays who they were on this device, and what they change waits.
- There is no admin (owner's decision, 29 December): `person` holds the address and nothing else, the server reads no `KUCINO_ADMIN_EMAIL`, and how a token says its sign-in happened (`amr`) is no longer read.
- The guest limits are not enforced by the server. A guest's saved dishes and week are on the guest's device, where the page holds them to `guest`.
- Allergies, diet and the household are never sent to these routes. `PUT /me/week` refuses a body that carries them.

Private resources and DELETE require `X-Kucino-Profile` matching the session cookie. This precondition prevents stale tabs from acting on a replacement profile. It cannot select an identity. For mutations require same-origin, `X-Kucino: recipe` and JSON for bodies. Session writes require a UUID `Idempotency-Key`. Reuse exactly the same body on retry. Handle 401/403 by closing private views, 404/410 by withdrawing that edition, 409 by reviewing concurrent changes, 422 by correcting invalid input and 429 by backing off. Media uses a separate registered path and policy. Production requires real authentication, tenant enforcement and reviewed retention and rights policies.
