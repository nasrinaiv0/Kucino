# Kucino handoff for coding agents

Start with [AGENTS.md](../../AGENTS.md) and the [scope and ownership record](immersive-recipes.md). Use [the running journal](change-log.md), [frontend acceptance](../design/frontend-quality.md), [worldwide gates](worldwide.md), [native](native-recipes.md), [storage](session-store.md), [offline](offline.md) and [recipe rights](../../content/recipes/README.md). This is an isolated technical evaluation. Codex was assigned this entire feature by the owner. No production approval, credentials, signing, store submission, deployment, merge, paid compute, destructive migrations or real user information.

## Resume without losing changes

1. Inspect the current remote PR, reviews, changes and CI. Base is main at e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2. Work on feature/immersive-recipes. Fetch and fast-forward only if clean. Check `git status --short --branch`, `git log --oneline --decorate -8` and `git diff --stat main...HEAD`. Preserve new work. Never reset, amend shared commits or force push.
2. Use Node 24.22 or newer within major 24. Run `npm ci --ignore-scripts`, `node tools/assets.ts`, `npm run typecheck`, `npm test`. The local HTTP tests need loopback. See the latest checkpoint below before expecting a web build. Browser automation requires Chromium and Playwright WebKit. No global installation of shared Astra tools inside this repo.
3. Keep changes reviewable. Append the objective, rationale, changed paths, test results, known gaps and next action to change-log.md. Use `npm run handoff` for a machine-generated inventory of committed, staged, working and new paths against the base. The ignored .cache/handoffs directory is local. A human-readable summary and essential transferable evidence belong in Git. Check for secrets and ignored build outputs before staging. Commit, push to the existing draft PR and verify its exact head when authorized. The owner requests all project changes preserved in PRs. Use one consolidated report from the [Kucino reviewer](../../.codex/agents/kucino_reviewer.toml). Do not self-approve.
4. Record screenshots, commands, commit and hardware together. Linux WebKit and SwiftShader cannot certify iOS or Android. Keep the feature under review until the missing acceptance evidence is present.

## Initial checkpoint at 22:23 UTC on 21 December

The API, contracts, offline recovery, migrations, native evaluation projects, catalog, authoring tools, 65 original source GLBs, static previews, browser controls and 3D renderer are in the tree. No production integration. The app entry point, full styling, library navigation, cooking UI, verification runner and definitive evidence still need connecting at this checkpoint. The test files define the expected UI contract. Finish those and run the full suite before marking anything ready. See subsequent entries for changes.

- Entry modules live in apps/mobile. Connect Kitchen in data.ts to Detail, Viewer, the library, recipe settings and guided cooking. Preserve recipe versions in the URL, server-authoritative snapshots in cooking, and private profile IDs outside URLs. API lives at 127.0.0.1 port 4173. Native shells share that origin.
- Run the importer again after changing any model. Regenerate derived previews with `npm run previews` from the final packed GLBs. Bind each approved scene to its recipe digest so edits fail safely. Validate all 84 ingredient lines and phone, tablet, desktop, landscape, RTL and enlarged text. Model texture and triangle counts alone do not demonstrate mobile performance.
- Complete the ADR, requirements, API, roadmap and frontend QA updates. Check disk, CPU and mobile SDKs on the actual host. Resolve remaining device, accessibility, safety, cultural and legal review before release.

## Checkpoint policy and active review

The active review is [draft PR #2](https://github.com/nasrinaiv0/Kucino/pull/2). Commit 5f9f3906eb4902e80d02f146d7ee6ec716d0190a preserves the foundation. The owner requests a push of all in-scope local changes to this PR before remaining resources fall below 5%. Monitor any available limit indicator. If the percentage is unavailable, checkpoint at every meaningful change, immediately on a low-resource warning and before yielding. Capture unfinished work as a clearly labeled draft with the exact failed or pending checks, never as a verified result. Keep secrets, disposable databases, shared tooling and private logs out of Git. Check branch, remote SHA and active PR first. No signing, deployment, force push or merge.

GitHub at the first push showed no workflows, environments, Pages, registered deployments or checks. The integration could not list repository webhooks (HTTP 403). No external deployment safety guarantee. Local verification remains necessary.
