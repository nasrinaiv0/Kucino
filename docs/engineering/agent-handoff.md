# Coding-agent handoff / execution record

For the interactive recipe implementation in [PR #2](https://github.com/nasrinaiv0/Kucino/pull/2), start with [the active handoff](CONTINUE.md). The owner assigned this feature to Codex including visual design, motion, models and accessibility. [Change history](change-log.md) and `npm run handoff` cover human decisions and file inventories respectively.

Use this template for each scoped implementation PR. Both agents read root AGENTS.md; Claude reads CLAUDE.md. This is not an assignment to a running agent.

- Objective / issue / owner decision:
- Accountable lead (Codex or Claude), actual executing agent/model/session, independent reviewer:
- Repository, base branch/SHA, work branch, current head, PR:
- Existing relevant implementation/PRs and evidence recovered:
- Scope, affected paths and contracts, excluded work:
- Cross-agent dependency, contract owner, agreed handoff:
- Assumptions, risks, provider/license/legal gates:
- Isolated sandbox and synthetic fixtures:
- Remote triggers, cost/release safeguards and separate authorizations:
- Implementation order and acceptance criteria:
- Tests run (exact command, revision, results/artifact links); missing/skipped/failing:
- UI evidence (actual route, device, viewport, theme, SHA) versus concept references:
- Migration evidence (if any): exact hashes, previous schema, fresh/upgrade, isolation, backup/restore, rollback/recovery:
- Native build evidence (if any): SDK/toolchain, build command, artifact checksum, signing state, install/launch:
- Independent review findings/resolution and exact-head CI:
- Remaining blockers, decisions and owner actions:
- No merge/deploy/migrate/sign/publish/live execution/cost without separate authorization.

## Initial handoff

Architecture PR #1 is a proposal. At the original baseline the repository contained planning documents only. Prioritize foundation, recipe catalog/library, cooking sessions, then planner/discovery as described in the delivery roadmap. Recheck live branch state first. Codex owns authoritative domain/API and release controls; Claude owns visual/interaction implementation. Both must honor contract and independent-review boundaries.
