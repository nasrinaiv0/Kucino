# Review request: redesign, photo console and in-app video

For Codex or another authorized agent that did not write this code. Nobody has independently reviewed it. Read [AGENTS.md](../../AGENTS.md) first.

- Pull request: [#3](https://github.com/nasrinaiv0/Kucino/pull/3), draft, branch `claude/wonderful-newton-7jushj` into `feature/immersive-recipes`. Review the current head and record its SHA.
- Author: Claude, frontend lead. The owner asked for the redesign and, on 22 December 2026, told Claude to make the native video change, which is normally Codex's.
- History and reasons: [change journal](change-log.md), from the first Claude entry on.
- Rules: report findings, do not merge, deploy, sign, publish or push to this branch without the owner's word.

## Set up

Node 24.22 or later. Run these from a clean checkout.

```sh
npm ci --ignore-scripts
npm run build
npm run check
npm run test:e2e -- --project=chromium --trace off
python3 -I tools/photos/test_fetch.py
```

The end-to-end tests stub YouTube. Requests they cannot reach outside are harmless.

## 1. Changed pictures and models (please confirm)

`content/bindings.json` pins every file the app may show. This pull request changes all 184 model and picture pins that existed: the models and pictures of 9 dishes and of 83 ingredient lines. It adds 96 pins for three new recipes (section 2). No existing recipe text or version pin changed. The author accepted these pins, so they need a second person.

The models come from the [C++ food forge](../../tools/forge/README.md), added on 23 December.

List them:

```sh
git diff origin/feature/immersive-recipes...HEAD --stat -- content/bindings.json content/previews content/cooked content/raw
```

Compare one, old then new:

```sh
git show origin/feature/immersive-recipes:content/previews/adobo.webp > /tmp/adobo-before.webp
```

- [ ] `node tools/bindings.ts` after a build writes `build/bindings.candidate.json` identical in content to `content/bindings.json`.
- [ ] Each dish picture shows the dish and only ingredients its recipe lists. Meat looks cooked.
- [ ] Each ingredient picture shows that ingredient, whole and not cropped.
- [ ] `node tools/forge.ts --verify` reports that all 70 models match, or explain the difference in compiler, processor or Blender version. Dishes and ingredients can be checked apart: `cooked --verify` needs no Blender.
- [ ] No ingredient was added, removed or renamed in a dish, and `python3 -B tests/asset-raw/test_raw.py` and `python3 -B tests/asset-cooked/test_cooked.py` pass.
- [ ] The foods sculpted again look right to someone who cooks with them: tomato, prawns and milk, and everything listed in [Sculpted in Blender](../../tools/raw/README.md#sculpted-in-blender).
- [ ] `tools/forge/main.cpp` rejects bad input before using it. It runs only on the build machine and reads only files from this repository.
- [ ] All pictures come from `tools/previews.ts`. The live 3D dish lands in the same place when it replaces the picture.

## 2. Sinigang without pork (food safety, content, server)

The owner asked for beef, chicken and lamb in place of pork, to respect culture and belief. The author wrote the recipe and safety text, which is normally Codex's.

- [ ] `content/recipes/sinigang_{beef,chicken,lamb}.json`: amounts, steps, allergens and safety notes are right in all three languages. Beef and lamb say 63°C (145°F) and a 3 minute rest, chicken 74°C (165°F).
- [ ] The pork recipe is unchanged. Compare its pins with the base branch.
- [ ] The source credit is still true: the text says Kucino replaced the pork.
- [ ] `apps/api/catalog.ts` and `apps/api/media.ts` (Codex's files): the three ids are registered next to sinigang and nothing else changed.
- [ ] The sheet says "Kucino does not check for halal or kosher. Look for it on the label." Decide whether that wording is enough. Fish sauce, tamarind paste and MSG are not checked either.
- [ ] The chosen meat is kept on the device (`apps/mobile/meats/choice.ts`). It can hint at religion. Since the planner it is sent with each plan request so the right version is priced (`apps/mobile/plan/wish.ts`); the server must not store or log it. Decide whether that is acceptable or whether the planner should price pork dishes another way.
- [ ] The seven new tutorials in `content/videos.json` show the named meat and no pork. The author checked titles, channels and that embedding is allowed, and did not watch them.

## 3. Photo console (security)

`npm run console` serves a page on this computer where the owner changes dish photos. Code: `apps/console`, shared checks in `tools/photos.ts`, tests in `tests/unit/console.test.ts`. It writes to `content/photos` and can run one fixed build command.

- [ ] It listens on 127.0.0.1 only and is not reachable from the app or its API.
- [ ] Every API call needs the start-up key. The key stays in the address fragment and out of logs and requests to other sites.
- [ ] Host and Origin checks stop another website, including by DNS rebinding.
- [ ] Uploads: size, pixel and type limits hold, metadata is stripped, and bad files leave nothing behind.
- [ ] File names, dish names and the manifest cannot escape the photo folder.
- [ ] Photos can be read on this computer without the key. Decide whether that is acceptable.
- [ ] Two uploads at once, or a crash mid-write, cannot lose the list.

## 4. YouTube in the iPhone and Android apps (security, privacy, stores)

Before, both apps blocked all outside content. Now the tutorial player may load inside its own frame. Code: `apps/native/ios/{App,Navigation}.swift`, `apps/native/ios/Network.json`, `apps/native/android/{Navigation,RecipeActivity}.java`. Tests and commands: [native notes](native-recipes.md#video-tutorials).

- [ ] Only `www.youtube-nocookie.com/embed/<11-character id>` can open in a frame, and it can never replace the recipe page.
- [ ] The eleven allowed hosts are right. They come from watching the player's requests. Two serve advertising, kept because hiding YouTube's adverts is believed to break its terms. Please check the current terms.
- [ ] Android cannot tell which frame asks for a file, so there the page's own content policy (`apps/api/http.ts`) is what keeps the recipe page away from those hosts. Decide whether that is enough.
- [ ] Offline workers still get no outside access.
- [ ] YouTube asks apps to identify themselves in the Referer header ([rules](https://developers.google.com/youtube/terms/required-minimum-functionality)). The demo sends its local address. Choose the production value.
- [ ] Apple's privacy details and Google's data safety form must cover YouTube before release. `PrivacyInfo.xcprivacy` is unchanged.
- [ ] On real devices: a video plays, stops when the app goes to the background, and Back works. Playback may need a second tap, and Android has no full-screen button.

## 5. Chefs, picks and recipe credit (rights, facts)

- [ ] Names and portraits need legal clearance. An open photo licence covers the photo, not the person's name or likeness.
- [ ] An editor checks every statement in `content/chefs/chefs.json`, in all three languages, against a reliable source.
- [ ] The app says the chefs are not affiliated and none of the recipes are theirs. It says recipes are not original and are recreated from the published source credited on each page. Check the wording in `apps/mobile/shell/notice.ts`, `chefs/pages.ts`, `explore/explore.ts` and `detail.ts`.
- [ ] No recipe is described as a chef's own. The sources are Wikibooks, Pellegrino Artusi and Alexis Soyer.
- [ ] Chef's specials are Kucino's picks: adobo, halo-halo, kare-kare and sinigang (`content/shelves.json`).
- [ ] Every photo in `content/photos/manifest.json` has the right author, licence and link, and shows the named dish.
- [ ] A Filipino and an Italian speaker read the new text.

## 7. Meal planner (calculations, prices, privacy, safety)

The owner asked Claude for a planner that suggests dishes from a budget. Its maths, its endpoint and its price file are Codex's areas.

- [ ] `packages/calculation/plan.ts`: whole-centavo sums with exact fractions, packs rounded up, a child as half an adult portion, a range at its larger end. Check the rounding and the ranking (fits first, then how many it feeds, then price).
- [ ] `apps/api/plans.ts` and `packages/contracts/plan.ts`: input limits, the 8 KB body cap, the demo session check, and that a typed line is read and thrown away, never stored or logged.
- [ ] `content/prices.json`: 35 ingredients have a price with publisher, date and link; 7 have none. Prices come from different weeks and some from one shop. Choose a proper source before release.
- [ ] `content/meals.json`: which meal each dish suits and how many it feeds are Kucino's estimates.
- [ ] `packages/domain/ask.ts`: an allergy with no food named stops every suggestion; "halal" and "kosher" only leave pork out and say nothing is certified. Decide whether that wording and behaviour are safe enough.
- [ ] The plan and the person's wishes (budget, household size, foods avoided) stay in the browser's storage until "Start over". Decide whether that needs a notice or a shorter life.

## 6. Not verified by the author

- Nothing ran on an iPhone, iPad or Android device, or in Safari.
- The iOS app code was checked for syntax, not compiled, because that needs a Mac.
- Speed was measured only in a software renderer. Adobo is the heaviest dish.

## Report back

Add a dated entry to the [change journal](change-log.md) or a review on the pull request with: reviewer and tool, SHA reviewed, commands and results, then findings as `file:line`, what goes wrong, how to reproduce it, and severity (blocks release, should fix, minor). State which boxes above you checked and which you could not. An unchecked box is not a pass.
