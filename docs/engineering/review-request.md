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

`content/bindings.json` pins every file the app may show. This pull request changes all 184 model and picture pins that existed: the models and pictures of 9 dishes and of 83 ingredient lines. It adds 96 pins for three new recipes (section 2). No existing recipe text or version pin changed. The author accepted these pins, so they need a second person. Five halo-halo ingredients (mung, chickpeas, kaong, nata and ube jam) were rebuilt once more on 26 December, which changed ten of these pins again.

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
- [ ] The sheet says "If you eat halal or kosher, buy meat with that mark on its label. Kucino cannot check it." Decide whether that wording is enough. Fish sauce, tamarind paste and MSG are not checked either.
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
- [ ] A Filipino and an Italian speaker read the new text.

## 7. Meal planner (calculations, prices, privacy, safety)

The owner asked Claude for a planner that suggests dishes from a budget. Its maths, its endpoint and its price file are Codex's areas.

- [ ] `packages/calculation/plan.ts`: whole-centavo sums with exact fractions, packs rounded up, a child as half an adult portion, a range at its larger end. Check the rounding and the ranking (fits first, then how many it feeds, then price).
- [ ] `apps/api/plans.ts` and `packages/contracts/plan.ts`: input limits, the 8 KB body cap, the demo session check, and that a typed line is read and thrown away, never stored or logged.
- [ ] `content/prices.json`: 35 ingredients have a price with publisher, date and link; 7 have none. Prices come from different weeks and some from one shop. Choose a proper source before release.
- [ ] `content/meals.json`: which meal each dish suits and how many it feeds are Kucino's estimates.
- [ ] `packages/domain/ask.ts`: an allergy with no food named stops every suggestion; "halal" and "kosher" only leave pork out and say nothing is certified. Decide whether that wording and behaviour are safe enough.
- [ ] The plan and the person's wishes (budget, household size, foods avoided) stay in the browser's storage until "Start over". Decide whether that needs a notice or a shorter life.

## 8. Glass kit and a looser security policy (security, dependencies)

The owner chose `@moerat/liquid-glass` 0.1.0 as the glass kit for the web and Android ([ui-kit.md](../design/ui-kit.md)). Claude added it. Two of its needs touch the security policy that Codex owns, so both changes are small and both need a yes or a no.

- [ ] `apps/api/http.ts`: `worker-src` went from `'self'` to `'self' blob:`. The kit builds its drawing worker from its own code as a blob. This also lets any script already running on the page start a worker from a blob. `script-src` is unchanged, so no new script can be loaded.
- [ ] `apps/api/http.ts`: `style-src` now also allows one stylesheet by its SHA-256 hash, the one the kit writes into the page. `'unsafe-inline'` was not added. `tests/e2e/glass.spec.ts` fails if the browser reports any policy violation, so a changed kit cannot pass unseen.
- [ ] The package: one maintainer, first published 19 December 2026, no dependencies of its own. Claude read the built code for network calls, `eval` and storage use and found none; it checked the download against the registry's hash. That is a reading, not an audit. The version is pinned exactly.
- [ ] `apps/mobile/shell/liquid.ts` is the only file that imports the kit. If the answer is no, removing the one call in `shell/material.ts` returns every surface to the glass the page draws itself, and both policy lines can go back.
- [ ] `tools/build.ts` changes the kit as it is bundled: six numbers in its scene file are set to zero so it draws no line around a surface (owner direction: no rims or borders). The build stops if a new version words them differently.
- [ ] `@iconify-json/mingcute` 1.2.10 (icons, development only, Apache 2.0) replaced `@phosphor-icons/core`, and `@fontsource-variable/google-sans-flex` 6.0.0 (OFL 1.1) replaced Fraunces. Both need confirming.

Known limits: the kit's drawing catches up one frame after the window is resized; text on its glass was measured at 4.5:1 or more over black and over white, in Chromium only; nothing was measured on an Android phone, where speed is the open question.

## 9. Voice while cooking (privacy, permissions, safety)

The owner asked for spoken instructions that obey "pause" and "continue". Claude built the page side. The app side (speech and listening on the device) is in `apps/native` and is listed with the native work.

- [ ] `apps/mobile/voice/driver.ts`: the page sends orders to the app (`speak`, `pause`, `resume`, `stop`, `listen`, `deafen`) and reads its reports from a `kucino-voice` event. Every report is checked field by field before use. Text heard is capped at 80 characters, compared with short word lists and dropped; the last question stays on the screen beside its answer until the next one or the next step. It is not stored, logged or sent to the server. Please confirm nothing else on the page can read it.
- [ ] Listening starts only when a person presses "Talk to Kucino", is never remembered for the next visit, and is switched off when the guide closes. The web page still may not use the microphone (`Permissions-Policy: microphone=()` is unchanged), so a browser reads aloud but never listens.
- [ ] The app must do speech-to-text on the device only. If a phone can only do it by sending audio away, the app should report `unavailable` and the page then says so. This is the app's promise to keep, so please check the native code against it.
- [ ] `apps/mobile/voice/controls.ts`: a spoken "next" follows the button's rules. It cannot pass a safety step that is not ticked, and it cannot finish a recipe. A spoken "pause" pauses the reading only, never a cooking timer. Tests: `tests/e2e/voice.spec.ts`, `tests/unit/voice.test.ts`.
- [ ] `apps/mobile/voice/heard.ts`: while the app is reading, only "pause" is obeyed, and command words that are in the sentence being read are ignored, so the app's own voice cannot command it. The Filipino and Italian command words were written by a non-native speaker.
- [ ] Store forms and permission texts for the microphone and speech recognition are Codex's and legal's to write.

## 10. Filters and categories (content truth, shelf data)

- [ ] `tools/shelves.ts` now gives each dish `minutes` and `meals`. `minutes` is preparation plus cooking, and only where a recipe publishes both; today one recipe does. It is a way to browse, not a statement about food safety. `meals` is read from the planner's `content/meals.json`, so if that file changes shape the shelf build must follow.
- [ ] Five kinds of dish (salad, snack, bread, pastry, drink) are in the list with no recipe. They are named once, in words, as "not in the collection yet" and are never a control. Please confirm a recipe shelved under one of them shows up by itself; that path was not exercised.
- [ ] A dish that does not state a fact is never a match for it, and the group says how many dishes that leaves out. Difficulty is unknown for 5 dishes and "Served" for 1.
- [ ] "Hide ingredients" matches words in ingredient lists. Its note says it is not an allergy check and not a guarantee. It is kept for the visit only and never written to the address.
- [ ] Explore has no chef filter, because no recipe is a chef's. Dishes that a chef cooks too are in section 30. "Chef's specials" keeps its note that no chef made or approved them. The Chefs page filters people by country and cooking, from fields already in the profiles; "Country" there is where the chef works.
- [ ] `apps/mobile/explore/address.ts`: filter choices live in the address. Only short plain words are read back, and values that are not on offer are dropped.

## 11. New light and the take-apart motion (performance, contract)

- [ ] `content/bindings.json`: the pins of the stills in `content/previews` changed, because every still was rendered again under the new light. The models themselves did not change in this step.
- [ ] `apps/mobile/viewer/stage.ts`: the frame clock is capped at 50 ms a frame (`LONGEST_FRAME`). A device steadily under 20 frames a second would see the opening run longer than its 0.9 s. Please judge the cap on a real low-end phone.
- [ ] `apps/mobile/viewer/depart.ts`: a cooked part is treated as a sauce if it is flat, broad and low. A hint per part in the scene contract would replace this guess; that contract is yours.
- [ ] `apps/mobile/viewer/glass.ts`: `thinly()` stops glass flashing white while turning and may cost about 3% of a frame on the heaviest dish. Measured only in a software renderer.
- [ ] Under reduced motion a second canvas (hidden from assistive technology, no pointer events) sits after the 3D canvas for under a second while the two states cross-fade.

## 12. The apps around the page: behaviour, voice, iCloud, build workflow (native build, privacy, CI)

Claude wrote these at the owner's direct request. Native build configuration, permissions, CI and store compliance are Codex's, so please treat all of it as a proposal. Details are in [native recipes](native-recipes.md).

- [ ] **Nothing was compiled for iOS, run on a device, signed or uploaded.** The Swift was type-checked against stand-in modules in `tests/native/apple`, which are not Apple's SDK. The Android APK and bundle compiled here and bundletool accepted the bundle.
- [ ] `.github/workflows/native-build.yml`: started by a person only, read-only token, unsigned unless `sign` is chosen. **It has never run.** The two action commit ids were read with `git ls-remote` by the helper that wrote the file; the author could not check them again from this session. `ubuntu-24.04` and its Java 21 are from memory, and `macos-26` from a GitHub issue. Please verify all four before the first run, and decide who may start a signed run (a protected environment is suggested).
- [ ] New permissions: Android `RECORD_AUDIO` and a `<queries>` entry for speech; iOS `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription`. Speech is recognised on the device only; please confirm that on each platform, and the wording of the two iOS reasons.
- [ ] `apps/native/ios/Cloud.swift`, `CloudOrder.swift`, `apps/mobile/shell/cloud.ts`: iCloud key-value copy of saved recipe ids, language, theme and accent. Off until a build carries the entitlement and the `KucinoCloud` key. **Nothing of the planner (budget, household, foods to avoid) and not the meat choice may go in**; the Swift side refuses any other key. Please check this against App Review guideline 5.1.3 and the privacy answers for the stores.
- [ ] `apps/native/android/Shell.java` and `apps/mobile/shell/phone.ts`: the Android app hands the page one private message port. The page accepts it only when the message has no window and no origin. Please review the sender check on both sides.
- [ ] `apps/native/android/sign.sh`, `apps/native/ios/archive.sh`: secrets arrive by name, are written to a private temporary folder and removed on exit. Please review before any real key is used.
- [ ] Deprecated calls the Swift uses because nothing newer could be compiled here: `SFSpeechRecognizer` with `installTap`, and Android's `createOnDeviceSpeechRecognizer` needs Android 12.
- [ ] Still open from the [platform checklist](platform-checklist.md): both apps open `http://127.0.0.1:4173`, the Android target is 35 (36 is expected by the stores), the outside-link list in `apps/native/assets/sources.txt`, and the Android version code is always 1.
- [ ] The apps list three languages (`CFBundleLocalizations`, `knownRegions`, Android `res/values-*`), while the page now offers more. The store listing and the permission texts need the same languages.

## 13. Languages (content, fonts, right to left)

- [ ] `apps/mobile/locales/*.json` are **machine translations** that no native reader has checked. English, Filipino and Italian are written by hand and stay in the code. A language appears in the picker only when its file is complete.
- [ ] Words for a language are fetched when it is chosen, and so are the letters for alphabets beyond Latin (`tools/build.ts`, by `unicode-range`). Both are kept for offline use after the first use, not before.
- [ ] Recipes, chef pages and planner prices are in English, Filipino and Italian only. In any other language the app's words change and the recipe text stays English.
- [ ] Right to left: back and onward arrows turn round and corner positions follow the reading direction. Swiping between dishes and the photo carousel is not mirrored.
- [ ] Names filled into a sentence (a dish, a filter word) are not inflected, which reads oddly in languages with cases.

## 14. The halal mark (content, law, religion)

The owner asked for a halal mark on every halal dish. The mark says **"Halal-friendly"**, never "certified", and it is Kucino's own drawing. The rule and the list are Claude's and need a knowledgeable person's yes before release.

- [ ] `content/halal.json` gives each ingredient one word: `fine`, `certified` (meat and stock: buy it certified), `label` (soy sauce, fish sauce, vinegar, MSG, tamarind paste, ube jam, ube ice cream and leche flan: check for alcohol or gelatin), `differs` (shrimp and shrimp paste: not every school allows them) or `never` (pork). **A Muslim scholar or a halal authority should read this list.** So far nobody has.
- [ ] `packages/domain/halal.ts`: a dish gets the mark only when every ingredient is listed and none is `never`. A new ingredient that nobody has listed stops the build. The published result is 11 of 12 editions: all but the pork sinigang.
- [ ] The owner supplied the mark and chose its place: the words alone, white on dark and green on light, in the lower right corner of a dish's card and the lower left of the dish on its page, with "Halal-friendly" among the facts. **On a card it says "HALAL" with nothing beside it, so it can be read as a certificate.** Legal and a halal authority should decide whether that is acceptable in each market. The picture's author and licence are not known.
- [ ] Pressing the mark on the recipe says what the recipe lists, what to buy certified, which labels to check, and that this is not a certificate.
- [ ] Photos and videos are by other cooks. The titles of the photos of marked dishes name no pork, and the pork sinigang's photos are never shown with a marked version. What is in the pancit photos cannot be told from their titles.
- [ ] Law: the Philippine Halal Logo belongs to the Halal Board (Republic Act 10817), and other countries have rules of their own on using the word. Legal should confirm "Halal-friendly" is allowed in each market and store listing.
- [ ] Kosher has no mark. It also depends on mixing meat and milk, on fish and on supervision, which an ingredient list cannot show.

## 15. Talking with Kucino while cooking (safety, privacy, AI)

- [ ] `apps/mobile/voice/{ask,answer,talk,scene}.ts`: spoken questions are matched against short word lists on the page and answered from the recipe, the current step and the timers. There is no language model, no network request and no stored speech. The answer to "is it cooked" or "what temperature" is always the recipe's own safety text after "I cannot see your food". It never says that food is done, safe or free of an allergen.
- [ ] A spoken order can start a timer, only for a length that was clearly said or that the recipe gives. It cannot stop one. "Timer started" is said after the server has it.
- [ ] Amounts are the server's own measurements, read out. Where a name fits two ingredients, both are read.
- [ ] iOS: the recognition hint in `Voice.swift` changed from `.confirmation` to `.dictation`, since whole questions are now expected. Untested without a device.
- [ ] The Filipino and Italian questions and answers were written by a non-native speaker.
- [ ] **PersonaPlex was asked for by the owner and is not connected.** See [the note on it](personaplex.md) for why, what it would cost to try, and what has to be true first.

## 16. The planner's second version and the optional model reader (calculations, privacy, AI)

- [ ] `packages/calculation/plan.ts`: a day's menu shares one shopping list, so packs are rounded up once for all dishes. "One shop saves" is the difference between that and buying for each dish alone. Check the sums, and the new orders `cheapest` and `home`.
- [ ] `packages/contracts/plan.ts` changed: `budget` may be `null` until the first message is read, and `home`, `sort` and `allow` are new. `POST /v1/plans/generate` is still in memory only, still needs the demo session, and still stores nothing. **There is no limit on how often one session may call it.** With a paid model behind it, that has to be added first.
- [ ] `apps/api/{reader,model-reader}.ts`: the model is off unless `KUCINO_READER=model`, `ANTHROPIC_API_KEY` and `KUCINO_READER_MODEL` are all set. None is set anywhere, no request was ever made to a real model, and the tests use a stand-in for the network. What is sent is the typed line and the names of foods Kucino knows. What comes back must fit a strict schema, a food must be one that was sent, and anything else falls back to the rules.
- [ ] The model may add an allergy, a food to avoid or a halal question. It cannot take one away, and cannot set a budget, a price or an amount. Check `joined` in `reader.ts`.
- [ ] Privacy: nothing is sent before the person presses "Allow" for that company by name, and Settings of the planner can take it back. The provider's own retention terms need a legal reading and a line in the privacy policy.
- [ ] Dependency: `@anthropic-ai/sdk` 1.25.0 and eight packages under it, on the server only. One of them, `fast-sha256`, is under the Unlicense.

## 17. The welcome, simpler screens and themes (content, sessions)

- [ ] `apps/mobile/intro`: the lines are spoken by the device's own voice after a press. The Filipino and Italian lines were written by a non-native speaker.
- [ ] `apps/mobile/guide.ts`: closing the cooking sheet in the middle of a step now sends `pause`. Timers go on running, and Home offers to continue. Confirm that this fits the session rules.
- [ ] Shorter warnings: please read the allergy, temperature, halal, chef and privacy texts as they are now. Their meaning was meant to stay the same. The old wording is in the diff.
- [ ] `apps/native/ios/CloudOrder.swift`: `palette` joins the closed list of what may be kept in iCloud. It holds one of three words. The launch screens and the Android window behind the page stay in Cozy's colours whichever theme is chosen.

## 6. Not verified by the author

- Nothing ran on an iPhone, iPad or Android device, or in Safari.
- The iOS app code was checked for syntax, not compiled, because that needs a Mac.
- Speed was measured only in a software renderer. Adobo is the heaviest dish.

## Report back

