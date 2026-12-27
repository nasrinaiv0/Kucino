# Local cooking session store

## Scope and handoff

- FND-02, LIB-01 and CK-01 through CK-07 for the isolated recipe demonstration. Codex (GPT-6, sessions task) owns SQLite persistence, migrations, domain checks, tests and this record. The lead session owns HTTP, identity, the shared contracts, calculations, offline storage and overall verification. Independent review pending.
- Worktree `feature/immersive-recipes` started at `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2` from main. The merged architecture PR #1 had a documentation-only tree, no previous schema, no reviews or CI runs reported. External deployment triggers remain unknown. No remote writes, production migrations, paid actions, real accounts or customer data.
- Paths include `apps/api/store.ts`, `apps/api/storage`, `db/migrations`, `tests/storage` and this file. Use the shared cooking and recipe shapes plus the authoritative scaling package. Node 24 built-in SQLite and disposable, synthetic fixtures only. The demonstration uses a local file or in-memory database. Real accounts, encrypted managed storage, external consumers, production rollout, release and retention policy need separate work and review.
- Test first. Verify creation and compatible upgrade, permissions and isolation, stable snapshots, transitions, timer recovery, confirmed finish, exact inventory, concurrency, failures, backup and restore. Check the types and run the integrated suite. Key risks include stale device writes, changed entitlements, ambiguous quantities, partial writes and leaking private notes.

## Operating boundaries

The demo server creates `.cache/recipes.sqlite` under its private directory. The store creates a new file with POSIX mode `0600`, rejects a symlink at that path and leaves permissions on existing files unchanged. Use a trusted directory with mode `0700`. SQLite is unencrypted here. Keep all data synthetic. Opaque demo profiles are managed separately by the HTTP layer. The store only needs the authenticated subject ID. It never accepts that ID from a request body.

The server supplies a published version and the shared scaling result. The store checks the scale, preserves the full snapshot and hashes canonical JSON with SHA-256. A trigger protects the snapshot and a read checks its digest. The digest detects accidental drift. Someone with arbitrary access to the file could alter both data and digest. Every content read, mutation and successful replay checks the current entitlement for that owner and pinned version. Lists omit unavailable versions. Unpinning remains possible after revocation. A saved recipe, active session and completed history row have distinct identities.

Each write acquires a SQLite writer reservation with `BEGIN IMMEDIATE`. Sessions advance by one revision per accepted change. A stale mutation returns `revision_conflict` with the current revision. Command receipts use the owner, operation and UUID plus a hash of the command, including the expected revision. A matching retry returns the latest authorized state without repeating the mutation. Changing the command under the same key conflicts. A second key for an identical confirmed finish returns the original terminal state. Other terminal edits conflict. Clients should keep the same payload and key when an acknowledgement is lost.

Timer deadlines use UTC milliseconds anchored to the monotonic process clock. Each timer runs independently of playback and session pause. Read requests project the remaining time without writes. At restart a running timer uses its stored deadline, bounded by the last saved time and remaining duration. An offline pause can supply the remaining time at the pause, bounded by the previous start or resume. A reset creates another generation. Completion and abandonment cancel outstanding timers. A clock discrepancy across restarts still needs client review. Expiry never verifies a safety check, advances a step or confirms a meal.

Finishing requires explicit confirmation, valid actual portions and all critical steps checked. A single transaction writes the terminal session, private history, optional stock movements, receipt and local outbox. The outbox retains opaque event IDs and references. It contains no notes, ingredient payloads or recipe text. This demo has no publisher or external delivery worker.

The optional pantry path is exercised with seeded test data only. Exact scaled amounts must match the confirmed portions. A stock record specifies an ingredient, unit and integer increments per unit. BigInt arithmetic rejects any conversion requiring rounding. Optional, ranged, unitless and unspecified lines, missing stock and insufficient stock return `pantry_conflict`. One movement per session line debits only the matching owner's stock. SQLite performs the debit after a successful movement insert, so an ignored duplicate cannot deduct twice. Failed changes roll back together. The cook can review the discrepancy and explicitly finish without inventory changes.

