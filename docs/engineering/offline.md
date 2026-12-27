# Offline cooking recovery

## Scope and handoff

On 21 December 2026 UTC Codex (GPT-6, sessions task) began the client recovery module on `feature/immersive-recipes` from `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2`. This covers CK-03 through CK-07 in the local demo. The merged PR #1 baseline contained documentation only. The current working tree includes the transactional store and API. No other offline client was present. No release authorization, deployment, real identities or paid services. Remote deployment triggers remain unknown.

Scope includes `apps/mobile/offline.ts`, client helpers, pure shared timer logic under `packages/domain`, a compatibility wrapper at `apps/api/storage/timers.ts`, tests and this handoff. The lead session owns the HTTP client, browser shell, service worker, connectivity, UI and release evidence. Independent review remains pending.

Use only synthetic profiles and recipes. Test time bounds and server compatibility before extracting the shared timer logic. Test progress, explicit finish, retries, conflicts, expiry and storage failure before implementation. Check real browser encryption, restart and cleanup. Principal risks are stale clocks, lost acknowledgements, cross-account reads, simultaneous tab writes and silently overwriting a queued finish.

## Timer recovery and guided quantities

The app stores an offline intent before sending it. Unacknowledged requests retain their original UUID, revision and body for every retry. Start, reset and resume actions may include `observedAt` in estimated server epoch milliseconds. `elapsedMs` includes the active interval through that observation. The server bounds the observation to the last 24 hours and never sets a longer deadline than starting at receipt. A subsequent queued pause or reset ends the preceding active interval. The store projects expired timers from detached rows, preserving the recorded remaining time at the last start so a delayed, valid pause can be replayed. No timer writes history or verifies that food is cooked. An older already-prepared intent without an observation retains legacy receipt-time behavior.

The guide warns about divergent wall and monotonic clocks, marks uncertain timer readings for manual checking, and restores keyboard focus after a server action. Step references identify the scaled whole-recipe totals, with preparation notes and optional items. Follow the step text for partial amounts. The preflight list derives from the same pinned snapshot.

## Edition withdrawal

A 404 or 410 on an edition or cooking session withdraws the matching ID and version. Remove that edition’s cached detail, drafts, bookmarks, card and visible history, dismiss any open guide for it, and keep other meals available. A queue keeps processing the other versions after this response. A refreshed profile contains the complete visible catalog. Reconcile against it on reconnect and check individual sessions missing from the active list, even if another meal still has pending changes. A user who remains completely offline can retain an authorized snapshot until the local grant expires. Instant remote takedown for a disconnected client is unavailable.

## Profile lifecycle

A cookie authenticates the actor and the tab supplies the expected account via `X-Kucino-Profile`. All private reads, writes, retries and reset require both to match. The server never uses the supplied header to choose an actor. The client closes private views and forgets only its own encrypted generation after rejection. Tabs with BroadcastChannel share the reset signal. Browser history restores reload their grant. Without channel support the server still enforces the precondition on each request.

Reset requires a network response. A failed or offline request preserves the existing profile and local progress and leaves the retry available. Successful reset revokes the cookie and forgets the profile in that browser. A response lost after server commitment is reconciled by the next profile check. The server erases that profile's history, except cooking tied to the pantry ledger ([session store](session-store.md)). Production retention and erasure remain open.

## Acknowledging an offline finish

A confirmed meal can remain queued after a reload. The open guide shows Awaiting sync until the matching session, recipe ID and edition appear in confirmed history. Reconnect replays the stored intent. Retry sync is available after transient transport failures. A conflicting revision displays Progress changed and waits for the cook to choose whether to reload the saved steps. The cook must confirm again after discarding an obsolete finish. Closing the guide unsubscribes it. The queue survives dismissal.

Run `tests/e2e/connectivity.spec.ts` with the shipped service worker enabled. The first case disconnects at step 1, reloads the offline page at step 2, finishes after explicit checks, reconnects and verifies exactly one meal after another reload. The second sends an independent step change through the local API and verifies that conflicting offline completion records no history.