Add a dated entry to the [change journal](change-log.md) or a review on the pull request with: reviewer and tool, SHA reviewed, commands and results, then findings as `file:line`, what goes wrong, how to reproduce it, and severity (blocks release, should fix, minor). State which boxes above you checked and which you could not. An unchecked box is not a pass.

## 18. Phone apps: icons, links and new orders (native build, security)

Added on 26 December.

- [ ] `apps/native/assets/sources.txt` grew from 13 to 122 addresses, written by `tools/links.ts` from the content files. The apps compare whole addresses and ask before opening the browser, as before. Please confirm that every price and photo source may be opened from the app.
- [ ] Two new orders from the page: `touch:done` and `awake:on|off` (`ShellOrder.swift`, `ShellOrder.java`). Each app lets the screen sleep again when its page reloads or fails.
- [ ] Android keeps the address of the page that was left in its saved state, and opens it only if `Navigation.isPage` accepts it.
- [ ] iPhone: `Assets.xcassets` is new in the Xcode project and in `build.sh` (`actool`, then a merge into `Info.plist`). It was written without a Mac, so it is unproven.
- [ ] Still yours: Android target level 36, and web files inside the apps.

## 19. Languages (content safety, legal)

- [ ] 71 machine-made catalogues in `apps/mobile/locales`. Native readers are needed before any is offered in a shop, beginning with the allergy, temperature, halal, consent and price lines.
- [ ] Recipes and safety notes appear in English inside those languages. Decide whether a market may be opened with that.
- [ ] `t()` puts catalogue text on the page as text, never as HTML. Please confirm.


## 20. The owner's picture library (rights, content)

- [ ] The pictures look made by an image model, and nothing in the library says how, by whom or under what terms. The app calls them "AI image made for Kucino" on the owner's word. The owner confirms their origin and the right to publish them: they are in this public repository.
- [ ] Names, countries and main ingredients of 108 dishes in `content/menu/dishes.json` were written from general knowledge and the pictures. An editor checks them, first those with more than one country.
- [ ] No coming dish carries a halal mark, a price, a time or a recipe. The pork pictures of adobo and kare-kare were never shown, and on 29 December the owner sent pictures made for the recipes, with chicken and oxtail. Somebody should look at them once more: both dishes carry the halal mark.
- [ ] Some of the pictures show a cook's face. If they are not of real people, nothing is needed; if any is, their consent is.

## 21. Layers on the 3D food (please confirm)

- [ ] The twelve cooked models and their stills changed, and with them their pins in `content/bindings.json`. `node tools/forge.ts cooked --verify` rebuilds them to the same bytes.
- [ ] `tests/asset-cooked/test_cooked.py` now names which foods wear drops. Its limits for size, overlap and watertight parts are as they were.

## 22. The hosted copy (security, privacy, architecture)

The owner asked to see Kucino in a browser. A merge to `main` publishes to `kucino.nasrinai.com` through the Vercel project that was already connected. It is a demonstration, not the production service of `docs/architecture.md`.

- [ ] `guard()` in `apps/api/http.ts` accepts a list of host names for the hosted copy, and requires `https` for their origin. On a computer nothing changed.
- [ ] `HostedProfiles`: the profile id is a hash of the random 256-bit key in the person's cookie, so any server can answer and none keeps a list. Leaving clears the cookie but cannot cancel a copied key. Any well-formed key opens an empty profile.
- [ ] A cooking session another server started gives 503, not 404, because the app drops a dish that is gone.
- [ ] Data is in memory and is lost at a restart. Real users need the database first, and a privacy policy.
- [ ] The request limit counts per server, not per person.
- [ ] Models and stills are public files with content digests as names. `retire()` does not reach them: withdrawing a dish needs a new deployment.
- [ ] `modelBytes()` accepts a packed answer. Size and SHA-256 are still checked on what arrives.
- [ ] Chef names and portraits, the halal mark and all food-safety text can now be read by anyone with the address, before the reviews in sections 2, 5 and 14.

## 23. Only the owner's pictures (content, rights)

- [ ] The 54 dish photos from Wikimedia Commons are out of the app, at the owner's word. They stay in this public repository's history, with their credits.
- [ ] The 11 chef portraits also came from Commons and are still shown. The owner has been asked whether they go too.
- [ ] `focus` in `content/menu/pictures.json` was chosen by looking at each of the 340 pictures. It moves the view and changes nothing in a picture. Opened large, every picture is whole.

## 24. Nutrition and allergens (calculations and food safety, Codex's domain)

The owner asked Claude for these directly. Nobody qualified has checked them.

- [ ] `content/allergens.json`: what each ingredient contains or may contain. The most important list here. It covers the eight allergens our recipes can hold, not every regulated one (for example mustard, sesame, sulphites, celery and shellfish other than shrimp).
- [ ] `content/nutrition.json`: the USDA food chosen for each ingredient, the weight of one piece or spoon, and the share that is eaten. The per-100 g values are copied by a tool. The rest is estimated.
- [ ] Seven foods are counted as a similar one (`similar`): chickpeas in syrup, leche flan, horseradish, red mung beans, oxtail, green papaya and ube ice cream.
- [ ] A serving is a batch divided by the "feeds" number of the planner where the recipe gives none. The card says so.
- [ ] Raw weights are used. Water lost, fat rendered and sauce left in the pan are not modelled.
- [ ] Rounding: energy and sodium to 10 (to 5 under 50), grams to 1. Is this right for each market? It is not a regulated nutrition label and does not claim to be one.
- [ ] The wording of the notice and the disclaimer, in every language, before a release.

## 25. Glass like iOS (interface, with two build changes in Codex's domain)

- [ ] `tools/build.ts` no longer patches the glass kit. It is bundled as published, version 0.1.0, exact.
- [ ] `npm run typecheck` now runs `tsconfig.json` (server, tools, tests) and `tsconfig.web.json` (the app). Both are as strict as before.
- [ ] `apps/mobile/shell/lens.ts` and `finger.ts` capture a finger on the tabs and on rows of choices. Up and down still scrolls. Please try it with a screen reader and with one hand on a small phone.
- [ ] Speed, heat and contrast on a real Android phone. Nothing here could measure them.

## 26. Sharper pictures (pins and download size)

- [ ] Every still in `content/previews` was drawn again, larger, from the same models. Their pins in `content/bindings.json` changed with them. No model, recipe or price changed.
- [ ] `content/menu` grew from 32 to 80 MB. On the web, pictures load only when they come into view. Inside the iOS and Android apps they would all be part of the download. Please decide whether the apps should fetch them from the web instead.
- [ ] Heat and battery on a real phone with the 3D dish at three pixels for each point (`PIXELS` in `apps/mobile/viewer/stage.ts`).

## 27. Allergies, favourites and balanced macros in the chat (food safety, calculations and privacy, Codex's domain)

The owner asked Claude for this directly. Nobody qualified has checked it. **An error here can hurt someone, so please read this section first.**

- [ ] `packages/domain/said.ts` and `allergens.ts`: how a typed allergy is read, in English, Filipino and Italian. The rule is to leave out too much rather than too little. The tests hold about 90 ways of saying it (`tests/unit/my-food.test.ts`). Please add your own.
- [ ] A dish is left out when an ingredient has the allergen, may have it, or is not in `content/allergens.json` at all. This runs on the server, on every plan, also for a dish picked before.
- [ ] Only nine allergens can be checked (section 35 added nuts). Any other food someone is allergic to stops all dishes. They come back when the person says so, and "I cannot check … Read every label." comes with them.
- [ ] Kucino never calls a dish safe or free of anything. The wording needs a qualified reader in every language.
- [ ] `packages/calculation/macros.ts`: "balanced" is protein 10–35%, carbs 45–65% and fat 20–35% of the energy, the ranges for adults of the US National Academies. They describe a whole diet, not one dish, and they do not fit children, pregnancy or an illness. A day menu adds one adult serving of each dish. It says "estimated" and "Not medical advice."
- [ ] Privacy: allergies are health data. They are kept on the device under `kucino-food`, apart from the plan, and never go to iCloud. They travel to Kucino's own server with each request and are not stored or logged there. "Erase my data" and taking them off in the sheet remove them.
- [ ] If the owner turns the language model on, a typed allergy reaches that company as part of the message. The consent text names the company. Should it name allergies too?
- [ ] Store forms: both stores ask whether an app handles health data. The answer changes with this.

## 28. The sound of the introduction (licences, and one line on the server)

- [ ] `apps/mobile/voice/recorded.ts`: a late or failed recording must never talk over the device's voice.
- [ ] `apps/mobile/intro/room.ts`: what happens with a phone call or a hidden page on an iPhone. Only Chromium was tried. The silent switch should mute it.
- [ ] `apps/mobile/voice/narrator.ts`, shared with the cooking page: a line that ends while a pause is on its way counts as read, and Continue goes to the next. On an iPhone this matters most when the last word of a step is paused on. Please try it on a device, since a skipped safety line would be worse than a repeated one.
- [ ] `apps/api/server.ts` now serves `mp3`, and `tools/build.ts` adds the sounds to the files kept for offline use.
- [ ] Licences in [credits.md](credits.md). That each kitchen recording is CC0 is the statement of the package it came from. It was not checked file by file at its source.
- [ ] Does a store or a region ask the app to say that the voice is synthetic? It does not say so on screen.
- [ ] A native Filipino speaker should listen to the new voice (section 31).

One more for whoever owns the app's calls to the server: `request` in `apps/mobile/data.ts` counts ten seconds in which the app was awake, not ten seconds on the clock. Saving, planning and cooking all go through it.

## 29. Hearts and shared numbers (backend, privacy and storage, Codex's domain)

The owner asked Claude for this directly. It reads existing tables and adds none.

- [ ] `apps/api/storage/popular.ts`: private saves and finished meals become a public total. Product requirements say the library is private and nothing is shared on its own. The totals carry no names, and a number under 3 is not sent. Is 3 enough, and should a change by one be hidden too?
- [ ] Nobody signs in. Clearing the browser makes a new person, so one person can give a dish many hearts. Before the numbers matter there must be real accounts or another limit.
- [ ] The count is worked out on each request, after every save and refresh. There is no cache and no limit of its own. It is quick with the demo's data and was not measured with many people.
- [ ] A hosted copy answers `[]`. Switching this on needs the shared database, its migration and the owner's approval of the cost.
- [ ] `store.forget`: "Erase my data" now deletes the hearts of that profile. Finished meals stay, tied to a profile nobody can open, and still count. What should erasing do to them?
- [ ] Store forms: saved and cooked dishes are used for a total that everyone sees.

## 30. Chefs beside dishes (legal and editorial, before release)

The owner asked for this. Real people now stand beside dishes, so it needs an editor and a lawyer.

- [ ] **The sources were not opened.** Every fact in `known` and `dishes` (`content/chefs/chefs.json`) comes from search results on 26 December 2026. An editor must open each address and confirm it says so.
- [ ] **Is "Specialties" too strong?** The heading and the hat's name "Chef's specialty" are used for any dish a chef has published a recipe for or cooked on television. Gordon Ramsay's beef rendang comes from a television episode (his pad thai was left out: the only article found was a Thai chef's criticism of it). Nobu Matsuhisa's nigiri rests on an article with his tips. Dishes that do not hold up can be taken out of the file, and the hat goes with them.
- [ ] "Also cooked by {name}" stands on Kucino's recipe page. It must not read as if the chef cooked, approved or endorsed this recipe. The chef's page keeps "Not affiliated with Kucino. Not their recipes." The recipe page does not say it beside the name.
- [ ] Naming a living person beside a commercial product: check the right of publicity and passing off for each region, together with the portraits in section 5. A name may also be a trademark, as a restaurant name for example.
- [ ] Some "Known for" names are titles of a chef's own works, such as "Oops! I dropped the lemon tart". They are named and linked, never shown in a picture.
- [ ] `apps/native/assets/sources.txt` and `tests/native/check.py`: the phone apps may now open 26 more addresses. Ten of them, under `dishes`, are for the editor and are not linked in the app yet.
- [ ] The four new texts in 71 languages were machine-translated and not read by a native speaker.

## 31. The new welcome and its music (rights, and a listen)

- [ ] **The voice.** It is "Kitchen Storyteller Mom", designed by the owner in ElevenLabs. Confirm that the owner's plan allows commercial use, and whether a store or region wants the app to say that the voice is synthetic. The Italian recording ends right on its last sound and was let go softly by `tools/voice/cut.py`; listen to "Cuciniamo".
- [ ] **Nobody has listened.** The music was checked by measuring: pitch, loudness, no click where it begins again. A person should hear it under each of the three voices, on a phone's own speaker.
- [ ] The welcome is built on twelve of the owner's pictures, and twelve more on its wall of dishes. They look made by AI and say so on screen. How they were made, and the right to use them in an app's opening, must be confirmed by the owner. People are shown in six of them.
- [ ] No dish in the welcome has pork as a main ingredient in `content/menu/dishes.json`; a unit test holds it to that. The welcome makes no halal claim.
- [ ] What one person downloads for the welcome's sound is now up to 800 KB instead of 450 KB. It is fetched while the door is shown, after the app's own files.
- [ ] `apps/mobile/intro/sounds.ts`: after the last line the chord goes on for 2.6 seconds over the app. On an iPhone, check that the sound stops with a phone call and with the silent switch.

## 32. Dishes in 3D from photographs (rights, download size and serving, Codex's domain)

- [ ] **Rights.** The surfaces of these models are the owner's photographs, which look made by AI. The question in section 23 about how they were made now covers the models too.
- [ ] **What is shown but was never seen.** The outside of bowls and the far side of food are inferred. Is a line about it needed beside "AI image made for Kucino", which stays on the page?
- [ ] **App size.** `content/plated` adds about 91 MB. On the web a dish is fetched only on its own page. Inside the iPhone and Android apps every file would be packed. Decide whether they load it from the network instead, before a store build.
- [ ] `apps/api/server.ts`: `.glb` is served as a plain static file with its length, under the same hashed names and cache rule as the pictures.
- [ ] `apps/mobile/viewer/load.ts` accepts a reply without `Content-Length`, because a proxy may drop it. The SHA-256 from the build is still checked before a model is used.
- [ ] `content/plated/plates.json` pins each file and the photograph it came from. It is not part of `content/bindings.json`, which holds only dishes with a recipe.
- [ ] The tools that measure a photo, Depth Anything V2 Small and MobileSAM (both Apache 2.0) and OpenCV (Apache 2.0), run only when a dish is made. Nothing of them is in the app.
- [ ] Speed and heat on real phones were not measured. Here everything was drawn without a graphics chip.

## 33. The planner for a week (calculation, privacy and allergies, Codex's domain)

- [ ] **`POST /v1/plans/week`** (`apps/api/week.ts`, `packages/calculation/{week,swap,shop}.ts`) chooses up to 28 meals and prices one basket for them. Please check the choice, the pack rounding across days, and `raise`, the smallest budget that would do.
- [ ] **Estimates behind it.** Pears now feed 6 and halo-halo counts per serving. Seven pack sizes have no source, and an ingredient without a price counts as nothing when two weeks are compared. The app shows a "+" behind such totals.
- [ ] **Allergies.** A ruled-out dish is never chosen, and one already planned is flagged. With a fish or wheat allergy one meal a day can stay open, because so few dishes have recipes.
- [ ] **Time.** 28 meals take about 30 ms with nine dishes and about 220 ms with 48, so the search needs another look before the menu grows. The address has no rate limit of its own.
- [ ] **Privacy.** The plan is in `localStorage` (`kucino-week`) as dates and dish names. The server gets the order of days, never dates. Is that right for shared phones?

## 34. The first questions: vegetarian, halal, allergies, country (food safety, privacy, Codex's domain)

The owner asked for this. Before any dish is shown the app asks how someone eats, what they are allergic to and which food they love.

