# Offline cooking recovery

## Scope and handoff

On 21 December 2026 UTC Codex (GPT-6, sessions task) began the client recovery module on `feature/immersive-recipes` from `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2`. This covers CK-03 through CK-07 in the local demo. The merged PR #1 baseline contained documentation only. The current working tree includes the transactional store and API. No other offline client was present. No release authorization, deployment, real identities or paid services. Remote deployment triggers remain unknown.

Scope includes `apps/mobile/offline.ts`, client helpers, pure shared timer logic under `packages/domain`, a compatibility wrapper at `apps/api/storage/timers.ts`, tests and this handoff. The lead session owns the HTTP client, browser shell, service worker, connectivity, UI and release evidence. Independent review remains pending.

Use only synthetic profiles and recipes. Test time bounds and server compatibility before extracting the shared timer logic. Test progress, explicit finish, retries, conflicts, expiry and storage failure before implementation. Check real browser encryption, restart and cleanup. Principal risks are stale clocks, lost acknowledgements, cross-account reads, simultaneous tab writes and silently overwriting a queued finish.