"Erase my data" (`forget` in `apps/api/store.ts`) removes the owner's bookmarks, outbox events, cooking events, sessions and history. The pantry ledger is append-only, so a cooking that took from a pantry stays, without its notes. No screen takes from a pantry yet.

## Schema and recovery

The baseline had no executable schema. Version 1 creates the core tables and version 2 adds stock and movements. There is no destructive backfill. Verify `sha256sum db/migrations/*.sql` from the repository root. Keep applied scripts immutable.

| File | SHA-256 |
| --- | --- |
| `001-sessions.sql` | `b1bd2bc9fa5067a297ca1db91a18a097a1cae94e39617e90c010f14d3f3c866b` |
| `002-pantry.sql` | `16a57f2790a33fcb108b8d7cc4a4b28dd20aa77b6cb7ce5cdd96c6961c951a3f` |

1. Stop the demo before an upgrade. Keep the database and the separate profile mapping private. Capture the current application ID, user version, applied checksums, per-owner counts and integrity results. For an existing store expect application ID `1263878961`, `PRAGMA integrity_check` returning `ok` and no rows from `PRAGMA foreign_key_check`.
2. Use the Node SQLite backup API to copy the database to a new file in a private directory. Close the source after the backup promise resolves. Keep a separate protected copy of the matching profile mapping for the isolated demo. Retain the originals. Never copy only the database file while a writer or recovery journal may still be active.
3. Rehearse on a disposable copy. The store opens and applies outstanding scripts in order in one transaction. It checks the application ID, version, checksum history, schema definitions, foreign keys and SQLite quick check. Unknown, inconsistent and future schemas fail closed. A writer may block other writes during startup, and integrity checks scan data. The busy timeout is 1.5 seconds. Use a maintenance window for this demo and avoid mixed-version writers.
4. After opening, verify version 2, both checksums and the full integrity and foreign key checks. Compare bookmarks, sessions, history, movement totals, command receipts and outbox event IDs with the pre-upgrade record. Confirm that retrying an acknowledged finish preserves the history count and stock. Review restored demo profile access separately.
5. On failure, stop writes and preserve the failed file and any recovery journal. An unsuccessful migration rolls back automatically. Restore a verified backup into a separate directory and use its matching application version and isolated profile mapping. Run the same checks before switching the demo to the restored copy. After new writes, restoring an older backup loses acknowledgements. Reconcile them first and prefer a reviewed forward repair. No down migration is supplied.

## Verification on 21 December 2026 UTC

The local working tree was based on `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2`. Linux, Node `24.22.3`, SQLite `3.54.1`. This record covers the scoped development checks. See [the overall handoff](immersive-recipes.md) for the integrated candidate and release gates.

- `node --test --test-isolation=none tests/storage/*.test.ts` passed 32 tests. `node --test tests/storage/*.test.ts` also passed all three files. `npm run typecheck` passed. `node_modules/.bin/biome check apps/api/store.ts apps/api/storage tests/storage` passed.
- `npm test` initially encountered a sandbox denial when binding the loopback HTTP server. With loopback access, 65 tests passed with zero skipped on the then-current integrated tree.
- Disposable files covered the fresh install, actual v1 script with two owners' bookmarks, upgrade, rollback of a blocked expansion, drift detection and backup restore. Both bookmarks survived upgrade. Restoring a v2 SQLite backup preserved both owners' state, one completed history, one active timer, two debits, command receipts and event IDs. The restore exercise was limited to SQLite.
- Two workers on independent connections raced identical finishes, differing intents and two sessions competing for the last stock. The competing sessions produced one confirmed result and one recoverable conflict. A child process terminated with `SIGKILL` after an acknowledged finish and during another transaction. Reopening preserved the first transaction, discarded the second and passed integrity checks. Tests also covered owner isolation, revocation, stale writes, playback independence, clock changes, invalid quantities, ignored duplicate inserts and injected outbox failure.
- Remaining gates include independent review, exact-head CI, real authentication, encryption, retention and deletion, tested production backup operations and a delivery worker with retry and deduplication. These tests do not establish production or food-safety approval.