- [ ] **`packages/domain/diet.ts`** decides what suits a vegetarian and what suits halal, from `content/allergens.json` and `content/halal.json`. What nobody has looked at suits neither. Vegetarian here means no meat, fish, shrimp or stock. It does not look at rennet in cheese, gelatine in a bought ingredient or a shared pan. Is that enough, and should the app say so?
- [ ] **`content/menu/diet.json`** says the same of the 112 dishes without a recipe. These are Claude's own estimates of what such a dish usually holds. A person who knows food must check each one, above all the allergens.
- [ ] **Halal** on this screen is a filter, not a certificate. Dishes with pork or alcohol are left out, and a pork dish is shown in its beef, chicken or lamb version. A qualified authority should confirm the rule and the word.
- [ ] **A dish with their allergen stays on the menu** with a yellow sign, after the dishes without one. The plans leave it out, as before. Is a sign enough, or should such a dish be hidden as well?
- [ ] `POST /v1/plans` and `/v1/plans/week` take `diet` (`any`, `vegetarian`, `halal`; `any` when left out) and never choose or keep a dish that does not suit it (`apps/api/plans.ts`).
- [ ] **Privacy.** How someone eats can say what they believe. It is kept in `localStorage` (`kucino-diet`) on this device, is not in the iCloud copy, goes with "Erase my data", and is sent to the server only with a plan. Check this against the health and belief rules of each region and the store forms.
- [ ] A dish hidden by the answer stays in saved dishes and in the planner, unseen, and comes back when the answer changes. A meal that is being cooked can always be finished.
- [ ] The nine new texts in 71 languages were machine-translated. Least sure: Amharic, Basque, Belarusian, Lao, Khmer, Burmese, Odia, Romansh, Sinhala, Zulu.

## 35. 180 dishes from Europe, and a ninth allergy (food safety, rights, download size, Codex's domain)

The owner put nine archives with 900 pictures in their Drive: 180 dishes of 39 countries, five pictures each. None has a recipe yet, so all are "coming soon".

- [ ] **Facts per dish are estimates** (`content/menu/diet.json`, `dishes.json`). Helpers looked at every picture and read them beside how the dish is usually made. Nobody qualified has checked them. Where one was unsure, the dish is left out for vegetarians or people who eat halal.
- [ ] **Vegetarian does not look at rennet or gelatine that is not pictured.** Pizza, fondue and other dishes with hard cheese count as vegetarian. Dishes that are often made with lard, stock or gelatine do not.
- [ ] **Halal here means "can be": no pork and no alcohol pictured or usual.** Wine, beer or spirits in the food make it no. Reindeer, gulyásleves, Cornish pasty, bitterballen and ćevapi are left open and so are not shown.
- [ ] **"Nuts" is a new allergen** in the shared contract (`packages/contracts/nutrition.ts`), and "Shrimp" is now called "Shellfish" on the screen: it always stood for crab too, and now also for mussels, squid and octopus. Its id is still `shrimp`, so saved answers keep working. "Allergic to nuts" now means peanuts and tree nuts both. The older dishes and `content/allergens.json` were gone through again for nuts, by estimate. Mustard, celery, sesame, lupin and sulphites, which European law also names, are not covered: typed as an allergy they stop every dish, as before.
- [ ] **Rights.** The pictures look made by AI, like those before. The same question to the owner stands.
- [ ] **Size.** The 900 pictures add 108 MB to the repository, 196 MB in all, and their small versions about 40 MB to the build. On the web a picture loads only when it comes into view. If the phone apps are to carry the pictures (section 26), this is too much for one download.
- [ ] **AVIF.** The new pictures stay in the format they came in, byte for byte, after a check that they carry no hidden information. `apps/api/server.ts` serves the new type. It needs iOS 16.4 or an Android web view of Chrome 85 or newer; the iOS app already asks for iOS 17.


## 36. The Vegetarian Table: twenty recipes nobody has cooked (food safety, calculation, rights, Codex's domain)

The owner asked for the menu to be made now although it "is not yet finish". Their folder holds the names, two sentences and a drink for each dish, and small pictures. Everything else in `content/menu/recipes` was written by helpers.

- [ ] **Someone has to cook these.** Amounts and method were compared with published recipes, but only as a web search showed them: the recipe sites cannot be reached from the build machine. `checked` names the pages, `unsure` says what the writer doubted. Neither is sent to the app, which says "New recipe. Nobody at Kucino has cooked it yet."
- [ ] **Safety lines** (`safety`) lean on foodsafety.gov, fda.gov and Health Canada where a search showed them: beans boiled hard, egg cooked through, rice cooled fast, sprouts, hot oil, fresh cheese in pregnancy. Baking and boiling times are ordinary kitchen times, never proof that food is safe. Check above all red red (dried peas), pavlova (soft middle), falafel and tempura (deep oil), spanakopita (egg).
- [ ] **Allergens** come from the recipes as written, with bought foods under "may". Sesame, celery and mustard are not on Kucino's list and are named in the safety line only.
- [ ] **Vegetarian** counts on the label of paneer, feta, mozzarella, twaróg and similar cheese (rennet) and of sour cream (gelatine). The recipes say so. Halal is true where soy sauce, bean paste and kecap manis have no added alcohol, which the recipes ask for. These dishes carry no halal mark and are not found under "Halal".
- [ ] **A second kind of recipe.** `packages/contracts/draft.ts` has no 3D ingredients, bindings, cooking session, price or nutrition. Decide whether these become full recipes, and whether `GET /v1/menu/{id}` (public, no account needed, checked by zod) may stay.
- [ ] **Rights.** The menu and its pictures are the owner's; how the pictures were made is still to be confirmed. The words of the recipes are Kucino's own.
- [ ] **Languages.** The recipes are in English, Filipino and Italian. Other languages show them in English. No native speaker has read them.

## 37. "The European Table": 200 recipes from the owner's book (food safety, calculation, rights, Codex's domain)

The owner put their own book in the Drive: 200 dishes, each with a portion, a time, ingredients, steps and nutrition. It says of itself that the recipes are not kitchen-tested and that the pictures are AI-generated serving ideas.

- [ ] **Someone has to cook these.** The English is the book's own, word for word, and was compared with the PDF by a script: no difference. The app says "New recipe. Nobody at Kucino has cooked it yet." and names the book.
- [ ] **Safety lines** (`safety`) are made from the book's own kitchen notes (page 3) and a list of keys per recipe. Which keys a recipe has was chosen by a helper and checked by a second one. Neither is a food authority. Look first at rabbit, blood sausage, tripe, soft egg yolk and custards.
- [ ] **Allergens, vegetarian and halal** in `content/menu/diet.json` now follow the written ingredients and no longer the picture alone. What bought food may hold (stock, bread, pastry, sausage) is under "may". Cheese made with animal rennet still counts as vegetarian.
- [ ] **Nutrition is the book's estimate** per portion, not Kucino's calculation from USDA data. It adds up (4, 4 and 9 kcal per gram) within 45 kcal or 16 %. It is shown with the same "estimate" words. Should two sources stand beside each other in one app?
- [ ] **Amounts for another number of people** are multiplied exactly and then rounded to what a scale or a spoon can show (`packages/calculation/kitchen.ts`): an eighth of a teaspoon, 5 or 10 g. The steps keep the amounts and times of the book. Is that clear enough when someone cooks for 12?
- [ ] **Rights.** The owner supplied the book and its pictures. Please have them confirm that they wrote it or hold the rights: its text is in this public repository.
- [ ] **Languages.** Filipino and Italian were translated by helpers and compared with the English by other helpers. No native speaker has read them. Other languages show the English.

## 38. A wider allergy list (food safety, Codex's domain)

This replaces what sections 35 and 36 say about allergies Kucino does not cover. Kucino now knows fourteen allergies. New: sesame, celery, mustard, lupin, sulphites. "Wheat" is called "Gluten (wheat, rye, barley)" on the screen; its id is still `wheat`, so saved answers keep working. **Nobody who knows food has checked any of this. All of it was made by reading recipes and from general knowledge.**

Check first:

- [ ] **`tools/allergy-facts.ts`, the list `RULES`.** It reads the ingredient lines of the written recipes (English only) and adds what each food holds. Is any line wrong, or any food missing? It never takes a fact away. Tests keep `content/menu/diet.json` in step with it.
- [ ] **The dishes without a recipe** in `content/menu/diet.json`. Their new facts are estimates of how the dish is usually made. No source was opened for them. Twelve got nothing new: khorkhog, chelow kabab, khachapuri, khinkali, laap gai, chapli kebab, mas huni, ema datshi, gulab jamun, künefe, bastani, rasmalai.
- [ ] **Three old mistakes were put right, so there may be more.** Chilli crab and Jaffna crab curry only "might" hold shellfish, and takoyaki (octopus) too. They now hold it. Kranjska klobasa and dakos "might" hold wheat: they hold rye bread and barley rusks.
- [ ] **Gluten.** Barley, rye, malt, beer and Worcestershire sauce count as gluten. Oats and buckwheat are under "may". Is that right for someone with coeliac disease? The words say wheat, rye, barley and not oats, so a dish with only oats says "May contain gluten". Typing "allergic to oats" still stops the plan, because Kucino has no fact about oats alone.
- [ ] **Soy sauce now contains wheat** (it was "may"), also in adobo and pancit. A soy sauce without wheat exists.
- [ ] **Sulphites: contains or may?** Contains: wine, wine and cider vinegar, raisins, prunes, dates, candied peel. May: white and rice vinegar, shrimp, tinned coconut milk, tamarind, pickles, jam, sausages, beer. No amounts are known, and law often counts only above 10 mg a kilo.
- [ ] **"May" for bought food.** Stock, ham, bacon and sausages: celery. Sausages, mayonnaise and spice mixes: mustard. Bread: sesame and lupin. Pasta and pastry: lupin. Is it so wide that people stop reading it?
- [ ] **What the rules do not look at:** traces from a factory, oil, chocolate, plain ham such as prosciutto, dried chillies, olives, tinned beans, and what a step says that no ingredient line does (all steps were searched once for these words and none added anything).
- [ ] **`content/allergens.json`** for the dishes in 3D: vinegar, shrimp, bagoong, tamarind, nata de coco and kaong may hold sulphites, stock may hold celery, spaghetti may hold lupin.
- [ ] **Typed allergies** in `packages/domain/allergens.ts`: new words in English, Filipino and Italian. "Barley" and "rye" now mean gluten. Please try your own.
- [ ] **A recipe kept offline from before the update** says nothing about the five new ones until the phone is online again, at most 24 hours. Is that acceptable?
- [ ] **The plan leaves out more.** Someone who chooses sulphites, celery or lupin loses many dishes in the planner. A message says so.
- [ ] **Safety lines.** Sentences such as "Contains mustard" and "Rye holds gluten" were taken out of the recipes, because the notice on the same page says it. Six hand-written ones that tell which packet to read were kept, and so was "Oats may hold gluten".
- [ ] **71 machine translations** of the allergy words. Least sure: Lao, Khmer, Burmese, Zulu, Amharic, Romansh, Odia, Sinhala, Mongolian, Georgian, Swahili, Kyrgyz, Kazakh. In sixteen Asian languages "rye" is left in Latin letters, because the usual word there also means mustard or is not known. In Chinese the word for mustard can also mean wasabi.

Also from 27 December, for security and privacy:

- [ ] **"Erase my data"** now removes the cooking history too, except cooking tied to the append-only pantry ledger, which stays without its notes (`apps/api/store.ts`, `forget`). It reaches only the server that answers, and the public site may run more than one.
- [ ] **iPhone backup.** The app marks the web store, which holds allergies and diet, as not to be backed up (`keepAnswersOutOfBackup` in `apps/native/ios/App.swift`). It has not been compiled for iOS or tried on a phone.

## 39. Store builds and hearts kept on the device (native, privacy, release, Codex's domain)

