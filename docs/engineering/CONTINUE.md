# Kucino handoff for coding agents

Read [AGENTS.md](../../AGENTS.md) first (and [CLAUDE.md](../../CLAUDE.md) if you are Claude), then this page. History is in the [change journal](change-log.md), oldest first: read the last entries.

## Where the work is

- Current work: draft pull request #6, from `claude/wonderful-newton-7jushj`. Check its head and checks on GitHub before anything else.
- The web copy is at kucino.nasrinai.com. A push builds a preview; a merge to `main` publishes.
- Waiting for review: [review-request.md](review-request.md), newest sections last. Nobody independent has reviewed it. Do not approve your own work.
- The owner wants the apps in the App Store and Google Play. What stands in the way is below.

Do not merge, deploy, sign, upload to a store, spend money, migrate production data or use real user data without the owner's word. The repository is public: no names, addresses or keys in it.

## Open, most urgent first

| What | Where to look |
| --- | --- |
| Food facts nobody qualified has checked (allergies, vegetarian, halal, menu recipes) | [compliance.md](compliance.md#do-these-first) |
| Privacy policy and contact address; rights to the recipe book, pictures, logo, icons, halal mark, voice, chefs' names and faces | [compliance.md](compliance.md#do-these-first), [credits.md](credits.md) |
| Phone apps: store accounts, the app id, signing, a first build by Apple's tools, a real database for the live site | [native-recipes.md](native-recipes.md#build-workflow) |
| Never run on a real iPhone or Android phone: glass, voice, backup, speed, screen readers | [native-recipes.md](native-recipes.md#platform-runtime-gate), [platform-checklist.md](platform-checklist.md) |
| Machine-translated and helper-translated texts no native speaker has read | [review-request.md](review-request.md) |
| The public site keeps saved dishes and history only until its server restarts, and shows no shared totals | [change journal](change-log.md) |

## Work on it

1. Check `git status`, the branch and the last commits. Keep other people's changes. No force push, no amending shared commits.
2. `npm ci --ignore-scripts`, `npm run build`, `npm run check`, then the browser tests ([README](../../README.md#test-it)). After changing front-end code only, `node tools/build.ts --web` is enough.
3. Browser tests start their own server on port 4173. Stop yours first, or set `KUCINO_URL` to another loopback address. `CHROMIUM` and `WEBKIT` can name the browser to use.
4. A changed recipe, model or still must be pinned again: run `node tools/bindings.ts`, compare `build/bindings.candidate.json` with `content/bindings.json` and look at what changed before accepting it. A changed recipe needs a new version.
5. New English text needs Filipino and Italian in the code (`t(en, fil, it)`) and the other languages in `apps/mobile/locales`; a test fails for a missing one.
6. Append to the change journal what changed, how it was checked and what was not. `npm run handoff` writes a local inventory.

## Background

The first stage (nine 3D recipes, 20 to 22 December, pull requests #2 and #3) is recorded in [its scope record](immersive-recipes.md), [evidence](../evidence/b9d5afe/README.md), [offline](offline.md) and [storage](session-store.md).