- [ ] **`apps/native/store.json`.** Is `com.nasrinai.kucino` the id the owner wants? It cannot change after the first upload.
- [ ] **Store switch.** `KUCINO_STORE` in `apps/native/ios/Navigation.swift` and `for_store` in `apps/native/android/build.py` replace the local test address with the live one. Can any path still reach a local address, plain HTTP or another host?
- [ ] **Target 36 on Android.** Edge to edge, back gesture and large screens were not tried on Android 16.
- [ ] **`ITSAppUsesNonExemptEncryption` is false**, because only standard encryption is used (HTTPS and the browser's own for the offline copy). Is that the right answer?
- [ ] **`PrivacyInfo.xcprivacy` said nothing is collected**, yet hearts and cooked dishes reach the live server under a random number. Since 28 December it declares product interaction (saved dishes and cooking), a user ID and other diagnostic data (the host's record of requests), and the test pins those (section 46). The store form must agree.
- [ ] **YouTube's frame** may reach two of Google's advertising addresses (`apps/native/ios/Network.json`). Does "no tracking" hold?
- [ ] **Two new keys on the device,** `kucino-loved` and `kucino-cooked`. Neither goes into iCloud. A list of cooked dishes can hint at how someone eats.
- [ ] **Reminding the server** (`#remind` in `apps/mobile/data.ts`): one request for each heart it has lost, one after another, at the start. A profile that is no longer this person's stops it.
- [ ] **The workflow** `.github/workflows/native-build.yml` has never run.

## 40. Speed (frontend, Claude's domain; for a reviewer who did not build it)

- [ ] **`apps/mobile/shell/decode.ts` replaces `window.createImageBitmap`** for the glass kit, and only for pictures of this site. Can another library be surprised by it?
- [ ] **`apps/mobile/shell/pace.ts` remembers on the device** that a phone was slow (`kucino-ui-pace`, a time and nothing else). Since 28 December it only decides on the light 3D model, and looks on from the first page. The glass kit is off for everybody. Are its limits right on a real, older Android phone?
- [ ] **The 3D view shows its still picture until everything is ready** (`#ready` in `apps/mobile/viewer/stage.ts`). Is the wait acceptable on a slow phone?
- [ ] **Field numbers.** LCP, INP and CLS were measured only in a slowed browser. Nothing collects them from real people, and doing so would need a privacy decision.

## 41. Settings and "Me" as pages (privacy and identity, Codex's domain)

- `apps/mobile/profile` shows allergies, diet, countries, planned meals, loved and cooked dishes. There is no account: anyone holding the unlocked phone can read it. Is that acceptable, or should allergies and diet be hidden behind a press?
- The line under the page says what stays on the device and what is on the server under a random number. Please check it against `apps/api/store.ts` and `apps/mobile/kept.ts`.
- Allergy and diet answers must not reach iCloud. `apps/mobile/kept.ts` keeps loved and cooked dishes on the device only.
- A paid Kucino is not built. Billing, entitlement and sign-in are Codex's, and the owner has not said what people pay for.

## 42. Pictures behind the dishes, and steam (food safety wording, Codex's domain)

- Steam over a hot dish is decoration. Nothing in the app may read it as "hot enough". `apps/mobile/viewer/airs.ts` says so in one line.
- `tests/unit/backdrops.test.ts` compares each picture's list with the recipe. The list was written by hand; please look at the eight pictures once with the allergens in mind.

## 46. Ready to build for the stores (native build, privacy, store compliance and release, Codex's domain)

The owner asked Claude directly for the bundle, the iPhone app and the upload. All of it is Codex's by AGENTS.md, so please read all of it. Nothing was signed, uploaded or run on a paid machine. The journal entry is "28 December, ready to build for the stores". This section replaces the points about the privacy file and the workflow in section 39.

- [ ] **Xcode has never built the app.** `apps/native/ios/Kucino.xcodeproj` is written by hand. Target, scheme and product are now `Kucino`, the bundle id is in the project, and `Localizable.strings` was added to it. It reads back with the `xcodeproj` library, which is not Xcode. Please run `kucino-ios-verify` or the unsigned GitHub build first and read the whole log.
- [ ] **`apps/native/ios/store_plist.py`** writes the Info.plist of the store app and leaves `$(PRODUCT_BUNDLE_IDENTIFIER)`, `$(EXECUTABLE_NAME)` and `$(PRODUCT_MODULE_NAME)` for Xcode to fill in. Does Xcode fill in all three, and add the icon, the device family and the lowest iOS?
- [ ] **`apps/native/ios/check_ipa.py`** decides whether an IPA may be uploaded. It was tried only on packages made up for the test. `DTXcode` and `DTPlatformVersion` are read as Xcode writes them for 27.2, from memory.
- [ ] **`apps/native/ios/testflight.sh`** follows Vayad's script: `altool --validate-app`, then `--upload-app`, with the key in a folder that ends with the script. Never run. Does `altool` still take an API key this way in Xcode 27.2?
- [ ] **`.github/workflows/native-build.yml`:** `runs-on: xcode-27` and Xcode 27.2 as in Vayad. Signing and the upload both need the branch `main`; the upload needs **sign** and **testflight** ticked. After review of 28 December, both jobs name the protected environment `app-stores` when **sign** is ticked (`environment: ${{ inputs.sign && 'app-stores' || '' }}`), as Vayad does, so the owner approves each signed run. The owner has still to make that environment. Not tried: that GitHub reads the empty name of an unsigned run as no environment.
- [ ] **`codemagic.yaml`:** written from the source of Codemagic's pages on GitHub, read on 27 December 2026, not from the pages and never run. Not read: which Xcode versions and which Python the machines bring. `xcode-project use-profiles` has to find the certificate and profile for `com.nasrinai.kucino` in the team's settings. With `icloud` set to true the entitlements file is passed as a build setting: check that the profile carries the capability first.
- [ ] **`apps/native/ios/archive.sh`** now reads from the imported certificate whether it is "Apple Distribution" or "iPhone Distribution" and passes that name; it used to ask for the first by name. `Glass.swift` now makes its corner with `UICornerRadius.fixed`, which Apple's page for the type lists (read 28 December). Neither has met a Mac.
- [ ] **The AI reader is a server setting** (`KUCINO_READER`, `apps/api/reader.ts`), so "no outside AI company receives anything" can stop being true with no upload. The owner is asked to look at the host before review. Nobody looked at the host from here.
- [ ] **Two forms answered from memory of the consoles:** Advertising ID at Google (No) and Content Rights at Apple (Yes, third-party content, rights for the owner to confirm). Please check both against the consoles.
- [ ] **The build number** is typed by a person (`ANDROID_BUILD`, `IOS_BUILD`). Movo asks Apple for the next free number and Vayad counts runs. Nothing compares it with what a store holds, so a repeated number fails only after the whole build; OWNER.md now says so. Is typing it acceptable, or should it be read from the stores?
- [ ] **`PrivacyInfo.xcprivacy`** now declares Product Interaction, User ID and Other Diagnostic Data, all linked, none for tracking, purpose App Functionality. Allergies and diet are not declared for Apple, because the server neither stores nor logs them, and are declared for Google as processed for a moment. The reasoning is in `store/README.md`. Is "linked" right for data under a random number with no account? Is the diagnostics row right when our code writes no log?
- [ ] **YouTube against "no tracking". Open, and yours to decide.** The player's frame may reach `static.doubleclick.net` and `googleads.g.doubleclick.net` (`apps/native/ios/Network.json`, `apps/native/android/Navigation.java`). Until one of the three ways out in `store/README.md` is chosen, "no tracking" at Apple and "not shared" and the ads answer at Google are not certain.
- [ ] **Android microphone.** A press on "Talk" leads straight to the system's question (`apps/native/android/Voice.java`). Google asks for an explanation in the app first. Not built.
- [ ] **The bundle** is compiled against API 35 and declares 36. Its classes are still named `dev.kucino.recipes.demo`; only the app id was renamed. Is that acceptable for a first release?
- [ ] **Store texts** (`store/listing`) and **both forms** (`store/README.md`): every sentence was written from the code and from `compliance.md`, not from a running phone. The Google rules were read in search summaries only. The review notes say the privacy policy is in the app under Settings; that part is built in another branch and has to be merged first.
- [ ] **Health apps declaration:** Nutrition and Weight Management, nothing under Medical. Is that the category you would choose?
- [ ] **Age:** the texts say Kucino is made for adults, and the Google target audience is 18 and over. Apple's new age questions were answered from a page that could only be read in part.
- [ ] **No lawyer** has read the policy pages, the terms or these answers. The publisher's legal name, address and governing law are open, and the Copyright field is empty because of it.

## 45. Settings, "Your data" and erasing without a connection (privacy and release, Codex's domain)

Built on the owner's direct request, 28 December 2026. No lawyer has read any text named here.

- [ ] **The lines on "Your data"** (`apps/mobile/settings/data.ts`) say what is on the device and what is on the server. Please check each against `apps/api/store.ts`, `apps/api/server.ts`, `apps/mobile/data.ts` and `apps/mobile/kept.ts`, and against the privacy policy once it exists. They must say the same.
- [ ] **Erasing offline** (`Kitchen.leave` and `tellOwed` in `apps/mobile/data.ts`, `apps/mobile/settings/owed.ts`). The device is cleared first. A note `kucino-erase` keeps the random number and a time until the server has answered. `#load` sends the erasing before the first `POST /v1/demo`. Is "before anything else is sent" true for every request the app can make at start? The browser test `tests/e2e/your-data.spec.ts` counts them on one path only.
- [ ] **The note holds the profile number in `localStorage`** for up to seven days. It is the only thing about the person left on the device after erasing. Is that acceptable, and is seven days right?
- [ ] **A key that has ended.** After seven days the cookie is gone and `DELETE /v1/demo` answers 401. The app then says it cannot erase what the server may still hold and gives dpo@nasrinai.com with the number. On the hosted copy the data is in memory and the number is a hash, so nobody may be able to act on such a letter. A real database needs a way to erase by number, or a keeping period. This limit was known before (section 39 and `compliance.md`) and is not solved here.
- [ ] **On the hosted copy erasing reaches only the server that answers.** Unchanged.
- [ ] **The copy of the data** (`apps/mobile/settings/copy.ts`) is made on the device. It holds what `GET /v1/me/bookmarks`, `/v1/me/cooking-history` and `/v1/cooking-sessions` return, not `cooking_events` or `outbox_events`, because no route returns them. The file says so. Is that enough for a right of access, or is a server route needed?
- [ ] **Sharing the copy from the phone apps** uses `navigator.share` with a file. Whether the iPhone and Android web views allow it was not tried on a phone. Where they do not, the text is shown with a copy button.
- [ ] **The voice sheet** (`apps/mobile/settings/sheets.ts`) says only the phone apps listen, on the phone, after "Talk". Please check it against `apps/native/ios/Voice.swift` and `apps/native/android/Voice.java`.
- [ ] **The version row** takes the commit from `VERCEL_GIT_COMMIT_SHA` on the web host and from git elsewhere (`tools/release.ts`). Should the store builds show the store's build number instead of, or beside, the commit?
- [ ] **`docs/engineering/compliance.md` lines 21, 123, 179 and 191** still describe the old Privacy part and `apps/mobile/settings/privacy.ts`, which no longer exists. They were left for whoever owns that file.
- [ ] **Words in 71 languages** for every new text are missing. Until then those texts are in English there, the erase sheet included.

## 44. Legal pages (legal documents and store compliance, Codex's domain)

The owner asked for these directly on 28 December 2026, so a coding assistant wrote them. Legal documents are Codex's by AGENTS.md. **No lawyer and no second reviewer has read them.** The map is [docs/legal/README.md](../legal/README.md).

- [ ] **Read the four texts** in `content/legal/documents.json` against the table of claims in docs/legal/README.md. Is any sentence untrue of the code, or true only on one platform?
- [ ] **Rows marked "code only":** phone backup, the iCloud copy, the microphone and speech on the device. None was tried on a phone, and the policy states them.
- [ ] **"The server does not write it to a log."** True of `apps/api`. What the web host logs was not looked at. The policy says that Vercel records addresses with city and country, that the log it shows us is kept one day, and that no other period is known. This was read in search results only. Is it right, and is it enough?
- [ ] **Allergies and diet:** the policy treats choosing an answer as permission, and names health and belief. Should the first questions ask a separate "yes" (`apps/mobile/diet/steps.ts`)?
- [ ] **Erasing.** The texts now describe this app, not the new settings pages (`work/ux`): a connection is needed, the server is told first, the device is cleared after its answer, and without a connection nothing goes (`apps/mobile/settings/privacy.ts`, `Kitchen.leave` in `apps/mobile/data.ts`). A browser test erases for real (`tests/e2e/legal.spec.ts`). Is anything left on the device or the server that the erase page does not name?
- [ ] **Requests by e-mail.** The texts say a person can ask `dpo@nasrinai.com` for a copy or for erasing, and that Kucino may not be able to tell which rows are theirs. Today it never can, since rows hang on a number worked out from the cookie. Is saying so enough where a law gives a right to a copy?
- [ ] **"A copy of your data"** says there is no button for one today, points to "Me" and to the e-mail address. The new settings pages bring "Download a copy"; the texts must follow in the same release.
- [ ] **"How your information is protected"** is new: HTTPS only, the cookie's marks, the number worked out from the key, nothing loaded from other addresses. It is the one place a text says "encrypted". The live site was read on 28 December: plain HTTP answered 301 to HTTPS with `Strict-Transport-Security`. Is every sentence of it true on the host?
- [ ] **The AI reader "is switched off today".** True only while the three settings of `apps/api/reader.ts:23-26` are not all set on the live project. Nobody looked. Look before publishing, and make it a release rule: no reader setting without a new policy version first.
- [ ] **Store forms must agree with the policy.** It says the server keeps saved and cooked dishes under a random number tied to a cookie, and that allergies and diet are sent with each plan and not kept. `apps/native/ios/PrivacyInfo.xcprivacy` now declares a user ID, other user content and product interaction, each for the app to work, linked and not for tracking, and `tests/native/check.py` holds that. Are these the right three kinds for a random number in a cookie, and is "linked" right? Google's Data safety form and health declaration are not filled in; allergies and diet belong there as sent with a plan and not kept.
- [ ] **"No tracking" beside YouTube.** The policy says YouTube "may load Google's advertising services" after play. The phone apps let two advertising addresses through inside the video frame.
- [ ] **The terms set no governing law, no place for disputes and no limit of liability,** and say so. Is the responsibility section safe to publish as it stands?
- [ ] **The terms and the first answer of help say Kucino "is not a medical device"** and gives no medical or nutrition advice, for Google's health rule. The store description needs the same sentence and does not have it.
- [ ] **`tools/host.ts`:** four new routes send `/privacy`, `/terms`, `/delete-data` and `/support` to their files. The layout was made on one machine and the routes were there; nothing was run on the host. Every page there still answers "noindex, nofollow". Do the stores accept a policy page that search engines are told to skip?
- [ ] **`apps/api/server.ts`:** `staticFile` now maps the four short addresses to their files (`publicFile` in `packages/domain/legal.ts`) and serves `.json`, for `licences.json`. The guard in `apps/api/http.ts:56` still refuses a page other than `/` to a visit that comes from another site, on the local server only.
- [ ] **`tools/build.ts`:** the legal texts are a part of the code that is not in the first load, and that part is added to the offline list after the size check. Does anything else now slip past the check the same way?
- [ ] **Licences:** `tools/licences.ts` leaves out `zod` and the AI company's kit because they run on the server only. The Apache text for the icons comes from `content/legal/apache-2.0.txt`, since the package has no licence file. Right?
- [ ] **The pin:** `tests/unit/legal.test.ts` holds one SHA-256 for each text. The texts were never published, so these first fingerprints may still be replaced until the owner says yes. They were replaced once, after the review of 28 December.
- [ ] **Nothing waits any more:** the unit test excuses no name and no browser test is skipped. When the new settings pages are merged, five texts must be rewritten for them (docs/legal/README.md, "Whoever merges the new settings pages").
- [ ] **One message for two things:** erasing after the cookie ended while the app was open fails with "No connection. Try again." (`apps/mobile/settings/privacy.ts:33-38`). The texts say so. Should the app tell the two apart?
- [ ] **Five links at the end of Settings** (`apps/mobile/settings/papers.ts`): Privacy policy, Terms of use, Erase your data, Licences, Help. Is "Erase your data" beside the button "Erase my data" clear enough for a store reviewer who looks for the way to delete?
- [ ] **Both mailboxes** are unconfirmed, and every text sends people to them.
- [ ] **Languages:** the legal texts are English only. The app says so in the person's language. Above the English text it now lists each button the text names beside the words the app shows for it (`apps/mobile/legal/names.ts`). The public pages have no such list.
- [ ] **After a second check, 28 December** (a reader who tried the texts in a browser). Changed in the texts: the country sent with a plan (time zone, else language), what YouTube learns after play, balanced macros in every list, what "Me", "AI Plan", "Planner" and "Settings" each show, a part about e-mail, a connection that breaks off while erasing, the app and each browser having their own data, and no claim that people wrote or checked the Filipino and Italian. Read each against docs/legal/README.md.
- [ ] **Android says what listening does before the microphone question** (`apps/mobile/voice/controls.ts`, `apps/mobile/voice/told.ts`): one line, "Continue" and "Not now", shown until it has been accepted once on the device. It is the page's doing, not `Voice.java`'s. Is that enough for Google's rule on a disclosure before a permission, and does it come first on a real phone?
- [ ] **Two store requirements are still open in the policy:** no sentence that providers give equal protection, and no keeping period for the server or the host. Neither can be written without the host's agreement.

## 50. Settings after review: erasing, iCloud and what a row shows (privacy, Codex's domain)

The legal pages are merged into this branch, so the rows of Settings open them. Review of 28 December found eleven faults; the eight that had to be fixed are, each with a test.

- [ ] **iCloud is emptied before the server is told** (`apps/mobile/shell/cloud.ts`, `forgetCloud`). A note `kucino-cloud-empty` stays until iCloud has answered. A start that finds it empties the copy before reading it. Is the order right, and should the Swift side confirm the write?
- [ ] **A lost erasing is said once** (`kucino-erase-lost`, `tellLost` in `apps/mobile/settings/erase.ts`): when a start finds the note older than 7 days, or the server answers 401 or 403 to it. The words are those of the sheet for a device the server no longer knows.
- [ ] **One case reads worse than it is:** the server erased, but its answer never arrived. The next start gets 401 and the person is told the server "may still hold" their data. The app cannot tell the two apart. Could `DELETE /v1/demo` answer the old key once more with "already erased"?
- [ ] **Two new notes are not named in the privacy policy:** `kucino-cloud-empty` and `kucino-erase-lost`. The policy speaks of "a few notes the app keeps for itself" and of the one note of an erasing. The texts are pinned and were not changed here.
- [ ] **The copy waits 4 seconds for the server**, not 10, and the file says when that part is missing.
- [x] **Done afterwards:** a second open tab is told that the data was erased (a message `{ erased: number }` on the channel `kucino-demo-profile`, before the old one), and the search hint is "Find".
- [ ] **The privacy policy says something the code does not do.** It reads "The country your device’s time zone belongs to … This comes from the time zone setting." `placeOf()` in `apps/mobile/plan/wish.ts` knows three time zones (Manila, Rome, London) and otherwise sends the country of the browser's language. "Your data" now says "a country taken from your time zone or language". The pinned legal text in `content/legal/documents.json` was not changed here and has to follow.
- [ ] **"Your data" still has five lines.** Each is true of the code as read on 28 December; the two about a plan became one, and "Kucino never asks where you are." stands alone. It names what a plan sends in general words ("what you asked for, your answers and allergies, the hour and a country"), not field by field; the policy has the list.

## 47. The last 110 recipes (food safety, allergens and halal, Codex's domain)

(Sections 43 to 46 belong to work that is still on other branches.)

- [ ] **Raw or soft:** nigiri (raw fish), bibimbap and sukiyaki (raw egg), khachapuri and egg hopper (soft yolk). Each names who should not eat it. Is that enough, or should the firm way be the only one?
- [ ] **Raw eel** in unagi: its blood is harmful until heated through. 63 °C comes from secondary sources. Would ready-grilled eel be the better recipe?
- [ ] **Sure or maybe:** chestnut, candlenut and pine nut count as nuts; mustard greens as mustard. Peanut, celery and mustard stand under "may" for ground spices. These are careful guesses, not read from labels.
- [ ] **Buckwheat** (zaru soba) can cause severe reactions and has no name in the allergen list. Only the safety line warns of it.
- [ ] **Drinks are not counted** in the allergen facts: lassi and ayran hold milk, barley tea holds gluten.
- [ ] **Shrimp, crab and cockles share one name.** Somebody allergic to one of them cannot tell them apart.
- [ ] **Mustard oil** (kosha mangsho, shorshe ilish, rogan josh) is not sold as food in some countries. The recipes say "sold for cooking".
- [ ] **Halal** is marked only where no line holds pork or alcohol and the meat is named halal. Some schools do not eat crab or shellfish. A person who knows the rules has to confirm it.
- [ ] **Khorkhog** is held back. Its recipe is not in this repository.

## 48. Accounts: sign-in by a code, private rows (security, identity, privacy: Codex's domain)

Built by Claude because the owner asked for it on 28 December ("make Kucino available for no sign in but limited access", sign-in by a code "as long as free and secure", "i want the admin email will be stored in vercel environment"). Security and identity are Codex's. **Nothing here was reviewed by Codex, nothing was applied to any hosted project, and accounts are off on the live site** until the owner does the steps below. Please review before that.

**Corrected 29 December (section 57):** a signed-in person is no longer without limits in every case (the owner's settings and plans decide, and the server holds to them where a project is named); there is now a second factor, for the owner console only; and the server reads public settings from the project with the publishable key and no token. The sign-in by a code described here is unchanged.

What there is:

- `supabase/migrations/20261228202144_accounts.sql`: hearts, week plan, cookings, meals, each row locked to its person. Tried on a throwaway Postgres 16 (`tests/storage/accounts.test.ts`, `supabase/tests/accounts.sql`).
- `apps/api/account`: configuration (`project.ts`), the four calls to `/auth/v1` (`auth.ts`), the check of a token against the published keys (`token.ts`), cookies, the brake on codes, rows asked for with the person's own token (`rows.ts`), cooking through the one Store (`kitchen.ts`), and the routes (`door.ts`, `routes.ts`).
- Tests: `tests/integration/account.test.ts` and `kitchen.ts` against a stand-in that signs real ES256 tokens; `tests/storage/account-rows.test.ts` runs the same journeys with the real tables answering. What three independent reviews found is in `tests/integration/account-guard.test.ts`, `account-wear.test.ts` and `account-outage.test.ts`, `tests/storage/accounts.test.ts`, `account-delete.test.ts` and `account-limits.test.ts`, each as the journey that went wrong.
- What the pages may call: [data and API, section 6a](../data-api.md).
- The pages (29 December): `apps/mobile/account` (`steps.ts` the address and the code, `mine.ts` signing out and deleting, `door.ts` who is there and what a guest may keep, `limit.ts` what a guest is told), `apps/mobile/week/{agree,sync}.ts` (one week on two devices) and the hand-over in `apps/mobile/data.ts`. They show nothing where the server says `accounts: false`, which is so until the variables are set. Tests: `tests/e2e/account.spec.ts` against the same stand-in, `tests/unit/{account-door,week-sync}.test.ts`.

Please check:

- [ ] **What stays on a shared device.** Signing out takes the hearts, the week and the meals of the account off the device; what was cooked before signing in, and the answers about food and allergies, stay with the device. The privacy policy still says that there are no accounts: its new version has to go out at the moment accounts are switched on, not before.
- [ ] **The limits of a guest** (20 hearts, 3 planned days) are only told on the device for the week, because a guest's week never reaches the server.

- [ ] **No secret key.** Only the publishable key is read (`project.ts` refuses a secret key and the old all-powerful token). Every row request carries the person's own token. Is anything missing that only a secret key could do? (Nothing was found.)
- [ ] **The token check** (`token.ts`): ES256 and RS256 only, by the project's published keys, issuer, audience `authenticated`, role, expiry, not anonymous. A project that still signs with a shared secret (HS256) cannot be used: everybody would be a guest. Unknown keys are asked for at most once a minute.
- [ ] **No admin, no guest (corrected 29 December, owner: "no guest no admin. Just implement the signing in features").** The admin is gone altogether: the page "Are you the admin?", `KUCINO_ADMIN_EMAIL` (unset it in Vercel if it was ever set; it is no longer read), `admin` in the contract, and the reading of `amr`. The word "guest" and "Continue as guest" are gone from every text in all 71 languages; nobody is asked to sign in when the app opens, and "Not now" under the sign-in leads back. Whoever is not signed in keeps 20 hearts and 3 planned days; the sheet at the limit names it ("You saved 20 dishes", "You can plan 3 days") and offers "Sign in" and "Not now". The two new lines were written by machine in the 71 languages like the rest; no native speaker has read them.
- [ ] **Same answer, same time** for every address on `POST /v1/account/code`: 2.5 seconds, whatever the project answered by then. The brake counts in one server's memory, so several servers each count for themselves. The project's own limits are what holds.
- [ ] **Nothing about an address is said to anybody but the caller who dealt with it.** `too_soon` and `code_old` come only from what this caller did with this address (one ask a minute, five an hour, five guesses in a quarter of an hour). Over all callers an address gets one mail a minute and twenty an hour, and past that the answer is `{sent: true}` with nothing sent; thirty wrong guesses in a quarter of an hour, then `too_soon` for everybody. **Two things others did can still be seen.** (1) Whoever guesses at an address from several places sees by that `too_soon` that others guess at it too. A right code is no longer counted there, so it does not tell that the owner has just signed in. (2) `mail_unavailable`. **The third review found that any `5xx` on sending was taken as "no mail for anybody" for a minute: one address the project cannot mail, asked for once a minute from six places, left 60 of 60 honest people without a code in an hour.** Now only `401` and `404` are taken to hold for everybody (every address is told `mail_unavailable`, for a minute without the project being asked again). A `5xx` or no answer is said for that one sending: the next address is tried all the same, and one code that goes out ends it. An address that was tried within the minute cannot be tried again, so it is answered as its own last try ended, unless a code went out to anybody since. What can still be seen: (a) at the very moment a real outage begins, an address that got its code just before is answered `{sent: true}` while an untried one is told `mail_unavailable`; (b) an address the project cannot mail, asked for a second time within a minute and after somebody else got a code, is answered `{sent: true}` where a real try would have said `mail_unavailable`. Somebody who brings a failure about with an address of their own learns nothing about another address by it (`account-outage.test.ts`). **The price:** while the project really fails with `5xx`, every ask for a new address reaches it (each caller still has ten asks an hour), where it was one a minute before. Always answering `{sent: true}` would close (a) and (b) and take `mail_unavailable` away from the page: please decide. **A decision to check:** the project's own `429` on sending is answered `{sent: true}` as well, because on a host with several servers it is how "somebody asked for this address a moment ago" would get out. The price: when the project's hourly mail limit is used up, people are told "sent" and no mail comes. Only `401`, `404` and `5xx` from the project say `mail_unavailable`, the last for the one sending only.
- [ ] **Locking somebody out** by guesses takes six places at once (thirty wrong guesses in a quarter of an hour at one address) and has to be kept up. It is still possible, and the project's own limit on checking codes is one for all of Kucino, because every call comes from Kucino's server. Codes are 8 digits to make up for guesses counted place by place and server by server. **By asking, it was cheaper than said here before:** four places asking for an address in turn used up its twenty mails an hour, and its owner was told "sent" with no mail coming. Now ten more mails an hour are kept for callers who have not asked for that address this hour, so it takes the four places and ten more, fresh ones, every hour (thirty mails an hour to that address at most). Asking in the same minute as the owner still keeps the owner's mail back for that minute, once a minute for as long as somebody has places to ask from (five asks an hour each). I could not close it: every mail that an attacker causes also carries a good code to the owner, and the project's own limit of one mail a minute to an address is not Kucino's to change.
- [ ] **A wrong and an old code** are told apart only by this server's memory of when this caller asked. The project says the same for both.
- [ ] **A deleted account** leaves tokens that live for up to an hour. Rows are gone and writes are refused by the database. `POST /v1/demo` asks the project whether the person is still there and signs the device out. Between two page loads such a device still reads empty lists. Is that enough?
- [ ] **Signing out and a copied cookie.** On the server that signed out, the sign-in is over at once for every copy (its `session_id` is kept until its last token has run out, and its stay cookie is refused). `DELETE /v1/account` and `DELETE /v1/demo` ask the project first, on every server, and refuse when the sign-in is gone or cannot be checked. **What remains: on another server a copied access token still reads and writes that person's rows until it runs out, an hour at most**, because rows are asked for with the token itself and the database does not know that a sign-in ended. Closing that would cost one call to the project for every request. When the project cannot be told of the sign-out (tried twice, two seconds each), the page hears `ended: false`, and a copied stay cookie goes on working on other servers.
- [ ] **What the project answers.** Each call takes one answer as "no" (`400` on renewing, `403` on "is this sign-in there", `400` or `403` on a code) and everything else it does not expect as "away". The same now holds for the rows: only the codes `PGRST301`, `PGRST303`, `PT401` and `42501` mean "this token is nobody", and a `401` without one of them (`Invalid API key`) is "away". Whether the hosted Data API uses exactly these two `PGRST` codes for a token it no longer takes was not checked on a real project. These statuses are from the public source of Supabase's sign-in server and from the stand-in, not from the hosted project: if the hosted project says "no" with another status, people stay "away" (503) instead of becoming guests. Please check against a real project before accounts are switched on.
- [ ] **Renewal.** A pair that the project no longer takes makes a guest, and the cookies are cleared only when the page opens. This leans on the project giving the same new pair to a second request within ten seconds (refresh token reuse interval).
- [ ] **Made-up stay cookies, and renewals by somebody with an account.** The project sees every renewal as coming from Kucino's server, so its limit on them is one for everybody. What cannot be a refresh token is not read; recipes, the menu, plans and the door never renew; a stay cookie the project refused is not asked about again for ten minutes; after renewals of three different sign-ins got no answer within half a minute nobody waits for the project for ten seconds. Counted, on each server for itself:
  - a stay cookie this server did not hand out: ten refused or braked renewals in a quarter of an hour from one caller, and sixty in five minutes from all callers together, then 503 without the project being asked;
  - a stay cookie this server handed out (at a sign-in or a renewal): six renewals of that sign-in in a quarter of an hour, whoever sends them. Renewals that go well are counted too: before, a caller who dropped the access cookie each time got 400 renewals for 400 requests;
  - sixty renewals in a quarter of an hour from one caller, good or not;
  - a `429` from the project stays counted against the caller who made Kucino ask, and no longer makes everybody wait ten seconds;
  - **found by the third review:** only `400` and `429` stayed with the caller. A `409`, `403`, `422`, `500` or no answer for one person's renewal made everybody wait ten seconds and gave that person's count back, so one sign-in the project answers oddly could keep all renewals off, uncounted. Now every other `4xx` is taken like `429`. A `5xx` or no answer stays counted against the sign-in and the caller as well, that sign-in alone is not asked about again for ten seconds (two and a half minutes after a second failure in a row), and everybody waits ten seconds only when three different sign-ins failed within half a minute. **The price:** somebody alone on a server while the project is away uses up to six of their renewals in a quarter of an hour on it, and is not renewed at once when the project is back: within two and a half minutes as a rule, and within eight at worst (when the six were used up early in the quarter). Three accounts whose renewals the project fails can still make everybody wait, ten seconds for each failure and eighteen failures in a quarter of an hour between them; nobody found a way to make the project fail for a chosen account.
  **The price for people who share an address** (a school, an office, a phone network): on a server that does not know their stay cookie, a neighbour who sends ten dead ones has them told 503 for up to a quarter of an hour, and a device there with a dead cookie keeps it that long. On the server that handed their cookie out they are renewed all the same. More than sixty renewals in a quarter of an hour from one address also meet 503. **The sixty for all strangers together** bound what one server asks the project whatever addresses are used, and can be used up by somebody with many addresses: then people whose cookie this server does not know wait, instead of the project's limit being used up for everybody.
- [ ] **Who a caller is.** Every brake per caller rests on it. Local: the address of the connection. Hosted: the **last** entry of `x-forwarded-for`, never the first, which the caller writes. One IPv6 /64 is one caller, and what is no address is one caller for everybody (`apps/api/account/caller.ts`). The address is written out first: before, `2001:db8::5:…` and `2001:db8::6:…`, two different connections, were one caller, and every IPv4 address written as hexadecimal inside an IPv6 one (`::ffff:cb00:7107`) was one caller with all the others. **This depends on the host writing the address it saw as the last entry.** As I remember Vercel's documentation, it replaces the header with the caller's address; I could not read it or try it from here, and no hosted copy is wired to accounts yet. Behind a host that writes something else last (its own proxy), all callers become one and the brakes one for everybody: safe for the project, bad for people. Please check on the first deployment, before accounts are switched on. Many servers and many real addresses still multiply every count: is a limit in front of the servers (the host's firewall) wanted as well?
- [ ] **Signing out.** The project is told only of a token that was checked on that request, ten times in a quarter of an hour from one caller. A cookie that merely looks like a token, or one that has run out with no stay cookie beside it, is cleared and answered `ended: false`. (Before, 300 made-up cookies were 300 calls.)
- [ ] **The second attack on the tables** (a write that passes every check and is then undone by the caller, 1.8 GB in a minute): every row about to be written is now also counted by sequences, which a rollback does not undo. 512 sequences for everybody, two for each person by their id, 32 MiB an hour. **The number given here before ("one in 65,536") holds for one attacker only.** Several accounts add up, because one can fill a victim's first sequence and another the second: n accounts stop (1 − (255/256)ⁿ)² of everybody. With the migration's own hash on 200,000 random ids I get: 10 accounts stop 0.14 % of all people from writing, 30 stop 1.2 %, 100 stop 10 %, 256 stop 39 %, 600 stop 82 % (the reviewer measured 0.15, 1.4, 11, 42 and 86 %), each account with about 250 requests an hour (510 was said here before, for rows of 64 kB; a row may be 128 kB when it is counted, and 255 requests of 130 kB were measured). Honest crowds meet it too. Taking one long recipe as 1.4 MB: of people who all cook through the same hour, none of 3,000 is refused, 0.5 % of 4,000, 10 % of 5,000 and 42 % of 6,000 (the reviewer: 0.5 % and 44 %). More sequences move these numbers at 8 kB each: the accounts needed grow with the number of sequences on each side. Nothing was changed: **please decide with these numbers** whether blocking matters more than 4 MB, or whether it should be done outside the database.
- [ ] **Found by the third review in the tables, all repaired in the migration, which is still applied nowhere** (`tests/storage/account-limits.test.ts`, and over HTTP against a real Data API on a throwaway Postgres):
  - A row was counted as tried, with its whole size, before the table's own check refused it: two requests of 15 MB filled a person's two sequences. A row over 128 kB is now refused at the top of the row trigger (`23514 too_big`, as the check would have said), before anything is counted. The biggest row a table takes is a cooking with 64 kB of text.
  - The hour of the allowance was cut off in the time zone of the request, and the Data API lets the caller choose that (`Prefer: timezone=Asia/Kolkata`): a second 16 MiB in the same hour. It is now `date_trunc('hour', now(), 'UTC')`. **What else leans on a setting the caller controls, looked for:** every function has `search_path = ''` and names everything in full; nothing reads `DateStyle` or `IntervalStyle`; the sequences count by `extract(epoch …)`, which no time zone moves; "a meal may be a year old" was `interval '1 year'`, which is not the same moment in every zone, and is now 8,760 hours. The role: `still_cooking` lets anybody who is not `authenticated` set a cooking to finished (the owner in the dashboard, `service_role`); a token cannot choose its role unless the project signed it. `cooked_at` without a zone is read in the zone of the request: the caller's own value, within the same bounds.
  - Taking rows away did not hold the person's row first, so "erase" against "delete my account" could end in a deadlock (40P01). A statement trigger before delete on the four tables now holds it. With the two made to take the hearts in opposite orders: no deadlock in either order. Over HTTP, 958 deletions against 3,832 erasures: none failed.
  - `finish_cooking` refused a meal with no id, a bad dish name or bad portions only after the cooking was written (the comment said nothing was left that could refuse it). It is refused at the top now, `23514 wrong_meal`.
  - The comment "what a later migration adds is closed" did not hold for sequences. They are closed now as well, and the comment says what is covered: what the role running the migration makes in `public`, not what another role makes and not another schema.
- [ ] **Not solved: the size of the whole project.** Nothing in the database bounds it, and it takes far fewer accounts than "many": the reviewer had four accounts at once leave 131 MB in the cooking table in 12 seconds, so about fifteen fill the free 500 MB before anything is tidied. Each account is within its own allowance. **What protects the project as a whole is the limit on new accounts**: Supabase's limits on mail and on signing up, and a captcha if the owner turns one on (owner's steps 2 and 7). Somebody has to watch the size (step 6).
- [ ] **Finishing a cooking** wrote the meal before anything was counted, and the history has no allowance: 88,612 refused finishes in a minute each left a meal row behind. Now a meal or cooking that is logged already is looked for before anything is written, the meal is counted on the sequences, and the cooking is written before the meal, because its own trigger refuses before it writes. On a throwaway Postgres 16, 5,000 finishes refused for the meal and 5,000 refused for the allowance leave the history not one byte bigger.
- [ ] **"Delete my account" against a write at the same moment** ended in a deadlock (15 of 150 deletions failed over HTTP). Every write now takes the person's row first (`for key share`, in a statement trigger, before an update holds its own row), and so does `finish_cooking`. With a pause put where the two used to cross, a heart given, a cooking moved on and a cooking finished each meet a deletion in both orders: no deadlock, nothing left, and the late write is refused. **This needs the right to update `auth.users` for the role that owns the functions** (`postgres` on a hosted project). The migration now stops with a plain message if that right or the right to delete is missing, instead of every write failing later. I believe a hosted project gives both and bypasses row level security on `auth.users` for `postgres`; I could not check it. Please check before step 4.
- [ ] **Missing in the tables** (left as they are, by the brief): `finish_cooking` takes no expected revision, so a finish that races a step on another device keeps the finish's own data. A finished cooking's notes travel in the cooking's `data`.
- [ ] A cooking keeps its last 40 command receipts. A request repeated later than that meets `revision_conflict` instead of its old answer.
- [ ] Taking from a pantry is not kept for signed-in people. No screen does it yet.
- [ ] **The published keys** are read one by one. A key of a kind this code does not know (Ed25519, a shared secret) or a broken one is left out; only a list with no usable key at all counts as unreadable.
- [ ] The privacy texts (section 41, legal documents) do not mention accounts, the address, or Supabase as the place they are kept. They must before accounts are switched on.

The owner's steps, in this order. I could not open either dashboard, so the names of the settings are from memory: check each against what the dashboard shows.

1. **Supabase, the Kucino project (free plan).** Authentication, sign-in providers: Email on, "Confirm email" on, everything else off (anonymous sign-ins, phone, every social provider).
2. **Supabase, email.** The "Magic Link" template must show the code, `{{ .Token }}`, and no link. Code length **8** (Kucino takes no shorter code), and "Email OTP expiration" 600 seconds (Kucino says "old" after ten minutes). The built-in mail sender is for trying out only and writes to few addresses an hour: real people need the owner's own SMTP sender. Whether a free one will do is the owner's decision.
3. **Supabase, signing keys.** Project settings, JWT keys: the project must sign with an asymmetric key (ES256). Access token life one hour. Refresh token rotation on, reuse interval 10 seconds.
4. **Supabase, the tables: done.** The owner said yes in chat on 28 December 2026, and the file was applied to the hosted Kucino project the same day as `20261228202144_accounts` (SHA-256 of the applied text `b4aa6e59…`, equal to the file; the file took the name the project gave it). The project was empty before. Checked there with two made-up people in a transaction that was undone: own rows seen, writing for another refused, another person sees and removes nothing, a guest may neither read nor call, and deleting the account leaves nothing. The security advisor names only `private.written`, which has no policy on purpose. The performance advisor names the four "named people only" policies; they are wrapped in a `select` already. **Codex has not reviewed it yet.**
5. **Vercel, project kucino, Production:** `KUCINO_SUPABASE_URL` (the project's address, `https://….supabase.co`), `KUCINO_SUPABASE_KEY` (the **publishable** key, `sb_publishable_…`; never the secret key, which Kucino refuses). Then deploy again. A changed value counts from the next deployment. `KUCINO_ACCOUNTS=off` switches accounts off again without removing anything.
6. **Afterwards:** look at the database size in Supabase now and then (free plan: 500 MB), and switch on its usage mails.
7. **Supabase, limits on new accounts.** Authentication, rate limits: keep the limits on sign-ups and on mails low, and consider the captcha on sign-in. About fifteen accounts writing at once can fill the free database, and a few hundred can keep most people from writing (above). Kucino's server has no page for a captcha yet: turning it on needs work on both sides, so say so first.


## 49. 31 more vegetarian recipes, poutine and tacos al pastor (food safety, allergens and halal, Codex's domain)

The owner's two new vegetarian menus and their North American book gave the dish, the ingredients, short steps and the pictures. Helpers wrote the 33 recipes from them and others checked them on paper.

- [ ] **Someone has to cook these.** Where a recipe leaves the book, `unsure` says so.
- [ ] **Safety lines:** look first at yuca con mojo (cassava), aloo tama (bamboo shoots), lobio, ful medames and rellenitos (dried beans), onigiri (warm rice), kuku sabzi and okonomiyaki (egg), agedashi tofu and peixinhos da horta (deep oil), tacos al pastor (pork at 63 °C and three minutes of rest) and agedashi tofu's kombu (iodine).
- [ ] **Halal is undecided for 19 of them and no for the pork.** Bought soy sauce, miso, pastes, stock, sour cream and wine vinegar decide it. Some older recipes with soy sauce are marked true because they ask for one without added alcohol. The two ways of judging should become one.
- [ ] **Vegetarian** counts on labels: crema and sour cream without gelatine, tofu pockets and kimchi without fish, flatbread without lard, cheese without animal rennet.
- [ ] **Things in a picture that the recipe leaves out:** cinnamon on the rellenitos, bread beside the caponata, coconut relish beside the pol roti, raw sprouts beside the pad thai.
- [ ] **Rights:** the pictures are the owner's; how they were made is still to be confirmed.

## 51. The phone shells and speed (native build configuration, Codex's domain)

Small changes by Claude in Codex's files, 28 December, for the owner's "make sure kucino is super optimized for ios and android". Compiled against the stand-in SDKs and run in the host tests only. No Mac, no Xcode build, no phone.

- [ ] **`Info.plist` has `CADisableMinimumFrameDurationOnPhone`.** A build setting. It lets the app's own animations use 120 Hz on ProMotion iPhones. It does not change how often WebKit draws a page. Does it cost battery worth naming, and is it wanted on iPad (the key is for phones only)?
- [ ] **A page whose process was taken away opens again by itself** (`App.swift` `webViewWebContentProcessDidTerminate`, `RecipeActivity.java` `reopen`). Before, both showed "Recipes unavailable" with a button. A second loss within 60 seconds still asks the person. A timer or a cooking in progress is lost with the page as before; voice is closed and the screen may sleep again. Android now also remembers the page it was on for "Try again". Is one silent reopening right when the renderer crashed instead of being killed (`RenderProcessGoneDetail.didCrash`)?
- [ ] **The web view is not opaque until the first page has finished** (`App.swift`), and the view, the cover and the area under the page have the colour of the launch screen (`Launch` in the asset catalogue) instead of the system's white or black. To see on a phone: no white frame between launch screen and page, light and dark.
- [ ] **The glass bridge is not registered below iOS 26** (`Glass.isOffered`). It answered `false` there after up to 15 frames, and the page had already put a scrolling box under every bar, sheet and field. Now the page makes none.
- [ ] **Not done, to decide with a phone in hand:** Android `setRendererPriorityPolicy`, `setOffscreenPreRaster`, a display mode above 60 Hz, a warm web view before the first screen, answering memory warnings by telling the page to drop 3D. Each needs a device to show that it helps.


## 53. Legal texts, version 2026-12-28.2 (legal documents, Codex's domain)

- **What changed:** the privacy policy, the erase page, the account page and help were reworded for the joined settings: erasing without a connection, the note of the random number, "Your data", "Download a copy", "Erase it", "Keep it", "Start again". The terms did not change. Every changed sentence is listed against its code in [docs/legal/README.md](../legal/README.md).
- **Please check:** that the new words say no more than the code does; that a request by e-mail which names the random number can be answered at all (no tool finds rows by it yet); and the case of an erasing that reached the server while its answer was lost, after which the app says the server "no longer knows this device".
- **Not done:** no lawyer and no native speaker read them. Nothing was published by this work.

## 54. Legal texts, version 2026-12-28.3 (legal documents, Codex's domain)

- [ ] **"What Kucino stores" and "What Kucino does not store"** (privacy policy) are short forms of the parts below them. Please check each line against the table in [docs/legal/README.md](../legal/README.md), above all "It uses them to work out a plan and does not keep them".
- [ ] **Signing in changes them.** The version that opens it has to add the e-mail address, hearts, the week plan, cooking in progress and the history, and Supabase as the company that keeps them.
- **Not done:** no lawyer has read them.

## 55. Seven more vegetarian menus: what each dish holds (allergens and halal, Codex's domain)

The owner's menus 4 to 10 of The Vegetarian Table gave 127 new dishes. Their rows in `content/menu/diet.json` were read from the book's short line of ingredients, before any recipe was written.

- [ ] **The rows are a first reading.** A recipe that adds a bought part (a sauce, a stock, a pastry) can hold more. The writers report where their recipe differs.
- [ ] **Vegetarian is true for all 127** because the book says its cheeses have vegetarian rennet or are set with acid, and names "vegetarian" before Worcestershire sauce and stock. Labels decide in the shop.
- [ ] **Halal:** no for Three-Cup Mushrooms (rice wine is written). Undecided for 35: soy sauce, kecap manis, stock, sour cream and crema, wine or cider vinegar, vanilla, bought ice cream, sponge, pastry, sprinkles and bought sauces. The book's Bananas Foster, poached pears and rarebit are written without alcohol.
- [ ] **Pictures that show more than the book lists:** a scoop of ice cream beside the apple crisp and the blueberry grunt, a flame behind the Bananas Foster, flags in some table pictures. A cook is seen in every fourth picture.
- [ ] **Dried beans, cassava leaves, hot sugar and deep oil** come up in many of these dishes; the recipes are still to be written and checked.
- [ ] **Rights:** the pictures are the owner's; how they were made is still to be confirmed.

### The 126 recipes, written and read a second time (food safety, Codex's domain)

Helpers wrote the recipes from the owner's book and from search extracts; another session read all 126 on paper and changed 42. Nobody has cooked one. `unsure` in each file says what was added or changed.

- [ ] **Someone has to cook these.** The book is for two and every amount is doubled: pans, batches and times were worked out, not tried.
- [ ] **Dried beans:** rajma chawal, githeri, maharage ya nazi, ibiharage, porotos granados, prebranac, gallo pinto and rice and peas ask for tinned beans or a soak and a hard boil of 10 minutes. Is that sentence enough where the book says only "cooked"?
- [ ] **Cassava:** isombe and matapa allow only leaves sold cooked and ready to eat, kondowole only flour sold for cooking, vakalolo only sweet cassava, grated, squeezed and steamed 60 minutes. Can these be bought safely where Kucino's cooks live, and should vakalolo be published at all?
- [ ] **Fava beans:** ta'ameya and timman bagilla warn about G6PD deficiency. The wording needs a medical reader.
- [ ] **Unripe papaya and raw yardlong beans** in Som Tam Jay: the note warns pregnant people and those allergic to latex. The beans stay raw, as the book says.
- [ ] **Soaked and fermented at home:** pesarattu, akara, koki and ta'ameya soak in the fridge (the book says so); num ansom chek now does too (the book does not). Canjeero and mofo gasy ferment 2 hours at room temperature. Mishti doi sets at 40 to 43 °C for 6 to 8 hours in a yogurt maker.
- [ ] **Egg custards** (watalappan, leche flan) ask for 71 °C in the centre; cachapas, raggmunk, štruklji and clafoutis ask to be set through.
- [ ] **Hot sugar and deep oil:** hokey pokey at 150 °C, maple taffy at 115 °C, mishti doi's and leche flan's caramel; akara, ta'ameya, luqaimat, doubles, alloco, bannann peze, malai kofta and smažený sýr fry at 160 to 180 °C; where the oil is deep the pan is a third full at most.
- [ ] **Rice, sago and millet that are eaten cold** (Shwe Yin Aye, sago gula melaka, dégué): kept cold and eaten the same day or the next. Is that right?
- [ ] **Choking:** whole peanuts and cashews (poha, Som Tam Jay, bisi bele bath), klepon and maple taffy carry a line for small children. Other dishes with nuts on top do not.
- [ ] **Halal, two ways of judging again:** bought phyllo, kataifi, pandan paste and jelly leave it undecided; bought pita, flatbread, chapati, tortillas and dumpling wrappers (fattoush, galayet bandora, rolex, quesillo, vegetable momo) are still called halal although some are kept fresh with alcohol. Cheese decides it for mămăligă but not for the other cheese dishes. One rule is needed.
- [ ] **`tools/allergy-facts.ts`:** "Vegetarian Worcestershire sauce" now gives sulphites, and wheat, celery and soy as possible, not fish. Rye flour in sklandrausis is listed as wheat, for gluten. Please confirm both.
- [ ] **Pictures that still disagree with the recipe:** the apple crisp sits in a pastry shell in three pictures; pouding chômeur and watalappan are shown as one large pudding, not cups; mouhalabieh as a turned-out dome; knafeh deep orange; pista kulfi clear green; timman bagilla white where the book's turmeric makes it yellow; ibiharage without its bananas.

## 56. How healthy a dish is (authoritative calculations and food claims, Codex's domain)

The owner asked for a percentage on every dish. Claude built the rule, the data and the server side because the ring needed them; calculations and food claims are Codex's, so nothing here is accepted until Codex and someone qualified in nutrition have read it. [How it works](health.md).

- [ ] **The rule is the UK nutrient profiling model of 2004/2005**, and its table of points was confirmed from search extracts only: the gov.uk PDF could not be opened. Please check every bound in `packages/calculation/health.ts` against the guidance itself.
- [ ] **Green starts at 64 %, which is 3 points.** The UK model calls 4 points (62 %) and more "less healthy". Yellow, from 50 to 63, is Kucino's own step between.
- [ ] **The model is kind to protein and fibre and blind to the kind of fat.** Fish and chips reaches 80, tonkatsu 72, patbingsu 72, cassoulet 70. That is the rule working as written. Is it what the owner means by healthy?
- [ ] **Is a model made to judge advertising to children the right one for a plate of food?** It judges 100 g, not a serving: a soup is diluted by its water, a small rich sweet is not helped by being small.
- [ ] **Shares that are rules of thumb** (`rules` in `content/menu/foods.json`): deep-frying oil 5 %, oil the food is lifted out of 30 %, salt of cooking water 10 %, pickling liquid 25 %, salt to taste 1.5 g a person. The 5 % was fitted to the owner's book.
- [ ] **Cooking losses from memory, not from an opened source:** potatoes fried from raw keep 55 % of their weight, grilled meat 75 %, a baked dish 88 %. They are applied to 81 lines and dishes chosen by hand. Every other dish is weighed raw, which flatters it. One consistent table of yields is needed.
- [ ] **Water that boils away is counted as weight** in every soup, stew, dal and syrup.
- [ ] **All of a broth, a dipping sauce and a marinade counts as eaten.** Bún bò Huế comes to about 4 g of sodium a serving that way.
- [ ] **Foods counted as another food:** 52 are marked `similar`. The ones that matter most: kashk as thick yogurt (too little salt), shrimp paste as anchovies in oil, umeboshi as capers, paneer as mozzarella (too much salt), Vietnamese pork roll as frankfurter, potato dumplings as potato and flour, desalted cod as fresh cod with 8 % salt cod, sticky rice and semolina as plain rice and flour.
- [ ] **Blanks in the USDA table count as nothing.** For 17 dishes they could change the percentage.
- [ ] **What counts as fruit, vegetables and nuts** (`produce` on each food): olives, mushrooms and tomato puree do; potatoes, plantain, cassava, coconut, seeds and tofu do not. Boiled pulses count at their boiled weight, dried ones in a stew count double.
- [ ] **13 menu dishes and 2 of the 12 priced recipes (adobo, halo-halo) have no percentage.** Is each reason right, and should a stated share replace any of them?
- [ ] **The priced recipes** have their decisions in `priced` of `content/menu/foods.json`; [the table](health.md) gives each one. Where a recipe gives no amount (water to cover, oil for browning, fish sauce to taste) the line is weighed at a fewest and a most. Are the ends wide enough: 1 to 3 litres of broth for sinigang, none to 3 tablespoons of oil for adobo, none to a tablespoon for "a tiny drop"?
- [ ] **Decision to confirm: where the two ends lie at most 6 percentage points apart, the lower end is the dish's percentage** (`CLOSE` in `packages/calculation/health.ts`; decided by the session that draws the ring, 29 December 2026, not by Codex). It is an estimate anyway and the lower end never flatters. It gives pork sinigang 62 (62 to 64), beef 68 (68 to 70), chicken 68 (68 to 72), lamb 66 (66 to 70), kare-kare 66 (66 to 70) and pancit 62 (62 to 64). Pork sinigang and pancit are yellow although their upper end is green. Is 6 the right width, and is the lower end the right one to show without a word that it is one end of a range?
- [ ] **Adobo falls from 64 to 48 with 3 tablespoons of palm oil**, because at 11 bad points the model stops counting protein. One spoon decides the colour, so adobo has no percentage (16 apart, more than the 6 allowed). Is that right?
- [ ] **216 lines are counted as not eaten and 59 as boiled and drained.** They were drafted by rules over the recipe's words and about 60 dishes were read line by line. The other dishes were not read.
- [ ] **A percentage on a dish is a health claim.** Whether it may be shown at all, and with which words, is a legal and store question.
- [ ] **The page of a recipe without the book's numbers now shows a serving from the food tables**, with sugar and sodium. The 200 book recipes keep the book's numbers although the percentage comes from the tables: seven differ by more than 30 % in energy.

## 57. The owner console, settings and plans (security, identity, privacy, database, billing: Codex's domain)

Built by Claude on the owner's word of 29 December (a console for the owner; "no guest no admin"; seven limited days, then a plan bought only through Apple's and Google's in-app purchase). All of it is Codex's to review. **Nothing was applied to any hosted project, no payment is built, and nothing here is reviewed.** The owner has to agree to the new tables before the migration is applied.

What there is:

- `supabase/migrations/20261229090000_owner.sql` (SHA-256 `9c243e91123061bd482b8c9572c215b6ca90fff42d421f88ec458d0540519a3d`; changed in place on 29 December for the findings below, as it is applied nowhere), after the applied `20261228202144_accounts.sql`, which is byte for byte as applied (its hash is asserted in `tests/storage/owner.test.ts`). Four tables, all in schema `private`, row security on, every right revoked, reachable only through functions:
  - `private.owners`: who may use the console: a person's id, when added, the one authenticator the owner sat down with (`factor`, empty until then), and of a set-up code only its hash, its end and the tries used. Read by nobody through the API; the functions look into it.
  - `private.settings`: one row per section with its value, revision and time. Everybody may read the values through `public.kucino_settings()` (they are public by design); only an owner writes.
  - `private.plans`: one row per person with a plan: source (`gift`, `apple`, `google`) and end. A person reads their own through `public.my_plan()`; an owner sees everybody's in the people list.
  - `private.owner_log`: append-only: when, which owner, what, before, after. Read by owners only. Nobody can change or delete a line; a deleted person's lines lose the person.
- Functions: `security definer` in `private` with an empty search path, each calling `private.owner_or_refuse()` first (signed in, not anonymous, `aal2`, on the table of owners **and seated**, the token's `session_id` still in `auth.sessions` with `factor_id` equal to the seated authenticator, and that authenticator still `verified` in `auth.mfa_factors`); `owner_begin(code)` and `owner_seat(code)` are the two a not yet seated owner may call, `private.owner_new(address)` is granted to nobody and run in the SQL editor; thin `security invoker` wrappers in `public`, executable by `authenticated` only, and `kucino_settings` by `anon` too. `service_role` is given nothing.
- Server: `apps/api/owner` (console), `apps/api/settings` and `apps/api/account/standing.ts` (the app). Calls and answers: [data and API, 6b and 6c](../data-api.md). No secret key exists anywhere in this code.
- Tests: `supabase/tests/owner.sql` on a throwaway Postgres 16 as each wrong person (guest, signed-in person at either level, owner without second factor, removed owner, signed-out owner, owner with another's session, anonymous, `service_role`); `tests/storage/owner-door.test.ts` and `owner-desk.test.ts` through the server with those real tables behind a stand-in for sign-in; `tests/integration/settings.test.ts`; `tests/unit/standing.test.ts`, `settings-catalogue.test.ts`, `plans-state.test.ts`.

How the owner becomes an owner: [the owner's steps](store-listing.md#the-owner-console-sitting-down-the-first-time). In short: the account with a password in the dashboard, `select private.owner_new('<the address>');` in the SQL editor, and the code it shows typed into the sign-in within 30 minutes. Removing is `delete from private.owners where …`. Taking both migrations out again: [undo/shop.sql, then undo/owner.sql](undo/owner.sql), held to the migrations by a test. `owner.sql` refuses while `private.purchases` is there, and `shop.sql` also runs where the console's tables are gone already.

Please check, in this order:

1. **Sitting down (was: enrolment with the password alone; found HIGH by an independent attack on 29 December, closed the same day).** Before, whoever had the password before the owner enrolled could enrol their own authenticator and was the owner. Now: `private.owner_new` makes the row unseated and gives a one-time set-up code (12 characters of 32, so 60 bits; SHA-256 kept; 30 minutes; five tries under a row lock; a new call replaces it and unseats). `POST enter`, `factor` and `verify` want it at the first set-up; at `aal2` `owner_seat(code)` writes the session's `factor_id` into `owners.factor`, and `owner_or_refuse` wants exactly that factor, still verified, behind every later sign-in. An unseated owner is an owner nowhere, and is answered like anybody else by whoever has no code. Tried in `supabase/tests/owner.sql` (section 6b) and `tests/storage/owner-door.test.ts` with the attacker's own cases: the password alone, a factor enrolled directly at the project by the thief before and after the owner sat down, another person's code, a used, old and fifth-wrong code, a row inserted by hand, a removed factor, a lost phone.
   - **Not tried on Supabase itself, please do once on a branch project:** that `auth.sessions.factor_id` holds the factor a session was raised with (read in supabase/auth: `UpdateAALAndAssociatedFactor`); that a session below `aal2` cannot enrol a further factor once one is verified ("AAL2 required to enroll a new factor"); that the hosted `postgres` role may read `auth.mfa_factors` (the migration checks it and fails loudly if not); that an unverified factor can be verified at `aal1` while a verified one of the same person exists (the lost-phone path does not need it: the paper has the old one removed first).
   - **A stranger with the password can still enrol a factor directly at Supabase before the owner sits down.** It opens nothing (it is never the seated one), but it stands in the way: the project then refuses the owner's own enrolment below `aal2`. The way out is in the owner's steps (remove every authenticator of that account in the dashboard, change the password, make a new set-up code).
   - **Accepted: whoever has the owner's password can use up a set-up code.** Five wrong codes with the right password, and the right code is refused too. It opens nothing: the owner runs `select private.owner_new('<address>');` again, and should change the password, which somebody else then has. Not counting such tries would let the code be guessed at.
2. **Supabase's sign-in calls are written from memory**, not from a run: `POST /auth/v1/token?grant_type=password`, `GET /auth/v1/user` (its `factors`), `POST /auth/v1/factors`, `…/factors/<id>/challenge`, `…/verify`, `DELETE …/factors/<id>`, and the error codes taken for "wrong" (`invalid_credentials`, `mfa_verification_failed`, …). The documentation search confirmed TOTP, `aal` in the token and that verifying ends other sessions; the paths and bodies need one real run on a branch project. Also: whether the hosted `postgres` role may read `auth.sessions` (the migration checks it and fails loudly if not), and `created_at` / `last_sign_in_at` on `auth.users`.
3. **Same answer for a wrong password and a non-owner**: same body and a fixed wait (1.5 s); a non-owner costs the project two more calls, hidden only by that wait. Enough?
4. **The cookie** is `__Secure-` with `Path=/owner/v1`, not `__Host-`: the app's requests then never carry it. It holds the access token, no refresh token: an hour at most.
5. **Brakes are in memory**, per server, as in section 48. **Changed after the attack (MEDIUM: a stranger locked the console's sign-in for everybody with 20 posts):** the sign-in counts by caller first (10 in a quarter of an hour), then by caller and address (5), then for everybody (1,200); a caller over its own ten never reaches the last count, and a good sign-in gives the first two back. **The count for one address over all callers (100) is gone since the second attack:** twenty places with five wrong passwords each locked the owner out. What is left: 120 places with ten tries each (240 with five, at one address) still use up the count for everybody for a quarter of an hour, and until then guesses at the owner's password are held back only by that count, the project's own limits and the authenticator behind the password. Is 1,200 right?
   - **The whole server (MEDIUM: one address used up the 3,600 a minute of everybody):** now 1,200 calls a minute for one caller, pages and pictures counted apart, **and no count for everybody since the second attack** (it was 12,000: ten callers within their own used it up and stopped the app for all) (`apps/api/server.ts`, `apps/api/minute.ts`, `tests/integration/floods.test.ts` with the attacker's flood). 1,200 is this high because behind a proxy many people are one caller. What is left: a flood from very many addresses is not braked here at all and is the web host's to stop, and 100,000 different callers within one minute make all counts of that server begin again, which is what keeps their memory bounded.
   - **Who a caller is on Vercel behind Cloudflare.** Vercel's "Request headers" page says `x-forwarded-for` is overwritten by Vercel with the public address it saw and that it forwards none from outside; it also names `x-vercel-forwarded-for` ("identical", "`x-forwarded-for` could be overwritten if you're using a proxy on top of Vercel") and `x-real-ip`. With Cloudflare before Vercel that address is Cloudflare's: one for many people. `cf-connecting-ip` names the real one, and anybody who reaches the Vercel address directly can write it. So it is believed only when the last hop is inside `KUCINO_PROXIES` (Cloudflare's published blocks, typed by the owner from cloudflare.com/ips; that page and Cloudflare's documentation could not be opened from here, so the header's name and meaning are from memory). **Not set, nothing a caller can write is believed** and every count per caller is per proxy address. Not tried on Vercel. Is the list wanted, or Vercel's own setting for a trusted proxy?
6. **Where a verified purchase sets a plan.** `private.set_plan(person, source, until)` is the one place; nobody is granted it and no payment is built. The options, none chosen: (a) a database role of its own that may only execute that function, used by the server that verified the purchase (does a hosted project allow a custom login role over the pooler? not checked); (b) the project's secret key in the server's environment, used for this one call (breaks "no secret key anywhere" and needs the owner's yes); (c) a function that takes the store's signed message and verifies it inside the database (Apple's signature chain in SQL: not realistic); (d) a database webhook or edge function holding the key. `plans.required` cannot be switched on before a row with source `apple` or `google` exists.
7. **Known limits.** Not signed in, the free days are counted on the device: clearing the browser begins them again, and nothing is done against that. The server enforces "plan needed" only for signed-in people (from the day the account was made), at new hearts, new planned days and dishes marked for a plan; recipes themselves stay readable, as they are public. The page that offers plans, and the shop, are not built here: with `plans.required` on and the free days over, the page today only refuses at those points. Dishes marked `premium` are simply not shown to people without a plan until that page exists. `parts.intro` off holds from a device's second start: the welcome begins before the first answer of the server. `dishes.picks` chooses the Chef's specials but not yet their order. Hiding a part hides its tab, its links and its buttons; a row somewhere that names it may have been missed and was not looked for on every screen.
8. **Privacy.** The console sees addresses, dates, plan and counts. On a device three things are kept for this: `kucino-premium` (the plan as last said), `kucino-owner-set` (the public settings) and `kucino-first-day`. All three are in "Download a copy". "Erase my data" removes the first two and **keeps the first day**, or erasing would begin the free days again: the erase page does not say so yet and has to. Deleting a person removes every row through the references; the log keeps `person_deleted` and nothing of who. A person with a running store plan cannot be deleted from the console (they can in the app). Is the log's retention to be bounded?
9. **Vercel.** `/owner…` is routed to the function before the app's header rule, so that its own stricter headers apply (`tools/host.ts`): written from the build-output rules, not tried on Vercel.

## 58. In-app purchases (billing and entitlements, security, native build, Codex's domain)

- **What changed:** `apps/api/shop` (Apple's signed transactions and V2 notifications, Google behind an interface, one ledger rule), `packages/contracts/shop.ts`, `apps/mobile/plans/shop.ts` and `wire.ts`, `Shop.swift` and `ShopOrder.swift`, `Shop.java` and `ShopOrder.java`, and the Android build: `billing.lock`, `libraries.py`, R8 with `keep.pro`. All of it is off until its variables are set. [The owner's steps](store-listing.md#in-app-purchases-the-two-plans).
- **Please check, Apple:**
  - The pinned root in `apps/api/shop/signed.ts` (`APPLE_ROOTS`, Apple Root CA - G3): `www.apple.com` was refused here, so it was compared with a second source that could be read, the certificate file `AppleRootCA-G3.pem` in the npm package `@foxy.io/apple-pay-decrypt` 2.0.1 (its SHA-256 is the pinned one; subject "Apple Root CA - G3", signs itself, runs to 2039), and with the constant in the npm package `app-store-server-api` 1.0.0, which says the same. `tests/unit/shop-root.test.ts` holds certificate and pin together. Neither package is Apple's: compare once with Apple's own page. A wrong value refuses every purchase; it cannot accept a forged one.
  - The chain is checked for signatures, for validity on the day of signing, for Apple's two marker extensions (found by their bytes, not by a full reading of the certificate) and against the root. **Revocation is not asked** (no OCSP).
  - Only ES256 with a chain of exactly three is accepted. A transaction for another bundle, another person, the sandbox, or one that is expired or revoked is refused; each has a test with keys made in the test.
  - A notification changes a plan only by the signed transaction inside it, newest signing date first. Is that the right order for `DID_RENEW` against `REFUND`, and is the grace period read rightly from the renewal info?
- **Please check, Google:**
  - The field names of `purchases.subscriptionsv2.get` and of the service-account token request are **from memory**: `developers.google.com` was refused. Nothing was ever asked of Google.
  - **The server's door** (`apps/api/server.ts`, `apps/api/http.ts`): `/v1/shop/accept` is for who is signed in, by the accounts' own check, with the page's origin, word and profile as every private call. `/v1/shop/apple` and `/v1/shop/google` skip those, and are refused if they carry anything a browser adds (Origin, Cookie, Referer, `Sec-Fetch-Site`, our two headers). They never read or set a cookie, take 64 kB and 20 kB, and have a count of their own (see "Changed after the attack" below; before, 600 a minute for everybody, which a stranger could use up).
  - After a purchase is written or taken back, the server that wrote it drops what it remembered of that person's plan (`Standings.forget`). Another server of the hosted copy may go on answering from its own memory for up to a minute.
  - `/v1/shop/google` **does not check who sends the push.** It treats a push only as a hint to ask Google again about a token it already knows, so a forged push can cost a request and change nothing. Should the Pub/Sub token be verified all the same, before the owner connects it?
  - **Changed after the attack:** the stores' addresses no longer share one count of 600 a minute that a stranger could use up (MEDIUM). They count per caller and only what came to nothing; Apple's signed notice is never refused (its check is bounded: 64 kB, its signatures, no database, no store); **failed posts at Apple's address are counted since the second attack** (`apps/api/shop/routes.ts`: from the 121st in a minute from one caller, `429` after a second's wait, at most 100 waiting on one server); Google's unsigned push is refused per caller after thirty that came to nothing in a minute, before the database is asked. `POST /v1/shop/accept` has a brake per person (ten in ten minutes). **What is left at Apple's address, chosen on purpose:** only the signature tells a true notice from junk, and both can come from one address (a proxy's), so every post is still checked before it is refused. The wait slows a caller with few connections; one with many can still make the server do the checks, and only the web host's own firewall could stop that. No true notice is lost for it. The share of Google that is left: **a real push for a token nobody brought counts as "came to nothing" too**, so more than thirty of those a minute from one Google address would delay the others to Google's next try.
  - The server acknowledges a purchase after writing it. Is the order right if the write succeeds and the acknowledgement fails?
- **Please check, the database** (`supabase/migrations/20261229120000_shop.sql`, written here on 29 December because the owner asked for the whole join; it is yours to judge, and it is applied nowhere):
  - Three tables in `private`, row level security on, no right for anybody: `purchases` (store, the store's own id, the account, plan, end, revoked, sandbox, the store's time), `shop_testers`, and `shop_door` (one row: the hash of the secret, and when a live purchase was first kept).
  - **The way in.** The server comes as a guest with the publishable key and the header `x-kucino-shop`. `private.shop_or_refuse()` compares its SHA-256 with the stored one; the four functions are given to `anon` only, and not to `authenticated` or `service_role`. Supabase's guide "Securing your API" names this very use ("checking custom or additional API keys", by `current_setting('request.headers')`). Looked for and not chosen: a secret API key (the guide says it is `service_role` with `BYPASSRLS`, far more than four functions); a token of a role of our own (the signing key that makes it can also name `service_role`); a direct database login for a narrow role (a new package and a database password at the web host). Is a header the Data API passes on logged anywhere at Supabase? Nobody here could look.
  - **The secret is made in the database**, by `select private.shop_new_writer()` in the SQL editor: two random UUIDs, shown once, only the hash kept. So the owner types no secret anywhere and pastes it only into Vercel, and no statement that could be logged holds it. Is 244 bits from `gen_random_uuid()` good enough for you?
  - SHA-256 of the file now: `c47fd758aed9cfba0e579a26f9248e199bff593f037d27bbfcf666b43178563a` (two changes in place on 29 December: on an equal `seen` a word never turns "taken back" into "not taken back", in `shop_keep` and in `settle()` alike; nothing else). `owner_give_plan` and `owner_end_plan` now take the same lock for the person as `shop_settle_plan` and call it afterwards, so a gift never overwrites a bought plan written in the same moment.
  - `shop_keep` holds the rule of `settle()` (`apps/api/shop/ledger.ts`) under an advisory lock for the purchase, then `shop_settle_plan` under one for the person, and **only `private.set_plan` writes a plan**. A refund sets the end to now, so `my_plan()` says free in the same transaction. A gift that runs at least as long is left alone; a purchase that runs longer replaces it, and **a refund of that purchase does not bring the gift back**.
  - `private.owner_write_settings` is written again with one line changed: `plans.required` needs `shop_door.proven_at`, which only a kept purchase from a live store sets. Before, any plan row named `apple` or `google` would do, and a tester's trial purchase makes one. `tests/storage/owner-desk.test.ts` and `supabase/tests/owner.sql` were changed for exactly that.
  - A deleted account takes its purchases along (cascade). The same store purchase can then be brought by a new account. An owner still cannot delete somebody whose bought plan runs; a person can delete themselves while the store goes on charging them, as before this work.
  - Tried as every wrong caller in `supabase/tests/shop.sql` (a guest without, with a wrong, a short, a longer and a capitalised secret; a signed-in person with the right one; the secret key with the right one; before any secret was made; after a new one; after the door was closed).
- **Please check, the phones:**
  - Only our own page may use the channel `shop`, and a proof is handed only to our own page (`Navigation.isPage`). The person's ID comes from the page; a wrong one makes a purchase the server refuses for everybody else, which is the intent.
  - iPhone: a transaction is finished only on `{do:'finish'}`, which the page sends after the server said yes. One that is expired or revoked is finished at once and not handed on.
  - Android: 56 pinned files in `billing.lock`. `kotlin-stdlib-jdk7` and `-jdk8` 1.6.21 were left out, because `kotlin-stdlib` 1.8.22 holds the same classes and R8 refuses doubles; Gradle would reach the same by raising them to empty 1.8 files. No file holds machine code (the build refuses one, and `check_apk` looks again), so the 16 KB rule has nothing to check. R8 now shrinks every build; all of the app's own classes are kept and no name is changed.
  - The merged manifest is new: permissions `com.android.vending.BILLING`, `ACCESS_NETWORK_STATE` and the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; two activities of the billing library, one of Play services, two services and a receiver of Google's data transport, and the AndroidX start-up provider with the profile installer's receiver (exported, guarded by `android.permission.DUMP`). **Google's data transport sends the billing library's own diagnostics to Google**; what exactly, and what the Data safety form must say of it, could not be read.
  - Licences: the billing library and Play services are under the Android Software Development Kit License, not an open one ([credits](credits.md)).
- **Not done:** no real account, key, purchase, upload or signing. Xcode never built the Swift: it was checked on Linux against a stand-in for StoreKit written from Apple's documentation. No phone ran either app. No lawyer read the rules quoted in the owner's steps, and Google's policy pages could not be opened.

## 59. iPhone Duo, iPad and foldables: what the apps tell the page (native build, Codex's domain)

**Codex owns the native builds and must review this. No Xcode has compiled it, no simulator, iPhone Duo, iPad or foldable has run it.** Claude wrote it on Linux because the owner asked for own layouts for these devices.

- **What changed:** iPhone `Room.swift`, `RoomWord.swift`, one order in `ShellOrder.swift` and `Shell.swift`, one view in `App.swift`, two files in the Xcode project. Android `Fold.java`, one order in `ShellOrder.java` and `Shell.java`, three callbacks in `RecipeActivity.java`, `configChanges` and `<uses-library>` in the manifest, one line in both themes. The words are in [native-recipes](native-recipes.md). The page side is `apps/mobile/shell/room.ts`.
- **How it was checked:** `tests/native/check.py` (31 checks: the Swift app is type-checked against stand-ins written from Apple's pages, with the iPhone Duo part and once without it, as Xcode 26 reads it; `RoomTest.swift` runs the view among those stand-ins) and `tests/native/host/run.py` (18 tests on Robolectric, with a stand-in for the phone maker's library). The store APK was assembled too. With `density` taken out of `configChanges` the folding test fails, as it should. **A stand-in cannot show that UIKit or a phone behaves as its page says.**
- **Please check, iPhone and iPad:**
  - **Which Xcode.** Apple's release notes name Swift 6.4 for Xcode 27.0, 27.1 and 27.2 alike, so the source cannot tell them apart. The Duo part is behind `#if compiler(>=6.4)`: Xcode 26 leaves it out, **Xcode 27.0 cannot build the app any more**, 27.1 and later can. Both pipelines name 27.2.
  - **The whole display.** Apple: only an app built with the iOS 27.1 SDK or later fills an iPhone Duo; with 27.0 it keeps clear of the status bar, with 26 it stands in the middle with empty space round it. The web view already takes the bounds of its controller, all four orientations are allowed and nothing asks for full screen only, so nothing else was changed in `Info.plist`.
  - **Names read on Apple's own pages, 29 December 2026:** `verticalBarEdge`, `UIVerticalBarEdge`, `systemTraitsAffectingVerticalBarEdge`, `reservedRegions(kind:options:)` with `.occlusion` and `.division`, `UIView.ReservedRegion.frame`, `UIView.LayoutRegion.bar(onEdge:extent:)` (27.1; the form without `extent` is 27.2), `layoutGuide(for:)`, `registerForTraitChanges(_:handler:)`. **From memory, not read:** `NSDirectionalRectEdge` as an option set, `effectiveUserInterfaceLayoutDirection`, `requiresConstraintBasedLayout`, `safeAreaInsetsDidChange()`. All four are old UIKit.
  - **How far the clock reaches.** No page says that the status bar is an occlusion. Apple's article on bars says that a bar layout region begins below the status bar, so that is what is measured, and the cameras on top of it. What `extent` changes is not explained anywhere; 72 is the width of the page's own strip.
  - **Left and right.** iOS names the edge `leading` or `trailing`, and Apple says the bar stays on the same side in right-to-left languages. The app turns the one into the other by the layout direction of the view. That Apple's value flips in Arabic follows from its type and is not written down.
  - **`unspecified` becomes `-`**, and then the page's rule decides. An iPhone window that is wider than tall and at least 600 points wide then still puts the tabs at the right. In Split View on a Duo that could be wrong: please look.
  - **Safe areas.** The scroll view never adjusts itself, so WebKit should hand the page the safe area of the web view as `env(safe-area-inset-*)`. The number for the camera has the upper safe area taken off, because the page adds it. At the side the page takes the larger of the safe area and its own strip, not their sum. So nothing is counted twice on paper. Which insets iOS really gives on a Duo was found on no page.
  - **When it is told again.** UIKit promises to watch regions that are read in `updateConstraints()`, which is why they are read there and thrown away. Does it also when the view lies under the web view?
  - **WebKit** 27.1 has viewport segments and device posture only "behind a feature flag" (Safari 27.1 release notes), so the page cannot find the bend by itself on an iPhone.
- **Please check, Android:**
  - **Android itself has no public call for the bend.** The phone maker's library `androidx.window.extensions` has, and Jetpack WindowManager is a wrapper around it. `Fold.java` asks the same library by reflection, through its oldest form (an `Activity` and a `java.util.function.Consumer`), so no dependency was added. The names and the numbers 2 (half open) and 2 (hinge) were read in the source and the compiled code of `androidx.window` 1.5.1. Is that acceptable, or do you want Jetpack itself, pinned like the billing library?
  - A hinge between two screens counts as a bend even when flat, as Google's guide says to lay out for it.
  - **Chromium's viewport segments in WebView: not verified.** MDN's table and the "Intent to Ship" name Android WebView from 138, no page shows it working in an app. The app's own answer comes first; the page falls back to the segments when the app says `-`.
  - `configChanges` now also holds `density`, `colorMode`, `keyboard` and `navigation`. Dark mode and text size still start the page again where it was, as before.
  - `windowLayoutInDisplayCutoutMode` is `always`: before Android 15 a phone on its side otherwise kept a black strip beside its camera. The page already hears the size of the cutout in `edges`.
- **What to look at on a real device:**
  - **iPhone Duo:** closed, open upright, open on its side, half open like a book and like a laptop, turned over, and in Split View on both halves. The app fills the display; the tabs are at the side of the camera and below nothing; the page's buttons begin under the clock with no gap and no overlap; the bend is told while half open and gone when flat; folding in the middle of a recipe keeps the step, the timer and the voice. The same in Arabic. The camera inside the display while another app uses it.
  - **iPad:** tabs at the head, whole screen, and in a small window: do the window's own buttons lie on the page's? iPadOS 27.1 gives them as an occlusion, and the app does not pass that on.
  - **Android:** a Pixel Fold and a Galaxy Z Fold and Flip, half open and flat; folding with a timer running; a tablet with a keyboard put on and taken off; Android 11 to 14 on its side with a camera hole; a phone whose maker has no such library.

## 60. Which ingredient holds which allergen (food safety and allergens, Codex's domain)

Owner, 29 December 2026: "add red border in the ingredients if it detects that contains allergen", then "instead of border, just make the background reddish or pinkish".

- **What it does.** `packages/domain/allergen-lines.ts` reads the English name of each ingredient and says what it contains and what it may contain. The server sends that with every ingredient of a menu recipe (`packages/calculation/draft.ts`); the twelve full recipes take it from their own facts (`apps/api/facts.ts`). `tools/allergy-facts.ts` uses the same rules for the dishes, so an ingredient and its dish cannot disagree.
- **What people see.** A reddish tile and the name for "contains". Yellow and "May have …" only for an allergy somebody chose. An ingredient without that tile is not called free of anything; the notice above the list still says to check the label.
- **Please check, with a food expert:** every rule in the file. They were made by reading, not from a source. Doubtful ones: soy sauce as wheat, hoisin and oyster sauce as wheat, dark chocolate and sausages as "may" for milk, kimchi as "may" for fish and shellfish, rye listed as wheat, "shrimp" standing for all shellfish and squid.
- **Known gap.** Twelve dishes contain something no ingredient line explains, because it is only seen in the picture or served beside it, such as bread (`tests/unit/allergens.test.ts` lists them). Their notice says it; no line can.
- Changed content: `content/menu/diet.json`, matcha anmitsu now contains nuts (chestnuts).

## 61. Store builds on GitHub, as in the owner's Vayad (signing, CI, supply chain, release: Codex's domain)

Owner, 29 December 2026: "use the actions in github scan how vayad did that". **Codex owns signing, CI and release and must review this before the keys are entered.** The files follow Vayad's; its code was read, not changed. The owner's guide is [app-builds.md](app-builds.md).

- **What is new:** `iphone-testflight.yml`, `android-aab.yml`, `mac-retry.yml`; `native-build.yml` is now key-free and also runs for pull requests; `tools/app_release.py`, `tools/apple_signing.py`, `tools/mac_checks.py`; in `apps/native/ios` a key-free `archive.sh`, `testflight.sh`, `signing-keychain.sh`, `try-signing.sh`, `check_signing.py`; in `apps/native/android` `sign.sh` and `make-upload-key.sh`. Section 46 describes the older signing and the typed build number, which are gone from GitHub.
- **How it was checked:** `tests/native/stores` with keys made on the spot, a stand-in for Apple that issues real certificates, and the real `testflight.sh` among stand-ins for Apple's tools; `tests/native/check.py`; actionlint and shellcheck.
- **Not verified, because no key exists and nothing may be sent:**
  - [ ] **Apple was never asked.** The addresses and fields of the App Store Connect API are Vayad's, which have worked there up to the certificate. New here and never tried: `bundleIds/{id}/bundleIdCapabilities`, with the types `IN_APP_PURCHASE` and `ICLOUD`.
  - [ ] **Signing for the store has never succeeded, in Vayad either.** Vayad's record ends at Apple's refusal. The export with a certificate named by its SHA-1 fingerprint and a manual profile is written from `xcodebuild -help`.
  - [ ] **`archive.sh` signs locally after an unsigned archive**, so that the export keeps the entitlements. That Xcode takes them over is Vayad's experience, not Kucino's. With `IOS_ICLOUD=true` the two placeholders of `Cloud.entitlements` are filled in with `sed`.
  - [ ] **`seedId` is used as the team**, as in Vayad. In old accounts the prefix of an identifier can differ from the team. The profile check then stops the build before the export.
  - [ ] **The three new workflows and the pull request trigger have never run.** That Swift on GitHub's Ubuntu passes `tests/native/check.py` was not tried.
  - [ ] **The pictures job** has its own list: the UI test project is written by hand, `XCUIHinge` needs Xcode 27.3, and whether an iPhone Duo turns in the simulator is unknown.
  - [ ] **The offline copy on an iPhone, found by the pictures job.** `apps/mobile/offline/vault.ts` stores a `CryptoKey`. WebKit first wraps it with a key it keeps in the app's keychain, and answers `DataCloneError` when it cannot reach that keychain (`SerializedCryptoKeyWrapCocoa.mm`, `SerializedScriptValue.cpp`). The first run's app carried no rights at all, so it had no keychain. `take.sh` now gives it an `application-identifier`, as every signed app has, and the report says whether the copy is kept. **Not yet run on a Mac.** By Apple's documents and WebKit's code a signed app has what it needs; no signed Kucino has shown it. WebKit's key can be read only while the phone is unlocked, so a page that saves while the phone is locked can still be refused.
- **Please decide:**
  - [ ] **Signing and uploading start only from the button, on `main`.** Vayad does it on every merge too. Kucino does not, because AGENTS.md asks for the owner's separate yes each time.
  - [ ] **The environment must exist, limited to `main`, before a store build is started for the first time.** Otherwise GitHub makes it at that run without that limit. The workflows also refuse any other branch, but a changed workflow file on another branch would not.
  - [ ] **One Admin key and one certificate for two apps.** Whoever gets Kucino's secrets has Vayad's as well. A key of its own for Kucino costs nothing; a second certificate has no place in the team.
  - [ ] **`mac-retry.yml` holds `actions: write`.** It runs only the version on `main`, takes nothing from a pull request and only asks for failed jobs again, at most 12 times.
  - [ ] **Purchases without the capability are a warning, not a stop**, so that the app can be tried before the store products exist.

## 62. The new pictures of 58 dishes (food safety and allergens, content)

The owner's pictures of 29 December were looked at beside each recipe. No dish that carries the halal mark shows pork, and no vegetarian dish shows meat. The diet and allergen facts still follow the written recipe. These pictures show food that the recipe and the facts do not have, so please decide for each whether the fact, the recipe or the picture changes:

- **Bread, and so wheat:** naan with butter chicken, flatbread on the table with plov, lamb mandi and kabuli pulao.
- **Milk:** a glass of milk tea beside nasi lemak.
- **Meat that is cut or shown differently:** fesenjan looks like chicken and its recipe is duck; chelow kabab shows only the minced skewers; adobo shows thighs where the recipe says wings; bún bò Huế has what looks like a slab of blood in the picture from above (that dish is not marked halal).
- **Missing from the picture:** the prawns of nasi goreng, the egg yolk of chelow kabab.
- The four kinds of sinigang, adobo, kare-kare and the other recipes of the kitchen take their pictures from `content/menu` like every dish, under numbers that begin with k where the library has none.

## 64. Danger and alcohol: what the notices say (food safety, allergens, legal)

Written by Claude on 29 December 2026 from general knowledge and the owner's words. Nobody with training in food safety has read it. Another session than the author has to review the code; that is not an outside review.

**A food expert, before any of the four recipes opens:**

- [ ] **The lines.** "Raw cassava sets free cyanide." "Unripe ackee is poisonous." "Undercooked fiddleheads make people ill." Are they true and enough? The last two are for dishes that are not on the menu yet. Boiled fiddleheads have also been linked to illness, and nobody has named the poison.
- [ ] **The dishes:** isombe, kondowole, matapa, vakalolo. For each: may the recipe open, and does it keep the notice afterwards? The owner decides after the expert.
- [ ] **Yuca con mojo is open today without a notice.** It boils peeled cassava roots until soft. Decide whether that needs the notice, a sentence about sweet and bitter roots, or nothing. The danger test names it, so that no other cassava dish slips through. Tapioca starch and pearls are not marked.
- [ ] **Other foods that can poison** and have no notice: red kidney and navy beans that are not boiled hard, taro and its leaves, bamboo shoots, wild fungi, green potatoes, pufferfish (Kucino has none). Decide whether any belongs in `packages/domain/danger.ts`.
- [ ] **"An expert is with me"** is the reader's own word. Kucino keeps no record of it and cannot check it.

**Alcohol:**

- [ ] **The sentence:** "Not for children or during pregnancy. Cooking does not remove all of it." Is it right for a dish that simmered for hours as much as for a quick sauce?
- [ ] **What is not marked:** vinegar of wine or cider, soy sauce, miso, mustard, vanilla extract (about a third alcohol, used by the spoon), and bought sauces whose label may name alcohol. People who avoid every trace are not told. Decide whether vanilla extract needs a word.
- [ ] **Words for alcohol** in 71 languages were written by the author; most have not been read by a native speaker. Begin with "Danger: poisonous" and "Do not cook this without an expert."
