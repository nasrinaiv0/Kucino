# Kucino implementation journal

This running record accompanies [the feature scope](immersive-recipes.md). Each checkpoint has a local Git inventory from `npm run handoff` in `.cache/handoffs` and the implementation history is reviewable with `git log --stat`. Regenerate the inventory with a known base after a new checkout. No release approval is implied. Uncommitted work remains subject to review.

Newest first from here on: the entries below the first group are in the order they were written.

## 29 December, danger and alcohol are said on the dish (Claude)

The owner: "Add danger notice for poisonous and contains alcohol. notice to not cook if they don't have experts."

- **Danger: poisonous.** Isombe, kondowole, matapa and vakalolo say under their name, on a reddish tile, that raw cassava sets free cyanide and "Do not cook this without an expert." Their cards say "Danger". Their recipes stay closed until a food expert has read them. One list, `content/danger.json`, decides all of it.
- **If one of them opens,** Kucino first asks "Only with an expert", with "Go back" chosen. The planner, the chat, the week and Home never propose one.
- **Contains alcohol.** One rule in `packages/domain/alcohol.ts` reads the ingredients of every recipe. It finds 32 dishes cooked with wine, beer or spirits: a yellowish tile on the page, "Not for children or during pregnancy", "Cooking does not remove all of it", and a small glass on the card. None of them carries the halal mark, and a test keeps it so.
- **Read again before it went on:** sweet wine and sweet sherry were taken for harmless, and the test that no week holds a dangerous dish could not fail. Both are put right.
- Fourteen new texts in all 71 languages. No native speaker has read them. For a food expert: [review request 64](review-request.md).
- The three mixed drinks come with the North American menu.

Tests: `danger`, `alcohol` (unit), `danger.spec.ts`; all on GitHub.

## 29 December, food in pots with handles stands larger (Claude)

- **The camera fits the pan and not its handles** (`apps/mobile/viewer/figure.ts`): the handles may reach into the margin by an eighth at most. Kimchi stew, three-cup chicken, tteokbokki and dongpo pork stand larger on every screen, and nothing is cut off. Seen at 320, 390 and 951 px.
- **GitHub's checks** give up a download of the finished build after two minutes and try again. One had hung for twenty.

Tests: `geometry` (a new one for the handles) here; all on GitHub.

## 29 December, a taller touch on Android and one dish taken back (Claude)

- **The tabs keep 48 px to touch on Android.** The slimmer bar had left them 44, which is Apple's measure. The bar stays 52 px high and looks the same. The test on a small Android phone had caught it on GitHub.
- **Peking duck is out of the app in 3D again** and shows its photographs. It went live before a second look at the view people see first was finished: there its slices have dull, thick skin, and the photograph is better. It comes back when it wins.
- **A new rule for every dish in 3D:** it replaces what is in the app only if it wins or draws at the usual view and close up. The form from all sides counts after that.

Tests: `phone`, `glass`, `bend`, `plates`, here; all on GitHub.

## 29 December, Explore's head, the last corrections (Claude)

- **Filters stays on its glass.** A general animation of buttons also moved this one, so it slid in when Explore
  opened and would have lagged behind its glass in a scroll. A test compares it with the row in every picture.
- **A phone on its side** shows the name, the search and the two buttons in one row, as a tablet does.
- **A chosen ingredient** comes back into sight after the phone is turned or the letters grow.
- The 3D workshop keeps the outlines a dish uses, so a build comes out the same on another computer.

Tests: Explore's head, small glass, phone gestures and the four files that failed on GitHub, here; all on GitHub.
## 29 December, made ready for the two stores' reviewers (Claude)

The owner: "learn from this and make sure kucino is fully compliant with apple and google requirements", after Apple stopped another app because its description had no link to the terms of use.

- **App Store description:** the line "Terms of Use (EULA)" with Apple's own agreement, beside our terms and policy. `tools/store.ts` refuses an Apple description without it, in every language.
- **A second set of store texts** for the day plans are sold (`store/listing/*/plans`). The tool refuses one that says "nothing to buy", leaves out a plan's name, its length, that it renews or how it ends, and refuses a price anywhere.
- **Plan page:** right under the button to buy stand the plan's name and length, "Terms of Use", "Privacy Policy" and, in the iPhone app, Apple's agreement. After the free days it says that Kucino needs a plan.
- **Account:** "Manage plan" for somebody with a plan of this phone's store, and before an account is deleted a sentence that this does not stop the store from charging. Apple and Google ask for these.
- **Google's words** "not a medical device and does not diagnose, treat, cure, or prevent any medical condition", exactly.
- **Terms for that day** are a draft in `docs/legal/drafts`. Nothing shows it and the build refuses it.
- **Every rule of both stores** was read again on the stores' own pages and compared with the code: [store/README.md](../../store/README.md#review-rules).
- **Not done, and needed before plans are sold:** a demo account for the reviewers that needs no one-time code; the reviewer on the table of testers; screenshots; a try on real phones.
- Tests: `store`, `plan-papers`, `terms-plans` (unit), three new ones in `plans.spec.ts`. **The unit test of the catalogues fails until three new texts are translated.** The button on the account page and the longer sentence after the free days came after the one build of this work and were not seen in a browser.

## 29 December, Filters and Me flow into one pill, and the iPhone app opens (Claude)

The owner: "I want filters and Me button will combine like a liquid then becomes two buttons when scrolling. Me is at the right side."

- **Explore's head:** at the top of the page Me and Filters are two drops of glass. As the search comes up to them they reach for each other, a neck forms, and they are one pill of two buttons, Me on the right. It follows the finger and turns back anywhere. With less motion it simply changes over. Where Me stands with the tabs (a Duo's side strip, an upright rail) nothing flows, and each keeps its own glass.
- **How:** `explore/drops.ts` holds the sums for the outline, `explore/flow.ts` moves and cuts, `styles/flow.css` draws. Only transforms and a clip are changed while scrolling. In the iPhone app these three surfaces are now drawn by the page and not by Apple's glass, because that cannot flow between two buttons of a page.
- **The iPhone app could not open** in Apple's simulator: WebKit refused to keep the key of the encrypted copy for offline, and the page gave up. It now goes on without that copy. A locked phone can refuse in the same way, so what could not be saved is held and saved with the next change. Nothing is ever stored unsealed.
- **Cooking on a wide screen:** ingredients that hold an allergen have their reddish tile there too.

Tests: `drops.test.ts` and `flow.spec.ts` (new), two in `offline.spec.ts`; `settings.spec.ts` and `apart.spec.ts` follow the new head.

## 29 December, the owner's pictures of 58 dishes (Claude)

- **In the app:** 240 pictures. Forty-six dishes that had only their ingredients now show the finished dish from above, close, cooking and on the table. The recipes of the kitchen (adobo, kare-kare, sinigang, pancit, tinola, aglio e olio, lemon gelato, pear compote) have all five, and halo-halo has its first. Nothing on the menu waits for a picture any more; tacos al pastor alone has four.
- **Sinigang shows the meat that was chosen:** beef, chicken and lamb each have five pictures of their own.
- **Adobo and kare-kare** no longer have a picture of pork kept back: the new ones show chicken and oxtail.
- Dishes of `content/recipes` that the library has no number for have one that begins with k.
- **Home still opens on halo-halo.** It used to because that was the only recipe with a photograph.
- **Gone with this:** a recipe with a photograph shows it on its card in place of the 3D still, so no card has steam any more. The dish in 3D on the recipe page is as it was, with its steam.
- Every picture was looked at beside its recipe. No pork on a dish marked halal, no meat on a vegetarian one. What differs is in the review request, section 62; the allergen facts follow the recipe.
- `content/menu` grew by 62 MB to 490.
- Tests: `tests/unit/menu.test.ts`, `tests/e2e/air.spec.ts`, `tests/e2e/experience.spec.ts`. The browser tests were changed and not run here.

## 29 December, every check on GitHub (Claude)

- **Every change that is proposed for main is now checked on GitHub** (`.github/workflows/checks.yml`): types, style, unit tests, the build, and every browser test in eight parts. No secret, nothing is published, and it does not start in a private repository, so it costs nothing.
- **Tests that had fallen behind the app were put right:** Explore's person button makes room for the search, the settings stand beside their list from 1200 points, and dish cards say which allergens an ingredient holds.

## 29 December, a workshop for dishes in 3D that anybody can run (Claude)

The owner, 29 December: "remember codex will only help to create 3Ds", "make codex starts in north america", and a second Codex for the vegetarian menu. For that everything needed to build a dish now lies in the repository, in [`tools/dish3d`](../../tools/dish3d/METHOD.md).

- **Three commands.** `setup.sh` prepares Blender as a Python package, the two measuring models (checked by SHA-256) and the C++ forge. `make.sh <dish>` goes from the photograph to a sheet of nine pictures. `pack.sh <dish>` makes the app's files and checks them. Everything on the way lies in `.cache/dish3d`.
- **From nothing.** A dish that was never measured gets its rim, its outlines and a first draft by itself. Where the photograph cuts a plate off, the rim goes on outside as a whole plate.
- **The photographs of the menu.** The tools read `content/menu` in place of a library outside the repository. Of 283 older measurements 16 vegetarian ones were made on another picture; they were left out, and those dishes are measured again.
- **Dishes in whole pieces.** The newer Blender builder and forge came over with 41 dishes that were begun. They are starts and not finished dishes; nothing in the app changed.
- **Three lists.** `queue-codex.txt` (North America, then Europe), `queue-codex-vegetarian.txt` (169 dishes) and `queue-claude.txt` (40 to build anew, and the rest). A unit test makes sure that no dish is in two. 44 dishes have only a picture of their ingredients and wait for one from above.
- **No shared files.** Builders write only files with the name of their dish. `join.sh` puts packed dishes into the app and writes `plates.json`.
- **Tried out.** Three dishes were built again and look as before; haupia went from nothing to packed, joined and taken back; rosti, an AVIF photograph, went from nothing to a draft. Each plan keeps the outlines its pieces use, because the measuring model does not find every part on every computer.
- The forge is compiled once for each state of its source, so two dishes can be finished at the same time.

Tests: `dish3d.test.ts` (new), `plates`, `slim`, `forge`, `gloss`, `retouch`, `wares`.

## 29 December, the phone apps build in GitHub as Vayad does (Claude)

The owner: "use the actions in github scan how vayad did that".

- **Two store builds.** *iPhone app to TestFlight* and *Android app (AAB)* run only when somebody presses the button on `main`, because each signature and upload needs the owner’s own yes. The first job asks Apple, or opens the upload key, before a Mac is taken. Without keys the run names what is missing. Nothing goes to App Review or Google Play.
- **The same secrets as Vayad**, in the environment `app-stores`. The older set (`IOS_CERTIFICATE_BASE64`, `ANDROID_KEYSTORE_BASE64` and so on) is no longer read. No certificate is ever revoked, and only Kucino's own profile is replaced.
- **Native build** needs no key any more. It checks pull requests that change the apps, and asks for a Mac only when the iPhone app changed. By hand it also takes pictures of the app on an iPhone, an iPad and an iPhone Duo.
- **Mac retry** asks again when GitHub had no Mac, and never repeats what ran and failed.
- Build numbers rise by themselves. The steps for the owner are in [app-builds.md](app-builds.md).
- Not tried: nothing was signed or uploaded, and Apple was never asked. For Codex: section 61 of [the review request](review-request.md).

## 29 December, the food has a side of its own on wide screens (Claude)

- **Recipes** (`styles/beside.css`, `gallery/beside.ts`): with two panes the dish and its pictures stay large on the first side, and the words, ingredients and steps scroll beside them. The same on a menu dish and a chef's page. "Start cooking" has a row of its own from 600 px and on a closed iPhone Duo, so it covers neither words nor food. On an upright iPad a chef's portrait leads the page, because a face does not fit half of it.
- **Home** (`styles/wide.css`): the deck is as large as the window allows, the menu tables stand side by side, and the chefs are in one row. **Explore, the menus and the chefs** have three to twelve columns, the search and the filter share one row with the name, and a last row is filled where the number of cards allows it.
- **Cooking** (`styles/cooking.css`): what goes in is on one side as large pictures; the words, the timers and the buttons are on the other, and only the words scroll. A step that needs nothing shows the dish.
- **Half open:** like a laptop, the food is above the bend and the words and buttons are below it; like a book, nothing lies on the bend. On an iPhone Duo the way back stands in the strip under the camera.
- Phones under 600 px and a phone on its side keep their layout.
- Not looked at on a real iPad, foldable or iPhone Duo; the bend was told to the page by the test.
- Tests: `tests/e2e/wide.spec.ts`.


## 29 December, corner buttons in one place (Claude)

The owner, with a screen recording of Explore, "Me" and Settings: "the settings and the me icon is not aligned".

- **One place and one size.** The person on Explore stood 4 px higher, 6 px further in and 2 px smaller than the gear on "Me", so it jumped when one page followed the other. The person, the gear, the filter and the round arrow now share `--corner` and `--corner-top` (`styles/bars.css`), and stand in line with the title and the cards.
- **The arrow stays below the clock.** With a notch the arrow of "Me", Settings and the menus did not count the status bar and would have lain under the clock in the installed app.
- **Names of allergens on one line.** They lie at the foot of every tile, so in one row they stand side by side ("make it fixed placement at the bottom to align them together").
- **A tab that did not open.** The words on an allergen tile were called `held`, as is the bar of tabs while a finger is on it, and took its layout: a tap on "AI Plan" could open Chefs. Never published; the words have a name of their own.

Tests: `corner.spec.ts` (new, phone and tablet with a notch), `desk.spec.ts`, `facts.spec.ts`, `apart.spec.ts`.

## 29 December, a layout for every screen, and a reddish tile on allergens (Claude)

- Owner, 29 December: different layouts for tablet, iPad, foldable phone and iPhone Duo; nothing overlaps; use the whole screen; the chat in two columns with the presentation at the left; settings organised; a mark on an ingredient that contains an allergen, first as a red border, then as a reddish background instead.
- **Where the tabs stand** (`apps/mobile/shell/shape.ts`, `room.ts`, `styles/room.css`): at the foot of a phone, named at the top of an iPad, as a rail beside the page on Android tablets, opened foldables, desks and a phone on its side, and on the camera's side of an iPhone Duo. The page decides by its window; the phone app may say more (`room:<bars>:<clear>:<fold>`).
- **Two panes** from 840 px (`styles/desk.css`). Chat: the dish in 3D, the plan and the week at the first side, the talk at the other (`plan/window.ts`, `plan/live.ts`; one dish is drawn at a time). Settings: the list stays, and what is opened stands beside it, also the legal pages and the help (`settings/desk.ts`). Planner: all seven days on the screen.
- **The chat is fetched when it is opened** and kept for offline use, which takes it out of the code before the app opens.
- **Nothing floats over anything else.** Explore's search row is the head once the large name has left, and a page fades out before it reaches what floats. `tests/e2e/apart.spec.ts` measures it on 15 pages in 8 sizes.
- **Reddish tile** (`apps/mobile/facts/held.ts`, `packages/domain/allergen-lines.ts`): every ingredient with an allergen stands on one, with the allergen in words. Whoever named allergies sees only those, and on yellow what may be in it. The rules read the ingredient's name and need a food expert (review request, section 60). They found one fact the dishes lacked: chestnuts in matcha anmitsu.
- Not looked at on a real iPad, foldable or iPhone Duo.
- Tests: `tests/e2e/{apart,desk,facts}.spec.ts`, `tests/unit/{shape,allergens}.test.ts`.
## 29 December, glass after iOS 27.3 and a slimmer bar (Claude)

Newest first from here on: the entries below "signing in" are in the order they were written.

- Owner, 29 December: "fix the glass effect it should be the same with ios 27.3" and "make the bottom nav bar slimmer".
- The look, one set of values for Chromium and Safari (`pane` in `apps/mobile/shell/bend.ts`, `styles/material.css`): the edge bends nearly to the middle (depth and reach 0.48 of the height), frost of 4.5 px so that words behind it cannot be read, light from straight above (a fine line on top, a weaker one below), an edge a little darker than the middle, no white ring. In the dark theme the glass is a light grey over the page and the open tab a darker place in it.
- The Ask field has the same glass with a thicker veil. Sheets stay frosted, and so does the head of Explore, whose glass flows from two buttons into one pill.
- The drop stands 7 px above and below the bar, is drawn longer and thinner by a fast finger, and settles with a stiffness of 300 and a damping of 28.
- The drop is a lens now: its rim squeezes what lies past it into one thin soft band along the whole outline. Before it had a flat, hard end at the top and bottom, and marks were cut there.
- **Drawn glass in Safari stays off by default**, `?glass=on` shows it. A swipe costs the page 58 % more than frosted glass, 140 % before; 35 % was agreed. It is drawn only at the foot, less often the faster the page moves, read ahead at rest, and steps down and off by itself on a phone that cannot keep up (`shell/strain.ts`). Numbers in [ui-kit.md](../design/ui-kit.md).
- The bar is 52 px high instead of 60, its marks 25 px instead of 28. Every tab keeps 44 px to touch.
- Repaired on the way: in Safari the rim of the drop could show another part of the page than the one behind it. The Ask field was 58 px high and its round button off centre, because of a margin meant for another button.

## 29 December, two faults seen on an iPhone (Claude)

- **A glowing box around "Get ready"** and other headings. A heading takes the focus so that a screen reader begins there; Safari then drew the mark that belongs to buttons. Now nothing that cannot be pressed is marked. Buttons and fields keep theirs.
- **The head of Explore lay over the search field** after scrolling. The search row is now the head once the large name has left, and what is scrolled fades out before it reaches it.
- Seen in Chromium only, not yet on the phone.
- Tests: `tests/e2e/focus.spec.ts`, `tests/e2e/apart.spec.ts` (15 pages in 8 sizes at 5 places each).

## 29 December, the apps tell the page where the tabs, the camera and the bend are (Claude)

- **iPhone Duo** (`Room.swift`, `RoomWord.swift`): the app tells the page at which side iOS stands its bars, how far the camera and the clock reach down there, and where the screen bends while it is half open. It says so again on every change. Older iPhones and iPads answer that there is nothing to tell, and the page goes by the shape of its window.
- **Android foldables** (`Fold.java`): the bend comes from the library the phone's maker puts on the phone, without adding one to the app. Folding, a keyboard or another screen no longer starts the page again. A phone on its side has no black strip beside its camera before Android 15.
- **Xcode 27.0 cannot build the app any more;** 26 can, without the Duo part, and 27.1 and later can with it. Both pipelines name 27.2.
- **Checked on Linux only:** `tests/native/check.py` 31 of 31, the Android host tests 18 of 18, the store APK assembled. The Swift was checked against stand-ins and not by Xcode, and no device ran either app. Codex has to review it: [review request 59](review-request.md), with what is not verified and what to look at.

## 29 December, more dishes in 3D (Claude)

- **Peking duck,** built piece by piece from the owner's picture: the ring of slices with skin and meat, the scored breast on its band of meat, the plate. The C++ forge was the last step. 80,003 triangles in full, 1.4 MB; 0.9 MB for lighter phones.
- **Checked beside its photograph** by a separate reviewer: 8 of 10, not a wide pass. Still weak: the skin on the slices is darker than the photograph from behind, and the meat side of the breast is too even. **Inferred:** the height of the breast, its sides and back, and the meat under it. The sauces, the pancakes and the table are not part of the model.
- **The packer** (`tools/slim.ts`, `tools/mend.ts`): a dish of many small pieces that has more triangles than a phone should turn is thinned further, only as far as it must be, and refused beyond three tenths of a millimetre. A thin leaf whose two sides cancel out, or a corner where the picture runs nowhere, keeps the direction it had; before, such a dish could not be packed. Dishes packed earlier are untouched. Tests: `tests/unit/slim.test.ts`, `mend.test.ts`, 8 of 8.

## 29 December, seven free days, then a plan (Claude)

- Owner, 29 December: without signing in, limited use for seven days; then signing in and a plan, bought only in the App Store or Google Play. The rule is switched off (`plans.required`), and nobody sees any of this until the owner switches it on.
- `apps/mobile/plans/gate.ts`: after the free days every page leads to the plan page, except help, the legal papers, somebody's own data, signing in, and a dish that is on the stove. "Me" says from the first day how many days are left and that a plan is needed after them; it is never called a trial.
- The plan page (`page.ts`, `open.ts`) says what a plan gives. On the website nothing is sold: it says that plans are bought in the apps. The words are in all 71 languages, written by machine and read by no native speaker.
- **The first day is kept only while plans are needed.** With the rule off nothing about it is stored, and "Erase my data" takes away one that was. With the rule on it stays after erasing, and the erase page and the privacy policy must say so before the owner switches it on.
- Tests: `tests/e2e/plans.spec.ts`, `tests/unit/shop-plain.test.ts`, `plan-seat.test.ts`.

## 29 December, what an independent attack found in the console and the shop, closed (Claude)

An attacker's session tried the joined branch (812ac52) on a throwaway copy and found seven things. Each is now a test that failed before and holds after. Nothing was applied to a hosted project; both migrations were changed in place, because neither is applied anywhere. The applied `20261228202144_accounts.sql` is untouched.

- **HIGH, the password alone made anybody the owner until the owner had enrolled.** Now the owner sits down with a one-time set-up code from the SQL editor (`select private.owner_new('<address>');`), and the database pins the one authenticator that was set up with it. Until then, and for every other authenticator, nobody is the owner. The console's first page has the field "Set-up code" behind "First time, or a new phone?". [The owner's steps](store-listing.md#the-owner-console-sitting-down-the-first-time).
- **MEDIUM, junk kept the stores' notices out.** The stores' addresses count per caller and only what came to nothing; what Apple signed is always kept.
- **MEDIUM, a stranger locked the console's sign-in.** The sign-in counts by caller first; the count for everybody is only reached by callers within their own.
- **MEDIUM, one address used up the whole server's minute.** A count per caller stands in front (1,200 calls a minute), the one for everybody is 12,000, pages and pictures are counted apart. Behind a proxy the caller the proxy names is believed only from the proxy's own addresses (`KUCINO_PROXIES`); without the list nothing a caller can write is believed.
- **LOW:** a brake per person on `/v1/shop/accept`; a gift takes the shop's lock for the person and never overwrites a bought plan; on an equal moment a word never undoes "taken back".
- **Also:** `/v1/demo` says `person.id` beside the address (the store needs the account's tag), and the tests expect it; the console's browser test buys through the shop's own call instead of writing a plan row.
- **Taking it out again:** `docs/engineering/undo/shop.sql` and `owner.sql`, held to the migrations by a test (undo, then both apply again without an error).
- **A second attack found no way in and four things to close, closed:** the console's sign-in no longer counts one address over all callers (twenty places could lock the owner out); the server has no count for everybody any more (ten callers could stop the app for all; the 12,000 above is gone); failed posts at Apple's address are counted, 120 a minute for one caller, then `429` after a second, and what Apple signed is still always kept; `undo/owner.sql` refuses while the shop's tables are there, and `undo/shop.sql` runs in either order. Each has a test. What is left is in the review request.
- **Papers:** [data and API 6a, 6b, 6b-2, 6c](../data-api.md), [review request 57 and 58](review-request.md).
- **Not verified, said in the review request:** Supabase's own behaviour (`auth.sessions.factor_id`, enrolling below `aal2`, reading `auth.mfa_factors` as `postgres`) is from its source and documentation, not from a run; Vercel behind Cloudflare was not tried, and Cloudflare's pages could not be opened from here.
- **Checked here:** typecheck clean; lint 50 warnings and no error, none in a file of this work; `npm test` 746 tests, 745 pass in the whole run, and the one that did not (`account-outage`, a test of waiting times) passes alone three times of three; the database tests on a throwaway Postgres 16; the whole build passes with 413 KiB of code before the app opens; in Chromium `owner-console`, `owner-set`, `account`, `plans` and `settings`: 62 of 62.

## 29 December, in-app purchases joined to the accounts and the owner's tables (Claude)

- **Server:** `/v1/shop/accept` is answered for who is signed in, as the accounts' own door says, and for nobody the page names. `/v1/shop/apple` and `/v1/shop/google` are for the stores' servers: no page, no cookie, their own size limit and their own pace. Without the shop's secret every one of them is `404 shop_unavailable`. The hosted entry reads the same settings; the web host's routes already sent `/v1/…` to the function.
- **Database** (`supabase/migrations/20261229120000_shop.sql`, applied to no project): the table of purchases, the table of testers, and four functions that open only with a secret whose hash the database keeps. The secret is made in Supabase's SQL editor and pasted into Vercel, nowhere else. A plan is written only through `private.set_plan`; one purchase belongs to one account; a refund ends the plan in the same moment; a deleted account's purchases go with it; "plans are required" now waits for a kept purchase from a live store.
- **Apple's root** was compared with the certificate file in the npm package `@foxy.io/apple-pay-decrypt` 2.0.1 and with the constant in `app-store-server-api` 1.0.0: the same. A test holds certificate and pin together. Apple's own page is still to be looked at once.
- **Tests:** every wrong caller of the database functions (`supabase/tests/shop.sql`), and the whole way through the server onto a throwaway Postgres: bought, at once in the plan, another person with the same purchase, refunded by a notice from "Apple", the older notice after the newer, the account deleted.
- **Checked here:** typecheck clean; lint without errors; `npm test` 720 tests, 715 pass. The five that fail failed before this work on this branch: three want `build/library/index.json`, which this working copy does not have, one more is the recipe journey that needs the same, and one says the plan page's new words are missing from the other languages. Database tests 82 of 82 on a throwaway Postgres 16.
- **Others' files changed for the new rule:** `supabase/tests/owner.sql`, `supabase/tests/accounts.sql` and `tests/storage/owner-desk.test.ts` (which functions a guest may call; what makes "plans are required" possible), and the function `private.owner_write_settings`, written again in the new migration with one condition changed.
- **Papers:** [data and API, 6b-2](../data-api.md), [review request 58](review-request.md), [the owner's steps](store-listing.md#in-app-purchases-the-two-plans).
- **Not done:** nothing was applied to a hosted project, and no store, key or phone was used. The owner console has no button for testers. Google's push is still not checked for its sender.

## 29 December, the pages of the owner site (Claude)

- Owner, 29 December: "make the owner console that can manage and change the subscription of the users. Create a functional owner site that can configure all settings of kucino". These are its pages, at `/owner/`, over the engine of the entry below. No server code, contract or migration was changed.
- `apps/owner`: Enter (address and password, the authenticator's code, the first set-up), People (search, a person, give or end Premium, delete after typing the address), Settings (parts, limits, look, notice, dishes, plans; a switch or a stepper saves by itself and goes back if it is refused, texts and lists have a Save that comes when something changed), History (the log in sentences), Leave. Strict TypeScript without a framework or a new dependency; every answer of the server is read by zod before it is believed.
- `tools/owner.ts` bundles it into `build/owner/{index.html,owner.js,owner.css}` and can be run alone. The app's files, its offline cache and its opening are untouched. zod's messages in other languages are left out, which halves the script.
- The look is Kucino's Cozy colours by the device's light or dark, with the system's own letters: the page's rules (`apps/api/owner/page.ts`) allow no font file.
- Tests: `tests/unit/owner-pages.test.ts`, `owner-sentences.test.ts`, two more in `owner-apart.test.ts`; `tests/e2e/owner-console.spec.ts` runs the real server on a throwaway Postgres with the migrations on it, with sign-in by the stand-in. For that `tests/storage/cluster.ts` and `console.ts` give their parts to a browser test as well, and `doorway.ts` takes a keeper of rows.
- Evidence, with work/owner at bb59a1b merged in: `npm test` 675 of 675; `owner-console.spec.ts` in Chromium 17 of 17 (axe, width and 44 px targets on every page at 320, 390, 834, 1440 in light and dark, and 2560 in both); typecheck clean; lint 49 warnings as before, no error; the whole build passes with 411 KiB of code before the app opens. The other browser tests were not run again, but for `account.spec.ts`, which shares the doorway.
- Not tried: a real project, a real authenticator picture, a phone, Safari or any browser but Chromium, a screen reader.

## 29 December, the owner console's engine, settings and plans (Claude)

- Owner, 29 December: a console for the owner; seven limited days, then a plan bought only in the App Store and Google Play. This is the engine: contract, database migration (applied nowhere), server, and the settings applied by the server and the page. The console's pages and the shop are other work. Review request, section 57.
- `packages/contracts/settings.ts`: one catalogue (`parts`, `limits`, `dishes`, `notice`, `look`, `plans`), every key with a built-in value, read key by key so that a broken one falls back alone. No price in it. `packages/domain/standing.ts`: the one rule "may this person go on", used by server and page.
- `supabase/migrations/20261229090000_owner.sql`: `private.owners`, `settings`, `plans`, `owner_log`, and the functions over them; every call checks the table of owners, the second factor and the live sign-in in the database itself.
- `apps/api/owner`: `/owner/` and `/owner/v1/*` (enter, factor, verify, me, leave, people, plan, delete, settings, log, dishes), its own cookie, brakes and headers; 404 without a project. `apps/api/settings`: public settings read with the publishable key, kept a minute, never waited for; hidden dishes, parts and limits held by the server.
- The page reads `settings` and `plans` from `POST /v1/demo` (`apps/mobile/plans/state.ts`, `shell/parts.ts`): no tab, link or button for a part that is off, the owner's line on Home, the default look, limits from the settings. No new text for the 71 catalogues.
- Evidence and what was not run: in the handoff of this branch and in section 57.

## 29 December, signing in without a guest or an admin (Claude)

- Owner, 29 December: "no guest no admin. Just implement the signing in features. But user can use the app without signing in but limited." This stage changes no database and uses only the tables already applied. It stays switched off while the project is not named in the environment.
- The admin is gone: the page "Are you the admin?", `KUCINO_ADMIN_EMAIL`, `admin` in the contract and in every test, and the reading of `amr` that only served it (`apps/api/account/project.ts`, `token.ts`, `door.ts`, `routes.ts`, `packages/contracts/account.ts`).
- The word "guest" is gone from every text a person sees, in the code's three languages and the 71 catalogues: six texts removed, two added ("Signing in does not work right now.", cut from the line each catalogue already had; "You can plan {n} days", written by machine like the rest and read by no native speaker). `node tools/locales.ts` prints nothing. A unit test fails if a text speaks of a guest or an admin again.
- Nobody is asked to sign in when the app opens: the door after the first questions and `greet` are removed from `apps/mobile/main.ts`. Sign-in is the address, then the code, with a quiet "Not now" under it that leads back. The rows "Sign in" / "Account" in Me and Settings are as before, and so is deleting the account.
- Without signing in 20 hearts and 3 planned days are kept. At the limit the sheet names it ("You saved 20 dishes", "You can plan 3 days") and offers "Sign in" and "Not now". What was kept before stays.
- Evidence at this commit: `npm test` 624 of 624 (623 before, one new); `tests/e2e/account.spec.ts` in Chromium 11 of 11 against the stand-in (390 wide, and 320/390 dark/834 for the scan); typecheck clean; lint 49 warnings as before, no error; 405 KiB of code before the app opens. Not run: the other browser tests, WebKit, any phone, any real project.

## 29 December, in-app purchases: two plans, both stores, switched off (Claude)

- **Server** (`apps/api/shop`): reads Apple's signed transactions and V2 notifications with Node's own crypto and no new package, asks Google through an interface, and keeps one rule: a purchase belongs to one person, the newest word of the store wins, a sandbox purchase opens nothing except for a marked tester. Off unless its variables are set. 31 tests with keys and certificates made in the tests: other bundle, other person, expired, revoked, sandbox, forged chain, wrong algorithm, replay, two people with one purchase, notifications out of order.
- **Page** (`packages/contracts/shop.ts`, `apps/mobile/plans/shop.ts`): the channel `shop` and the state of buying as one of eleven kinds, with no look. Fetched when the plan page opens; a test holds that nothing the app starts with imports it. A Google proof may now come without its plan: Google Play does not tell the phone the plan of a purchase it finds later, and the server takes it from Google anyway.
- **iPhone** (`Shop.swift`, `ShopOrder.swift`): StoreKit 2. Listens for transactions from the first moment, finishes one only after the server accepted it, and "manage" opens Apple's own sheet. Checked on Linux against a stand-in for StoreKit, never by Xcode.
- **Android** (`Shop.java`, `ShopOrder.java`): Google Play Billing 9.2.1, the newest on 28 December. The build still has no Gradle: `billing.lock` pins 56 files by hash, `libraries.py` unpacks them, refuses machine code and joins the manifests, and R8 leaves out what nothing reaches. The unsigned store bundle grew from 48,593 to 426,059 bytes. Built twice, the same bytes.
- **Papers:** [the owner's clicks in both consoles, the variables, and what the rules say](store-listing.md#in-app-purchases-the-two-plans); [review request 58](review-request.md); the privacy answers now declare Purchase History on both stores, and the privacy manifest with them.
- **No price is in any file.** The app shows only what the App Store or Google Play returns.
- **Not done:** no account, key, purchase, upload or signing; no phone ran it. The pinned Apple root and Google's field names are from memory, because `www.apple.com`, `developers.google.com`, `support.google.com` and `supabase.com` were refused by this machine's network. The server's routes are not yet joined to `server.ts`.


## 20–21 December 2026, foundation

- Inspected both upstream branch trees, merged architecture PR #1 and the complete design and requirements set. Baseline e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2. Scoped Codex ownership was explicitly authorized. No application code existed. Added the isolated Node 24 TypeScript workspace, exact dependency lock, formatter, strict compiler settings, build exclusions and contract tests. No project secrets or production endpoints.
- Built immutable catalog validation, exact fractional and ranged ingredient scaling, English and Filipino measurements, recipe and cooking contracts, ownership-scoped SQLite migrations, durable sessions, optimistic revisions, independent timers, idempotent completion, bookmarks, pantry safeguards and tests. Details in [session store](session-store.md). A pre-integration run passed 65 tests. This earlier run does not cover following revisions.
- Added local HTTP service, disposable synthetic profiles, request validation and isolation, public and per-actor restricted media authorization, integrity, takedown and scene binding. Implemented offline GLB import validation, simplification, embedded images, meshopt compression and content-addressed delivery.
- Imported six versioned Filipino adaptations and one Italian adaptation, with source and changes in [recipe credits](../../content/recipes/README.md). The owner chose an open-license demonstration. Additional request for historical public-domain chef content is pending separate source verification. No inference of endorsement or chef license.
- Created original ingredient, dish and studio assets in content with procedural tools and model tests. Added native UIKit and Android viewer evaluation projects and [native evidence notes](native-recipes.md). No signing or production deployment.
- Owner clarified worldwide access includes France. Any earlier exclusion is superseded. Added worldwide policy tests and [market guidance](worldwide.md). Local cultural and legal review remain necessary. Owner requested iOS behavior, frontend-quality.md, fewer repetitive reviews and persistent documentation. Added a single project reviewer specification, checksum inventory and fixture test covering changed, staged, new, deleted and linked files. No review has been granted.

## 21 December, interactive rendering in progress

- Implemented measured slot layout, viewport and label separation checks, reversible 1080 ms motion, multi-pointer intent, geometry support bounds, on-device integrity checks and resource cleanup helpers in apps/mobile/viewer. Tested the pure geometry, intent, viewport and handoff fixtures. The WebGL 2 studio uses Three.js r187, generated linear HDR environment, PBR, key shadows and soft contact shadow textures. tools/previews.ts uses the same renderer to generate local stills.
- At the 14:49 UTC workspace resumption, confirmed restored files and branch. The first Playwright renderer check ran in Chromium with software WebGL 2. Scratch outputs for adobo, chicken, garlic and soy were inspected. A sandbox-only Chromium crash was resolved by running the approved local browser process with IPC. Six cooked dishes and 52 raw ingredients exist at this point.
- Next steps at this checkpoint include an interactive application, Italian API integration, pinned media binding, chef-source audit, browser and platform evidence, review and fresh checks. See later entries for completion status. Use the exact final report for acceptance.

## 21 December, additional catalog and working components

- Added multilingual recipe names and server-formatted units in Italian, including the sourced two-serving aglio method. Added historical editions of Artusi and Soyer with an exact source and version guard. Gastronomic context is independent of the visitor's location. No demographic or belief inference.
- Added separate cooked models and raw lemon, pear and sugars. Full set now has nine dishes, 56 indexed ingredient models and 84 lines. Integrated static WebP previews, SHA-bound thumbnails, model integrity checks, gesture controls, adaptive rendering, camera-facing groups, measured labels, geometry bounds, collision rejection and viewport-aware state. Compared AgX, ACES and Neutral with the actual assets. Selected Neutral for more natural sauce and skin color.
- Implemented DOM components and detail view, ingredients, recipe method, edition credits, localization, accessibility controls, session client, encrypted IndexedDB recovery with pending revisions and short grants, public shell cache, build script, platform policies and browser test contracts. Scoped host checks included two matching unsigned Android builds. No signed app or successful iOS or Android device acceptance. Further work is tracked in CONTINUE.md.
- At 22:23 UTC restored the working tree. The owner requested commits, PRs and transferable handoffs. Preserve all scoped paths, omit personal records, artifacts, credentials and shared toolkit files. The development branch remains in review.

- Draft PR #2 now contains the initial handoff. Connected the public shell to a pinned recipe hash, server data, language and theme settings, ingredient exclusions held only in memory, saved recipes and confirmed history in apps/mobile/main.ts. Browser startup still needs the guide and style modules. Recorded the owner’s 5% checkpoint instruction in CONTINUE.md.

- apps/mobile/guide.ts connects recipe preflight, critical safety checks, local-only narration where available, independent timers, pause/resume, conflict recovery and explicit confirmation. TypeScript passed. Importer validated 65 models and rebuilt 24 raw assets after the final authoring pass. Browser verification follows styling.

- Added the 30% safe-area viewer, editorial typography, theme and layout rules, floating controls, guided sheets and thumbnails regenerated from the final raw models. First Chromium exercise reached synchronized 1½ batches (6 cloves of garlic). An ambiguous test matched the canvas and the dedicated Reassemble button. Changed the test to exact accessible name and started a full rerun.

- Captured the actual light Chromium views and measured projection data at b9d5afe in docs/evidence/b9d5afe. All 106 Node tests and six Chromium flows passed. WebKit passed three encryption tests, while the three full UI tests initially failed because WebKit received HTTP 403 on the same-origin bootstrap. Preserve strict origin validation and resolve client header behavior.

- Catalog now verifies the reviewed recipe, source, raw model and preview digests via content/bindings.json. Normal builds never rewrite these pins. tests/contract/publication.test.ts passed for 84 lines across nine editions and both quality levels. TypeScript passed. Changing Referrer-Policy to same-origin restored a real WebKit origin and HTTP 200 during bootstrap. The API still rejects opaque and foreign origins.

- Added npm run review, lock integrity and secret-pattern checks, SBOM generation, native build details, runnable handoff and README. The scoped HTTP 404 fallback fixture now explicitly blocks service workers so Playwright intercepts media. Both browser reruns passed. Unsigned Android build and 10 native static and policy checks pass. Robolectric’s system Back fixture has been expanded to track real history entries, with the final task-background assertion under investigation. npm audit reported zero vulnerabilities.

- Robolectric was using the platform default handler. Mirrored the manifest predictive-Back flag in the synthetic application and asserted the dispatcher is active. All 6 Android host tests then passed on API 35. The consumer now tracks live system dark appearance. Applied the project formatter and fixed lint errors and warnings, including optional test fixture checks, CSS cascade and callback returns. Full exact-commit review follows.

- Independent Codex review of 6f3acf8 found the first normal-motion opening could cancel its own downloads. Reproduced one projected object instead of three. Clear raw models only at the closed endpoint. The regression passed in Linux Chromium and WebKit. Zoom now maps the full gesture range to the available frame, two-finger gestures cancel pending swipes and drag samples inform adaptive resolution.

- Reproduced the loss of elapsed time before server receipt. Timer intents now carry a bounded observation time through the queue, API and domain logic. Eight clock and timer tests passed including lost requests, duplicate acknowledgements, later pauses and future dates. Guide preflight shows scaled totals, optional status and preparation. Step headings regain focus after asynchronous changes. Guide and clock-change tests passed in Linux Chromium and WebKit after the clock fixture began injecting its wall clock before page initialization. See offline.md.

- Separated candidate parsing from publication in the catalog and proposal tool. Cards, detail and session authorization require the pinned multilingual digest. A verified still survives missing geometry and respects retirement. Both new regressions failed before the fix. All three publication tests, proposal byte comparison and typecheck passed. Linked the renderer evaluation, schema, reproducible authoring commands, measured caps and agent entry point. Rebuilding adobo identified a difference between the earlier rice mesh and the latest generator. Comparing local candidates before updating any source pins.

- Rebuilt all nine cooked dishes using Blender 4.3.2 with 64 ambient directions. Seven matched byte-for-byte. Accepted the two seeded rice refinements after side-by-side inspection, reimported both tiers, rendered fresh adobo and kare-kare stills, and reviewed the four isolated asset and image digest changes. Updated measured budgets. Cooked asset checks and three publication tests passed with zero importer warnings. Added a --verify authoring mode to check for future binary drift in temporary storage. Its full second rebuild is in progress.

- The read-only Blender rebuild matched all nine published dish files. For recovery, tested the previously destructive 404 queue response and the active guide retaining a retired recipe. Narrowed removal to that edition, continued sync of the other drafts, checked missing sessions separately, and removed stale views. All four new cases across Linux Chromium and WebKit passed. Typecheck passed. Follow-up covers account changes across tabs and failed reset requests.

- Reproduced a stale tab receiving 200 instead of 401, offline reset discarding retry state and an open guide surviving reset in a second tab. Require the cookie and matching profile precondition on private API requests, reject mismatches, broadcast confirmed resets, check restored pages, clear only the matching vault and allow retry on failure. Updated the HTTP, security and offline handoffs. Typecheck, the integration journey and six guided or reset flows across Chromium and WebKit passed.

- Cards now expose the source yield. Guided confirmation records the selected whole servings or half batches. History names and shows the date, time, amount and edition. Opening a meal retrieves matching scaled lines without putting quantities or session IDs in URLs. Both Chromium and WebKit guided cooking runs passed, including recording 1½ batches and reopening six cloves of garlic. Typecheck and build passed. The CPU Android test image stopped during boot and yielded no app capture.

- Reorganized CONTINUE.md at the owner’s request. It distinguishes unimplemented capabilities from existing work awaiting evidence. Each gap points to an action, starting files, acceptance evidence or required external authority. Removed the obsolete initial task list. Browser quality changes are being tested separately.

- Added projection diagnostics and independent screen-space assertions for every visible model and control. Tested phones, landscape, tablet, desktop, safe-area offsets, RTL stress, enlarged text, full-turn label stability, zoom, interruption, idle and context loss. The first axe run caught redundant names conflicting with visible labels. Use the visible button contents and a single shared control name. Both engines passed the focused rerun including automated WCAG rules in light, dark and guide states. Multi-touch injection is Chromium only. Updated frontend-quality.md.

- Added npm run evidence and its reproduction guide. The script checks a clean revision, isolates the API and captures catalog pages, authoritative labels, on-screen bounds, JS heap, Three.js allocations, submission intervals and normal-motion video. Typecheck and formatting passed. Running against this new revision next.

- Updated docs/product-requirements.md, docs/delivery-roadmap.md and docs/engineering/immersive-recipes.md to connect the 30% viewer, versioned labels, native testing, regional respect including Italy and availability including France to the explicit release gates. Marked the original pre-push scope as historical. Rechecked Markdown paths and Git whitespace. No runtime change.

- apps/mobile/guide.ts and tests/e2e/connectivity.spec.ts — With the real worker and encrypted store, Chromium and WebKit both restored offline text and session progress yet failed to leave Awaiting sync after server acceptance. Listen for the precise confirmed session, recipe and edition, handle conflicts and retry, and release listeners on close. Typecheck, web build and both browser tests passed with exactly one history entry after reconnect and reload. Separate conflict test follows.

- tests/e2e/connectivity.spec.ts and docs/engineering/offline.md — A second client advances an active gelato session before the original client queues an offline finish. Chromium and WebKit both showed Progress changed, restored the authoritative step only on explicit request and returned an empty history. Formatting and typecheck passed.

## 22 December, mobile experience redesign (Claude)

- Owner requests, lead Claude for UI, motion and frontend. Based on feature/immersive-recipes f9488fd. Compact borderless layout for phones and iPad, swipe between dishes (replacing the four round controls), shorter instructions with unchanged recipe wording, typed servings, a photo gallery on a swipeable cylinder, softer type (Fraunces and Nunito) and the Cozy Bakery palette supplied by the owner. The palette supersedes the earlier forest and gold concept and still needs brand approval. Text on caramel is Dark Roast because white on #C68B45 is 2.9:1.
- One-finger sideways drag now changes dish. Turning uses two fingers, Shift-drag, a mostly vertical drag or the arrow keys. The 24px screen edges stay free for system back.
- Servings are only tidied on the client (apps/mobile/portions.ts) and are still validated and scaled by the server.
- Photos: tools/photos/fetch.py takes CC0, public domain, CC BY and CC BY-SA files from Wikimedia Commons chosen by a person in tools/photos/picks.json, strips metadata and records credit. The build verifies digests and licences (tools/photos.ts). Rights review of each chosen photo is still required before release.
- Needs Codex or owner review: cooked GLB serving lips changed, stills re-rendered and content/bindings.json re-pinned; Android launch colours changed; lite-tier antialiasing and pixel budget raised without hardware measurement. Not tested on iOS, Android or iPad hardware, nor in WebKit.
- Checkpoint, not a finished result: this commit carries the code, tests and the six new backdrops. The new dish and ingredient stills, the rebuilt cooked GLBs with their generator change and content/bindings.json follow together. No real photos are bundled yet, so the gallery is hidden: Wikimedia hosts are not yet allowed in the authoring environment. The full browser suite has not been rerun since the last fixes.
- Re-rendered all 65 dish and ingredient stills and reviewed them on light and dark. Accepted the candidate bindings: only six dish source digests (the cooked models without the painted rim) and preview image digests changed. No recipe text, raw model or language digest changed. This needs Codex or owner confirmation.
- Owner feedback on the preview: the Ingredients control is smaller with no fill (a page-colour halo keeps it legible; high-contrast mode restores a fill). Removed the hard line under the dish: the contact shadow was sliced at the canvas edge (a 60-level step on iPad), so its quad now ends inside the canvas, and stills fade out at the bottom.
- Further owner feedback: cuisine, difficulty and times are plain text with no fill or icons. Also removed the arrow buttons' drop shadow, which left a faint edge in the ingredients view, and fixed a 31px sideways overflow of the servings stepper at 320px with doubled text. On this state `npm run check` passed 124 of 124 and Chromium browser tests passed 20 with the photo gallery case skipped because no photos are bundled.
- Owner request: video tutorials. Each dish lists reviewed videos from content/videos.json in a single player at the top of Method. Nothing is requested from YouTube until play is pressed; the player is youtube-nocookie.com, sandboxed, and closes when a sheet opens. The server policy now allows that one host in frame-src. Identifiers came from web search. On 2026-12-22 all 27 were confirmed through YouTube oEmbed to exist and allow embedding, and titles and channel names were taken from it. Playback, regional or age restrictions and rights have not been checked. The iOS and Android shells still block all outside content, so videos do not play in the native apps. Needs Codex review (policy change) and owner and rights review of the chosen videos.
- Fixed a crash that predates this work: after a slow frame the ingredient shadows were stored with gaps, the next frame threw, and the 3D view froze partway through opening. Shadows are now keyed by slot. The affected browser test failed about 1 run in 6 before and passed 30 of 30 after.
- The photo fetcher now reads curated Commons categories first and retries when Wikimedia reports that it is busy, which it had been treating as no results.
- Owner request: a console to change dish photos. `npm run console` starts it on this computer only (127.0.0.1) and prints a link holding a one-time key. Photos can be added, replaced, reordered and removed, with undo. Uploads are re-encoded, which strips camera and location data, and need a confirmation of rights. "Update app" rebuilds the web app; installed apps receive changes with their next build. It is not part of the app API and is not hosted. The server, upload handling and new "Own photo" licence value need Codex security review; changing photos live for all users would need sign-in, hosting and storage, which are not built.
- Premium polish: whole dish thumbnails (shadows no longer cropped), video choices as titled rows, one left edge on wide screens, shorter search hint, recipe version moved to the foot of the start screen.
- Photos: six openly licensed Wikimedia Commons pictures per dish, chosen by eye and listed in `tools/photos/picks.json`, with author and licence in `content/photos/manifest.json` and shown in the app. The pear compote set is the weakest match: plain compote pictures are scarce, so five are poached pears with garnishes the recipe does not have. No rights review has been done. The fetcher asks Wikimedia for ready-made thumbnail widths and keeps downloads in `.cache/photos`.

## 22 December, full redesign (Claude)

- Owner request: redesign everything, more realistic 3D and motion, famous chefs, free high-resolution pictures. The palette, the 30% recipe stage, recipe text, scaling, safety content and cooking flow are unchanged.
- New screens: Home (a swipeable counter of dishes that turns in depth, current and saved recipes, chefs), Explore (search, ingredient filter, saved, history; it replaces the collection sheet) and Chefs (grid and profile). They share a floating tab bar. The approved AI Plan and Rewards destinations are not built yet, so they are not shown; they still belong in this bar.
- 3D: food materials gained clearcoat, sheen and a little carried light by name (`viewer/surface.ts`). A still dish is averaged from 48 differently lit frames (24 on the lite tier), alternating a soft key light and a sky dome, which gives soft shadows and contact shading (`viewer/develop.ts`). It starts 380 ms after movement ends, stops when finished, and gives up on devices slower than 45 ms per sample. The published models are unchanged.
- Motion: view transitions carry a dish or portrait between screens, the counter uses scroll-driven animation, ingredients tumble once in flight, and hot dishes steam for a few seconds. Each has a still fallback and respects reduced motion.
- Chefs: profiles in `content/chefs/chefs.json` with an English, Filipino and Italian summary, a source link, photo credit and a no-affiliation line. René Redzepi is left out after his March 2026 resignation from Noma over abuse allegations. Some facts were checked by web search and the rest are from general knowledge; all need an editor's check. A free photo licence does not clear a person's name or likeness for promotion, so publicity rights need legal review before release. The Filipino and Italian texts need a native reader.

## 22 December, realism, steam and categories (Claude)

- Owner request: more realistic and more appetising 3D, smoke effects, white text on dark buttons, better rice, meat and vegetables under the soup, filters and categories.
- Soup: the stock is now a clear liquid. Pieces below its surface are tinted by depth (`viewer/food.ts`), the surface carries reflections and floating fat (`viewer/liquid.ts`), and pieces are lowered to sit in it (`viewer/arrange.ts`). Rice is drawn with twice the grains. All of this happens on the device after the pinned models are verified, so no model file changed. Food light is softer and the backdrop deeper and warmer.
- Steam: a small shader layer over six hot dishes and a cold mist over two desserts (`viewer/steam.ts`). It leans with touch and swipes, stops when the page is hidden, shows one still frame under reduced motion, and can be turned off in settings.
- The nine dish stills are now made by `tools/previews.ts` with the viewer's own materials and camera sum, and `content/stills.json` records each dish's shape. A still therefore sits where the live dish will: measured at 390 and 834 wide, top and sides agree within 1 px. Before, stills were up to 14 px off on a phone and about 19% too small on a tablet (the tablet figure is calculated). Accepted the candidate bindings: only the nine dish image digests changed. This needs Codex or owner confirmation.
- White text needs a darker caramel. White on #C68B45 is 2.9:1, so filled controls use #A0672A, where it is 4.7:1.
- Categories: photo links for specials, soups, rice dishes, noodles and desserts on Home and Explore. Filters: country, main ingredient, difficulty and served hot or cold, combined with hidden ingredients. Choices live in the address, except hidden ingredients, which can reveal health details. `content/shelves.json` holds the sorting and the build fails if a recipe is missing. "Chef's specials" are picks made here for the owner to confirm; the page says they are Kucino's own and no chef is implied. Difficulty shows only where the recipe publishes one.
- Chefs can be narrowed by country and cooking. Eleven have a clear, openly licensed portrait and are shown. Six are written but hidden for lack of one: Anand, Arzak, Child, Forés, Puck and Smyth.
- Owner request: fewer buttons. The filter panel and chip rows became one icon beside search (and beside the Chefs title) that opens a sheet. Each group is a row showing its current value, one row opens at a time, and one button closes the sheet and states how many results there are (`shell/filter.ts`). Recipes, Saved and History are plain text tabs.
- Owner request: blend each photo with its name. Dish and chef cards dissolve into a flat fill taken from the photo itself, with the name in white on it (`shell/card.ts`). `tools/tone.ts` works the fill out at build time darkens it until white text reaches 8:1, then leans it towards Dark Roast so white plates and grey portraits do not melt into cold grey. The build now also decodes every photo and stops if its size differs from the manifest.
- Owner request: check every photo. All 54 dish photos and 11 portraits were reviewed side by side for sharpness, clutter and dish. The order changed so the cleanest true picture of each dish leads; the first photo is used on Home, Explore and categories. Two blurred or dark tinola photos, one cluttered pear photo, one dim halo-halo photo and the crowd shot of Massimo Bottura were replaced. Most openly licensed poached pears are cooked in red wine, which this recipe does not use, so they were passed over.
- Double tap to reset the zoom could be read as two single taps when a slow frame held up the first one. The wait now counts from when the app saw the first tap. In a repeated browser run it went from 3 misses in 12 to none in 12.
- The viewer now withdraws its "picture finished" flag as soon as a redraw is requested instead of with the next frame, which one browser test had caught as a race.
- The fat on the broth was too even and dense beside the real photos. Drops now gather in patches over a mostly clear surface. The sinigang and tinola stills were re-rendered to match and only those two image digests changed. This needs Codex or owner confirmation.
- Not measured on real devices. Adobo draws about 254,000 triangles at full quality, up from the doubled rice. At lite quality in the software renderer used for tests, an adobo frame takes about 40% longer than before this section and sinigang about 6% longer.

## 22 December, native video, credits and review guide (Claude)

- Owner request: let the iPhone and Android apps play the YouTube tutorials, with the work assigned to Claude although native code is Codex's. One player address may open in a frame and eleven hosts may serve it; see [native notes](native-recipes.md#video-tutorials). In WebKitGTK 2.52 the old rules blocked the player and the new ones load it in its frame while still refusing the same hosts to the page. The iOS app itself was not compiled and no device was used.
- YouTube asks for a player of at least 200 by 200 pixels. Ours was 166 high on a 320-pixel phone and is now never under 200.
- Owner request: say that recipes are not original. Chefs, chef profiles and Chef's specials now say so, and each recipe's credit says it is recreated from the linked source. The owner's wording was that recipes replicate the chefs' own. None of the nine do, so the text credits the real sources and says no recipe is a chef's.
- Owner request: a guide for reviewing agents, [review-request.md](review-request.md).
- Fixed a faint line above the recipe tabs, where a sliver of the card behind them showed through at fractional pixel sizes.

## 23 December, brief for AI recipe pictures (Claude)

- The owner asked for five original, realistic pictures per recipe, made by Codex only. Added [the brief](recipe-pictures.md) with 45 shots drawn from the nine published recipes, and a row in AGENTS.md.
- Prepared the app: a new "AI image" credit in the photo list, the enlarged view and the strip's caption, and `tools/pictures.ts`, which checks a batch, puts shots 1 to 5 first and records each prompt in `content/photos/made.json`.
- No pictures were generated. Next: Codex follows the brief on its own branch.

## 23 December, C++ food forge and new ingredient sculpts (Claude)

- Owner request: use C++ to make the dishes and ingredients look real. The owner also rejected the green papaya and tomato renders for looking like plastic.
- New [food forge](../../tools/forge/README.md), a C++ program that runs on the build machine. It rounds and refines the models, heaps real grains of rice, and traces how light moves around and through each food. Phones receive finished models. It adds no dependency and opens no files or connections.
- Sculpted again from real anatomy: tomato, green papaya, garlic, prawns, poached chicken, green beans, sugar palm fruit, nata de coco and milk. The others keep their shapes and gain finer detail and traced light.
- Shadows under food are now traced with each model instead of one grey oval, and they stay in place while food turns. The shadow table drawn only at rest is gone (`viewer/table.ts`), which removes the steps it left.
- Glass, stock and syrup are clearer. Bowls of liquid catch one soft gleam. The owner asked for a reflection of light and not of a window.
- Ingredient pictures are now made by `tools/previews.ts` like the dish pictures, so they match the live view. Before, Blender made them.
- All 9 dish models and all 56 ingredient models changed, with their pictures: 184 pins. This needs Codex or owner confirmation; recipe text, names, node names and quantities did not change.
- The lite tier keeps at most 42,000 triangles per dish, so older phones do not pay for the detail.

## 23 December, other meats, Blender sculpts and spills (Claude)

- Owner request: let people who do not eat pork cook the pork dishes. Sinigang is the only recipe with pork. It now has beef, chicken and lamb versions with their own ingredients, steps, safety notes, 3D bowls and tutorials. The recipe and safety text needs Codex and an editor to check it.
- A small "Change meat" button sits on the line of facts of any dish that has versions. It opens a sheet with the four meats. The choice is remembered on the device, applies on Home and Explore, and can be changed in recipe options. Hiding pork in Explore now shows a version without it instead of dropping the dish. Lists show one card per dish.
- The sheet says that Kucino does not check for halal or kosher. No recipe claims to be either.
- Owner request: use Blender with the C++ forge. Blender now sculpts fifteen ingredients and the meat in the four sinigangs, and pours loose foods into their bowls ([how](../../tools/raw/README.md#sculpted-in-blender)). This includes the cut papaya half, which the owner had rejected.
- Owner request: food moves when the dish moves. Soup tilts and swings in its bowl, pieces shift a little, and a dish that is pulled or spun too hard spills drops that land on the table, dry and fade. An ordinary swipe never spills, and neither does the app's own opening turn: a finger has to do it. The bowl itself tips when it is pulled past a swipe. Code: `viewer/sway.ts` (motion, no drawing), `contents.ts`, `spill.ts`. With reduced motion nothing sways or spills.
- 52 existing pins changed and 96 were added. This needs Codex or owner confirmation; no existing recipe text changed.
- The packed full-quality ingredient models grew from 14.8 to 23.0 MB in total, and the lite ones from 10.3 to 11.9 MB. A recipe loads only its own.

## 25 December, native glass, food laid apart, planner server (Claude)

- Owner request: use the native iOS glass for sheets and for the surfaces that hold controls. One helper, `apps/mobile/shell/material.ts`, marks the tab bar, search box, filter button, round buttons and every sheet. In the iOS app on iOS 26 and later a native glass view is placed behind each one (`apps/native/ios/Glass.swift`); everywhere else the page draws matching frosted glass (`styles/material.css`), and falls back to a plain fill when the person asks for less transparency or more contrast. See [native notes](native-recipes.md#glass). The Swift was type-checked against stand-in modules on Linux. It was not compiled with Xcode and has not run on a device.
- Owner request: check every 3D model for pieces that overlap or cut into each other. In 22 ingredients a piece hid or crossed another, most visibly the onion and tomato halves under the whole ones. `tools/raw/layout.py` now moves pieces apart as the app's camera sees them, and slices lie flat. A new test, `tests/unit/spacing.test.ts`, counts the separate pieces in every ingredient's outline. The 12 dishes were looked at one by one and needed no change.
- Blender's threads could flip the last bit of a vertex between runs. Each sculpt now runs on one processor core, and `node tools/forge.ts --verify` accepts a model that sits within a hundredth of a millimetre of the kept one, saying so.
- 102 pins changed (22 ingredient models in two tiers, and their pictures). This needs Codex or owner confirmation; no recipe text, name or quantity changed.
- Owner request: a planner that suggests dishes from a budget. This entry covers its server; the screen follows. `POST /v1/plans/generate` takes a budget in centavos, adults and children, a meal or "auto", a country or "auto", things to avoid, things already at home and the cook's own prices. It returns up to five dishes with a shopping list in whole packs, the till total, the part the cooking uses, what is left, and which other meals of the day the budget still covers. It stores nothing.
- Money is added in whole centavos with exact fractions (`packages/calculation/plan.ts`). A child counts as half an adult portion. A range in a recipe counts at its larger end. Where a recipe does not say how many it feeds, `content/meals.json` holds Kucino's estimate and the answer is marked as estimated.
- Prices are in `content/prices.json`, each with its publisher, date and link: 35 ingredients have one and 7 have none (lamb, bay leaves, peppercorns, MSG, annatto, chicken stock, dried chili). A missing price is shown as missing and the dish is marked "not sure", never as fitting. Nothing is guessed. Prices are Metro Manila figures from different weeks, some from single shops; the owner should choose a proper source before release.
- Typed requests are read by fixed rules in English, Filipino and Italian (`packages/domain/ask.ts`). No language model is called and nothing leaves the server. An allergy that cannot be matched to a food stops all suggestions until the person says what it is. "Halal" and "kosher" leave pork out and say that Kucino cannot certify anything.
- Calculations, the endpoint and the price file are Codex's areas. The owner asked Claude for the feature, so they are built here and listed for Codex in the [review request](review-request.md).

## 25 December, planner screen (Claude)

- The planner's screen is the third tab, AI Plan (`apps/mobile/plan/`). A person types one line, for example "500 for 2 adults and 1 child, dinner", and gets up to five dishes on the same swipe counter as Home, best first, with "Next dish" under it.
- The request is shown back as one sentence. Tapping any part of it opens one short form: budget, adults, children, meal and food from. The form asks the server once, when it closes.
- Under the dish: whether it fits, what the other meals of the day would add, and the shopping list with each ingredient's own 3D still. A row opens the price, its source and date, a field for the cook's own price, and "I already have this".
- "Whole day" builds one menu for breakfast, lunch and dinner with one shopping list. A meal can be taken off or put back.
- Every number on the screen comes from the server. The screen adds nothing up; a browser test checks that the printed total equals the sum of the printed lines.
- The last plan is kept on the device and shown, marked as old, when there is no connection. "Start over" clears it.
- A list of foods in a typed line now stops at the next wish, so "allergic to peanuts, halal, 900" no longer takes "halal" for an unknown food (`packages/domain/ask.ts`).
- The request's budget may be empty while the first message, which may name it, is still to be read. Nothing is suggested without a budget.
- The planner sends the chosen meat with each request, so the right version is priced. It is not stored or logged. This changes an earlier rule and is listed for Codex.
- Checked in a desktop browser with software drawing: 9 planner tests at 320, 390 and 834 wide, light and dark, with accessibility checks; 192 unit and integration tests. Not checked: the keyboard over the typing box on a real phone, Filipino and Italian wording by a native reader.

## 25 December, bottom bar, accent colours and soft icons (Claude)

- Owner request, with a picture: a new bottom bar. Every tab page now ends in a field, "Ask Kucino…", with a round plus on its left, and a row of icon-only tabs under it (`apps/mobile/shell/dock.ts`, `tabs.ts`). There is no bar: the page melts into a soft blur behind both. A line typed on any tab goes to the planner; the plus opens the planner's short form.
- Owner request: the open tab is told by its icon alone, solid and in the accent colour. There is no pill under it. Each tab still carries its name for screen readers and as a tooltip.
- Owner request: an accent colour can be chosen in the options: Caramel, Raspberry, Sage, Sea, Plum or Charcoal (`apps/mobile/shell/accent.ts`, tokens in `style.css`). Each set was checked for contrast in light and dark: white on the button colour and the accent text on paper at 4.5:1 or more. Paper and ink never change. The choice is kept on the device.
- Owner request: no rings or borders in the accent colour. Keyboard focus is now a soft neutral glow with no line. A field being typed in shows only its caret. People who ask their device for more contrast still get a plain outline.
- Owner request: no star shapes, and softer icons. All icons now come from Phosphor Icons (MIT): two-tone for things, bold for small marks, solid for the open tab. `tools/icons.ts` writes `apps/mobile/icons.ts` with only the shapes in use. The `lucide` package is removed; `@phosphor-icons/core` is a development dependency. See [credits](credits.md). A new dependency is Codex's to confirm.
- Checked: 192 unit and integration tests; planner, glass, pages and accent browser tests at phone and tablet widths. Not checked on a phone: the field riding above the keyboard, and the blur behind the bar on older Android phones.

## 25 December, the field moves to the planner, the glass kit, and first fixes from the store checklist (Claude)

- Owner request: the "Ask Kucino…" field is now on the planner page only. Home, Explore and Chefs end in the row of tabs alone (`apps/mobile/shell/dock.ts`). The doorway that carried a typed line from other tabs to the planner is removed.
- Owner request: use the glass kit recorded in [ui-kit.md](../design/ui-kit.md), `@moerat/liquid-glass` 0.1.0, for the web and Android. It now draws the glass under the planner's field, the search field, the filter button and every sheet (`apps/mobile/shell/liquid.ts`, called from `shell/material.ts`). The iPhone app keeps Apple's own glass and never starts the kit.
- How it differs from the owner's note: Kucino has no React, so it uses the kit's plain entry, not its React components, and the wrapper lives in `apps/mobile/shell/`, where the app's other shell parts are. The kit's code is fetched after the first screen is up, so it adds nothing to the first load.
- The kit's glass is tinted with the page's own glass colour. With the kit's bare glass, text over a black or a white background measured as low as 1.3:1; tinted it stays above 4.5:1 in light and dark, and a test holds it there.
- The page's own frosted glass remains underneath until the kit has drawn, and stays for good where the kit cannot draw (no 3D drawing in workers), where a person asks for less transparency or more contrast, and when `kucino-ui-glass` is set to `drawn` in storage. All three are tested.
- The live 3D dish is not passed to the kit. Copying it out each frame stalled the drawing in the test browser, and behind frosted glass the difference cannot be seen.
- Security policy: `worker-src` now allows `blob:` and `style-src` allows one stylesheet by hash. Both are for the kit and both are listed for Codex in the [review request](review-request.md).
- A new [checklist against Apple's and Google's interface and store rules](platform-checklist.md), written by a second Claude session (Opus). It is a design checklist, not legal advice. Two of its findings are fixed here: cooking steps no longer split into two narrow columns (the guide and the planner shared a style name), and "Forget this profile" now also forgets the budget, household, foods avoided and chosen meat kept on the device. The rest are open and listed in the checklist by owner.
- Checked in Chromium with software drawing: see the pull request for counts. Not checked: any phone, Safari, and the kit's speed on Android.

## 25 December, voice while cooking, page side (Claude)

- Owner request: spoken instructions while cooking that stop on "pause" and go on from the same place on "continue".
- The guide's "Read aloud" button now reads a step one sentence at a time and marks the sentence being read, so it can be followed with the sound off. The button becomes "Pause reading", then "Continue reading". A small speed button (0.85×, 1×, 1.2×) shows while reading. Once reading is on, each new step is read by itself; a pause stays a pause across steps.
- In the iPhone and Android apps a second button, "Voice commands", turns on listening. The words are "pause", "continue", "repeat", "next" and "back", with Filipino and Italian equivalents. In the apps a pause holds its place inside the sentence; in a browser the sentence starts again, because browsers on Android do not hold a pause.
- What the feature will not do: listen before it is asked, remember that it was asked, listen in a browser, keep or send what it hears, pause a cooking timer, pass an unticked safety step, or finish a recipe.
- "Apple Intelligence" has no public way for an app to do this. The app side uses Apple's on-device speech (and Android's), which is the system feature built for it. That code is in `apps/native` and has not run on a device.
- Files: `apps/mobile/voice/` (`heard.ts` finds a command, `driver.ts` talks to the app or the browser's voice, `narrator.ts` keeps the place, `controls.ts` is the buttons), a small change in `apps/mobile/guide.ts`. `apps/mobile/shell/native.ts` reads the iPhone app's handlers without assuming any is there.
- Checked in Chromium with a stand-in for the app: 7 unit tests and 3 browser tests. Not checked: any real voice, microphone or phone, and the Filipino and Italian command words by a native speaker.

## 25 December, filters and categories, and glass that keeps up with a growing sheet (Claude)

- **Filters:** Explore and Chefs each have one filter button and one sheet. Its groups fold, one open at a time: kind of dish, country, meal, main ingredient, time, difficulty, served and hidden ingredients on Explore; country and cooking on Chefs. Every choice shows how many dishes it would find with the other groups as they are, and the closing button says "Show N dishes".
- **Choices in use** sit as plain words under the header, each removable, with "Clear all" from two up. They are kept in the address, so a filtered view survives a reload and can be shared.
- **Kinds of dish:** salad, snack, bread, pastry and drink are now known kinds. None has a recipe yet, so they are named once as "not in the collection yet" and cannot be chosen.
- **Truth:** a dish that does not state a fact never matches it, and the sheet says how many dishes a group leaves out. There is no price filter and no chef filter on dishes, because no recipe is tied to a chef.
- **Nothing matches** is one sentence and one way out.
- **Glass:** when a sheet grew, the kit's glass stayed at the old size until it had drawn the new one, which left text on bare background for that time. The page's own glass now stands in while a surface changes size (`apps/mobile/shell/liquid.ts`). A browser test looks at every painted frame after a group opens, and fails with the fix switched off.
- **Made by:** the filters were built by a second session and merged here after reading the diff and viewing the screens at 320, 390 and 834 points, light and dark.
- **Checks:** `npm run check` passes with 210 tests. Chromium: pages, profile, connectivity and accent 20 of 20; glass 9 of 9.
- **Not done:** no native speaker has read the new Filipino and Italian words. Not run in Safari or on a device.

## 25 December, groundwork for every store language (Claude)

- **What is in:** the app's language is now separate from the language recipes are written in. `apps/mobile/shell/tongues.ts` lists the 74 languages that cover every App Store and Google Play listing language, each with its own name and direction. A test holds the list against both stores' lists.
- **Words:** a language other than English, Filipino and Italian reads its words from one file in `apps/mobile/locales`, fetched only when chosen and kept for use offline. `tools/locales.ts` reads the English text out of every `t(` call, so a text nobody translated is found by a test and not by a user.
- **Numbers inside texts:** texts are written with named gaps (`Step {n} of {total}`), and counts use `tn()`, which picks the plural form the language has. Languages with more forms than English keep them under `#few`, `#many`, `#two`, `#zero`.
- **Settings:** language is one row that opens a list with a search field. Each name is in its own language. Only languages whose words came with the build are offered, so today the list still has three.
- **Direction:** Arabic, Hebrew, Persian and Urdu set the page right to left.
- **Recipes stay in English** in a language other than the three written ones, and the picker says so. Numbers, dates and lists follow the chosen language.
- **Not done yet:** the translated word files, the planner's texts, extra letters in the fonts, and a right-to-left pass over every screen.

## 25 December, a photograph's light, and a dish that comes apart in order (Claude)

Two second sessions did this work, one for each part, and it was merged here after reading both changes, viewing their pictures and running the tests on the two together.

**Light** (`apps/mobile/viewer/studio.ts`, `food.ts`, `glass.ts`, `liquid.ts`, `surface.ts`, `ground.ts`)

- The lamp stands to the left and just behind the food, so food has volume and the rice and the dip bowl cast shadows on the plate.
- The room the food reflects is made of soft glows only. Nothing in it has an edge, so nothing mirrors as a window or a panel. The hard dot highlights on food are gone.
- A film-like tone curve keeps detail in white rice and pale plates and makes sauces richer. At rest only: larger, softer shadows and a very slight lens blur.
- Glass and stock no longer flash white or yellow while a dish is turned. Broth carries a soft, broken reflection of the lamp.
- The rim light is removed, so there is one light less to pay for in every frame.
- The still pictures in `content/previews` were rendered again with the new light, so a still hands over to the live dish without a change. The pins for them in `content/bindings.json` changed with them and need Codex's or the owner's confirmation.

**Taking a dish apart** (`apps/mobile/viewer/motion.ts`, `figure.ts`, `stage.ts`, `index.ts`, and new `curves.ts`, `choreo.ts`, `flight.ts`, `depart.ts`, `spread.ts`, `shown.ts`, `fade.ts`, `cue.ts`)

- One clock runs the whole change, and everything shown is worked out from it, so playing it backwards puts the dish back together in the reverse order.
- Cooked parts leave from the top down: garnish, pieces, then a sauce, then the stock. Stock sinks inside the bowl and a sauce draws back on the plate; neither flies. On the way back the base lands first and the garnish last.
- Each ingredient is lifted, carried over an arc and set down from above with a small settle. The camera tilts and pulls back a little as the dish opens.
- A label arrives just after its own ingredient lands, and all labels leave before anything moves back.
- A tap half way slows the motion, stops it and turns it round. Neighbouring dishes wait until the dish is whole again.
- Reduced motion is a short cross-fade with nothing travelling.
- A stalled frame now pauses the motion instead of skipping it, and the motion no longer makes new objects in every frame.

**Checks:** `npm run check` passes with 228 tests. Chromium: experience, sway, quality and meats 17 of 17, with the machine quiet. The three of these that failed earlier in the day under heavy load pass.

**Measured, in a software renderer only:** a turning frame is as fast or faster for adobo and sinigang; for halo-halo at full quality it measured about 3% slower, inside the noise but leaning slower. The return to a whole dish takes less script time per frame than before (sinigang 4.9 ms to 2.3 ms). Opening takes about a fifth longer in wall time on this machine, because the old clock skipped the motion while models loaded and the new one plays it.

**Not verified:** a real phone or GPU, Safari, and any dish but adobo and sinigang in motion. Which cooked part counts as a sauce is judged from its shape; pancit's noodles and kare-kare's peanuts are judged to "draw back on the plate" where "lift" would be truer. A named hint per part would need a change to the scene contract.

**Still looks made, not photographed:** the gelato scoops, the pears, the evenly cut meat cubes and the plain shapes in broth. Those are the models, not the light.

## 25 December, stills under the new light, whole sentences, and two tests that looked too soon (Claude)

- **Stills:** all 70 pictures in `content/previews` were rendered again under the new light. 137 picture pins in `content/bindings.json` changed with them, and no model pin did. These pins need Codex's or the owner's confirmation.
- **Whole sentences:** texts that were glued from pieces ("Photo: " + name + ", resized.") are now one text with named gaps, so another language can put the words in its own order. A sentence that holds a link uses `pieces()`. Amounts ("2 servings", "½ batch") pick the plural form the language has.
- **Right to left:** arrows that mean back, onward or "more" turn round, and three corner positions follow the reading direction. The arrows beside the dish and the photos do not turn: those follow the hand. Swiping between dishes is not mirrored yet.
- **Dates and searching in a filter** follow the app's language.
- **Tests:** the profile reset test looked at the device before the reset had finished, and the chefs filter test measured contrast while the words were still fading in. Both now wait for the end state they are about. Neither check was loosened.
- **Checks:** `npm run check` passes with 229 tests. Chromium: experience, quality, connectivity, pages, profile and language 30 of 32 before the two test fixes; the two then pass on their own, 3 and 5 times running.

## 25 December, the apps around the page: native behaviour, voice, iCloud and a build workflow (Claude, with an Opus helper)

Owner asked for native iOS behaviour, iCloud as a second store, Apple's speech features while cooking, and a GitHub workflow for the iOS IPA and the Android AAB. These are Codex's areas, so everything here is a proposal for [review](review-request.md#12-the-apps-around-the-page-behaviour-voice-icloud-build-workflow-native-build-privacy-ci).

- **iOS (Swift, UIKit):** the status bar and text cursor follow the page's theme and accent, a tap on the status bar scrolls to the top, taps give haptic feedback, steps are read with `AVSpeechSynthesizer`, and "pause" and "continue" are heard with on-device `SFSpeechRecognizer`. "Apple Intelligence" has no public API for this, so Apple's own on-device speech is used.
- **Android (Java):** the Back gesture closes what is open, the page learns the size of the system bars, and speech uses the platform's on-device recogniser (Android 12 or later).
- **iCloud:** a small key-value copy of saved recipe ids, language, theme and accent. Off until a build carries the entitlement. Claude removed the planner from the helper's version: budget, household and foods to avoid never leave the device, and neither does the meat choice. The Swift side refuses any other key.
- **Build workflow:** `.github/workflows/native-build.yml`, started by hand only, unsigned by default, read-only token. It has never run and costs nothing until someone starts it.
- **Page:** `apps/mobile/shell/{phone,haptics,cloud,copy}.ts`. In a browser none of them do anything.
- **Checks:** `npm run check` 234 pass. `tests/native/check.py` 16 pass (Swift against stand-in modules, not Apple's SDK). Chromium: phone, voice, profile and language 16 of 16.
- **Not done:** nothing compiled for iOS or run on a device; no native tab bar or share sheet; no Android equivalent of the iCloud copy; the apps still list three languages; Android target is still 35.

## 25 December, more whole sentences (Claude)

The first six translators found texts still glued together in code. "Prep 20 min", "Optional. Peeled", "Recipe version 3", "Enlarge photo 2 / 5, Adobo", "Play video: …", "Next dish: …", "Language: …", "Find: …", "Enter a number: …" and the note after a 3D problem are now one text each. The English on screen is unchanged.

## 25 December, floating bars, the owner's icons and a round font (Claude)

- **No more bar at the bottom.** Owner request: "remove this white bar thing, follow how the ios 27 works for bottom and header". The page used to melt into a cream blur behind the tabs and behind Start cooking. Both fades are gone. The tabs now float on one piece of glass and the page runs on under them to the edge of the screen (`apps/mobile/styles/bars.css`).
- **Folding tabs and a moving title.** Scrolling down folds the tabs into a round button with the open tab's mark; scrolling up, a tap or keyboard focus opens them. The large title moves into a small glass pill at the top once it has scrolled away (`apps/mobile/shell/chrome.ts`). This follows Apple's current published guidelines for tab bars and toolbars. Nothing on Apple's pages was found that is specific to iOS 27.
- **Icons.** The four tabs use the owner's own pictures, with a pot as Explore's first tile. The other 42 icons are MingCute's solid set, in place of Phosphor, so everything has the same weight and round corners.
- **Font.** Google Sans Flex with its strokes fully rounded replaces Fraunces and Nunito. Nunito stays for Cyrillic and the peso sign. The offline copy holds one font file (68 KB) instead of two.
- **No lines around glass.** The glass kit drew a thin dark line outside and a bright one inside each surface. The build now sets both to nothing.
- **Right to left.** The Home counter, the categories and names on cards were off in Arabic, and the kit's shadow let a page slide sideways. All fixed.
- **Tests:** `tests/e2e/bars.spec.ts` covers what is behind the tabs, folding by scroll, tap and keyboard, the moving title, and sliding in right-to-left.

## 25 December, a halal mark (Claude)

- Owner request: "Add mark or icon of halal watermark for all halal menu". Every dish whose ingredients can all be halal carries the mark the owner supplied: the words alone, white on photos and dark screens, green on light ones. It is at the lower right of a card and the lower left of the dish on its page, with "Halal-friendly" among its facts. Pressing it on the page says what to buy certified, which labels to check and that it is not a certificate. Explore can show only these dishes (`#/explore?diet=halal`).
- The pork sinigang has no mark. It earns one when the cook changes its meat to beef, chicken or lamb.
- The rule fails safe: an ingredient that nobody has judged stops the build. The list needs a scholar's or halal authority's reading, see [review section 14](review-request.md#14-the-halal-mark-content-law-religion).

## 25 December, talking with Kucino, and text that fits the screen (Claude)

- **Talk to Kucino.** Owner request: "I want that users can continue to talk to kucino for cooking instructions". The button that listened for five words now holds a conversation. A cook can ask "how much soy sauce?", "and the vinegar?", "how long?", "what do I need?", "what's next?", "is it cooked?", "which pan?" or "set a timer for ten minutes", in English, Filipino or Italian. The answer is spoken and stands in large type above the buttons. A question may cut into the reading, which then goes on where it stopped. Listening stays on from step to step until it is switched off.
- Answers come from the recipe and the timers only, on the device, so none can be invented and no voice leaves the phone. "Is it cooked?" is always answered with the recipe's own check.
- **PersonaPlex** is not connected. It needs a rented graphics server and speaks freely, so it could make up a cooking temperature. The facts found and the way to try it are in [personaplex.md](personaplex.md).
- **Text that fits the screen.** Owner request: "the fonts will auto adjust its size if the screen ratio is small". All text now follows the width and height of the screen: a tenth smaller on a small or short phone, normal on an ordinary one, larger on a tablet. A reader's own text size still counts. On Apple devices this is one step instead of a slope, because Dynamic Type allows no more.
- **Filter icon.** Owner request: "more premium not common". The usual sliders became two spoons lying opposite ways, drawn for Kucino.
- **Fixed on the way:** glass buttons had lost their keyboard glow, the photo console still asked for a removed font, and tabs could fold away from under the keyboard's focus.
- **Tests:** `tests/unit/voice-talk.test.ts` and a new conversation in `tests/e2e/voice.spec.ts`.

## 25 December, planner that plans a day, a welcome, and far fewer words (Claude, with two helpers)

- **Planner.** One message can now ask for a whole day, name what is already at home and say who will eat. The answer gives up to five dishes, a day's menu, one shopping list for all of it with whole packs, what one shop saves because dishes share foods, and what costs nothing. Every sum is still done by the server with fixed rules (`packages/calculation/plan.ts`). The rules read the message too.
- **A language model can help read messages, and is off.** It runs only where the owner has set a switch, a key and a model's name on the server, and only for a person who pressed "Allow". It returns words from a closed list. It never sees or sets a price, a budget or an amount, and it can add a caution but never remove one. See [review section 16](review-request.md#16-the-planners-second-version-and-the-optional-model-reader-calculations-privacy-ai).
- **A welcome.** The first visit opens on a door with "Come in" and "Skip". Come in plays half a minute of the dishes with five captioned lines, read aloud by the phone's own voice where there is one. No recorded voice was made, because that costs money. It never starts by itself, does not come back, and can be watched again from Settings (`apps/mobile/intro`).
- **Tap and look first, read last.** Owner requests: "make it more simple and less texts" and "friendly for non techy and who don't like to read to much".
  - The planner opens on four things to tap (budget, people, meal, country) and one button, in place of a greeting with examples to type.
  - While cooking, each step starts with pictures of what it uses. Listening, talking and the timer are three round pictures in one row. A recipe's own time is one tap.
  - The recipe page starts with the dish and its facts; the description, the credit and the notes are one fold below.
  - The filter sheet shows four groups, and "More" shows the rest.
  - 85 texts were shortened in the three languages. Texts of seven words or more went from 84 to 43. Warnings about allergies, cooking temperature, halal, chefs and privacy are shorter and all still there.
- **Themes.** Owner request: "Add option for monochrome theme, and olive theme". Settings has one Theme heading with three samples: Cozy (as before), Mono (white, greys and black) and Olive. Each works in light and dark, starts from its own accent, and still takes any other accent. Only the colour tokens change (`apps/mobile/style.css`, `apps/mobile/shell/palette.ts`); photographs and the 3D food keep their colours. The iCloud copy keeps the choice.
- **A pill behind the open tab.** Owner request: "Add background pill if the tab is active or choses". It is a shade of the ink, so the accent stays in the icon as asked before, it shares its centre with the ends of the glass, and it glides over from the tab before.
- **The halal mark is smaller** on cards and on the dish (owner request: "make it smaller"). Its touch area on the dish is still 44 px.
- **The logo.** The owner's chef stands beside the name on Home, as one outline in the colour of the text, with nothing behind it (`apps/mobile/shell/logo.ts`).
- **Fixed on the way:** sheets could turn see-through when a phone takes the graphics away from the glass kit; words showed through the tabs for a moment before the kit's glass arrived (the page now waits for its first picture instead of a fixed delay); Explore was wider than a small phone for one frame; closing the cooking sheet now pauses the session instead of leaving it running.
- **Tidied after a last look at 320 and 834 px:** the colour dots stay in one row, and on a tablet the planner's first form stands in the middle, above the field it belongs to.
- **Tests:** `tests/e2e/{intro,palette}.spec.ts`, `tests/unit/{intro,plan-reader}.test.ts` and new cases in the planner, glass and page specs. Every main screen in Mono and Olive, light and dark, passes the accessibility scan, contrast included.

## 26 December, five sweeter ingredients (Claude)

- **Mung beans, chickpeas, kaong, nata de coco and ube jam** in halo-halo are fresh builds of their sources. The stored files were older than the generator: the red mung beans were almost only syrup, and now there are beans to see. Two separate builds gave the same bytes. Ten pins changed in `content/bindings.json`, the five models and their five pictures, and need a second person ([review section 1](review-request.md)).

## 26 December, a bell for the timer, and gaps from the store checklist (Claude)

- **A finished timer rings.** Until now only the words on the screen changed. It is a soft two-note bell made in the page, so there is no sound file, with a knock in the hand. It rings once, and also when the cook has left the recipe for another page (`apps/mobile/cooking/{bell,away}.ts`). It still says "Check the food", never that the food is done. It cannot ring while the app is in the background, which needs phone notifications.
- **The screen stays on while a step is shown** (`apps/mobile/shell/awake.ts`), with two new orders to the phone apps, `touch:done` and `awake:on` or `awake:off`.
- **App icons.** The owner's icon pack is in both apps in the forms each shop asks for, and the launch screens have the colour of the first page. The iPhone part compiles its icons on a Mac, which has not been tried.
- **Links work in the phone apps.** They open only listed addresses, and the list had 13 of 122. `node tools/links.ts` now writes it from the recipes, photos, chefs and prices, and a test fails when it is out of date.
- **Android comes back to the page that was left** after dark mode, text size or low memory restarts the app. It accepts only Kucino's own pages.
- **Very large text keeps words whole.** At double size "Budget" stood letter under letter. Controls now go below their names when both do not fit.
- **Smaller things:** touch areas of 48 in the Android app, no text under 12, links that are easier to press, and short messages that stay at least 5 seconds and go away with a tap.
- What was closed and what is open: [platform checklist](platform-checklist.md#what-has-been-closed-since).
- **Tests:** `tests/e2e/alarm.spec.ts`, a large-text case in `tests/e2e/phone.spec.ts`, icons, launch colours and links in `tests/native/check.py`, and a return to the last page in the Android host tests.

## 26 December, 71 more languages (Claude)

- **74 languages.** English, Filipino and Italian were there. The other 71 cover the languages Apple and Google list for shop pages, with regional kinds sharing one text. A phone set to one of them opens Kucino in it, and Settings has the full list to search. Each is one file in `apps/mobile/locales`, fetched only when chosen and kept for use offline.
- **Recipes, safety notes and what is read aloud stay in English** in those 71. Settings says so.
- **Written by machine, checked twice by machine, never by a native speaker.** The second look covered the 67 lines where a mistake could hurt someone or break a promise. It corrected 245, for example "Check time" that told the cook to check the food (most languages), a Malay "lamb" that meant goat, a Bulgarian "beef" that meant veal, and a line about left out allergens that could be read as "put in" in ten languages.
- **Room for long words.** Meal buttons stand two and two, columns grow and the recipe's three tabs get smaller where a word would break. All 74 were measured at 320 wide on six pages: nothing runs off the screen.
- The phone apps list the same languages for the phone's own settings (`Info.plist`, `res/xml/locales.xml`). The permission texts and native buttons are still in three.
- **Tests:** `tests/e2e/tongues.spec.ts` (German, Russian, Armenian, Tamil, Arabic and Hebrew at 320, and Japanese offline), `tests/unit/locales.test.ts` (no missing, unused or broken text), and the language lists in `tests/native/check.py`.

## 26 December, the owner's pictures, layers on the food, and a web address (Claude)

- **The owner's picture library is on the menu.** It names 112 dishes and holds 224 of 580 pictures. 108 of the dishes have no recipe in Kucino, so Explore lists them under "Coming soon" with their pictures and their country, and promises nothing else: no recipe, price, time or halal mark. The 27 with a finished plate show first and the 81 with only their ingredients pictured wait behind one button. Search and filters reach them. Hiding an ingredient hides them all, because nobody has said what is in them.
- **Four dishes were in both.** Halo-halo shows four of the new pictures. The pictures for adobo and kare-kare show pork belly, and Kucino's versions carry the halal mark, so they are not used. The sinigang picture shows okra and eggplant, which the recipe does not have. The reasons are written in `content/menu/dishes.json`.
- **More can follow without code.** `node tools/library.ts <folder>` takes in new and changed pictures and lists what is still missing ([how](../../content/menu/README.md)).
- **Three new layers on the 3D food,** laid by the C++ sculptor: sauce that ran down over the meat, crumbs of pepper, garlic and peanut, and clear drops of stock, water and oil (`tools/forge/layers.hpp`, `cover.ts`, `apps/mobile/viewer/dew.ts`). Every dish stays under 140,000 triangles. The stills were drawn again to match.
- **A web copy on Vercel.** `npm run host` lays the build out for Vercel: pages, pictures and models as files, and the API as one function (`tools/host.ts`, `apps/api/hosted`). Before, every push failed there because Vercel was never told about the API. The copy keeps nothing for long: saved dishes and cooking history are forgotten when its server restarts. Search engines are asked to stay away.
- **The browser tab and the home screen** have the owner's icon.
- **Tests:** `tests/unit/menu.test.ts`, `tests/e2e/menu.spec.ts`, `tests/integration/hosted.test.ts`, and the drops in `tests/asset-cooked/test_cooked.py`.

## 26 December, only the owner's pictures, each shown at its best (Claude)

- **The online dish photos are gone,** all 54, with the list and the script that fetched them. Dishes now show the owner's own pictures. `tools/photos/fetch.py` fetches chef portraits and nothing else.
- **A dish without a picture stands as its 3D model** on a flat fill of its own colour, on cards, in the round links and in the welcome (`apps/mobile/home/face.ts`). Home opens on a dish that has a photograph.
- **Every picture has its best part marked:** where to look, and how much closer to go. `apps/mobile/styles/frames.css` keeps that part in view in a box of any shape, also when a phone is turned, and `tools/crop.ts` cuts the small pictures round it. Small pictures are now made by the build and no longer stored. The picture that opens large is never cut.
- **Tests:** the cut stays inside the picture and has the right shape, the mark follows a picture into the app, a replaced picture loses its mark, and every picture has one (`tests/unit/menu.test.ts`). The photo test in `tests/e2e/experience.spec.ts` used to skip when there were no photos. It now opens halo-halo and cannot skip.

## 26 December, allergy notice and nutrition facts (Claude)

- **Allergy notice** on every recipe page, before the photos and the ingredients: what the dish contains, what it may contain, and "Always check the label. This list may miss some." A dish with nothing on the list still shows the notice.
- **Nutrition facts** after the ingredients: calories, then protein, carbs and fat with a bar each for their share of the energy. "More" opens saturated fat, fibre, sugar, sodium, what was left out and where the numbers come from. The owner's disclaimer is always in view: "Estimates only. The nutrients and macros you get are not guaranteed to be the same."
- The numbers are worked out on the server (`packages/calculation/nutrition.ts`, `apps/api/facts.ts`) and come with each card as `facts`. The app only shows them. Another meat has its own numbers.
- Values per 100 g are from the USDA National Nutrient Database, Release 28 (public domain), copied by `node tools/nutrition.ts ABBREV.txt` into `content/nutrition.json`. Weights per piece, the part that is eaten and the close matches are Kucino's own estimates.
- What cannot be counted is named, never taken as zero. "300+" means there is more than the number says, for example the rice and oil of an adobo that says "as needed".
- `content/allergens.json` lists every ingredient, either with its allergens or under `none`. A test fails for a new ingredient that is in neither.
- `apps/mobile/amounts.ts` is the part of `detail.ts` that writes servings and batches, moved so the new card can use it.
- 24 new texts in Filipino, Italian and the 71 machine-translated languages.

## 26 December, one app for every shape of screen (Claude)

- **A phone on its side** has its tabs in a column at the edge. A recipe has its dish on one side and its words on the other, the planner asks in two columns, and sheets take the width with a cooking step in two halves (`apps/mobile/styles/shapes.css`). This is an exception to the 30% rule for the dish, written into the product requirements.
- **Half a screen** (two apps at once): the dish on Home gets smaller so "See recipe" stays in view, and the planner's field shares a row with the tabs, which wait in a round button.
- **An open fold or a tablet:** chef pages use the full width, and round links and names grow with the room there is.
- **Turning, folding or splitting keeps what you were doing:** the dish in front, the place in a page (`apps/mobile/shell/place.ts`), the open sheet and the cooking step.
- The cards on Home have one shape whatever the length of a name, and a name's size follows its card. The columns of a recipe follow the room the text has, not the screen.
- Nothing to tap is lower than 44, and no text is smaller than 11.
- Typing "₱1,500 for 2 adults" as a budget now gives 1,500. It used to join all the digits.
- **Tests:** `tests/e2e/shapes.spec.ts` changes the window while the app is open, in 11 shapes.

## 26 December, glass that behaves like the glass of iOS (Claude)

- **A lens on the tab bar and on every row of choices:** Ingredients, Steps and Safety, the planner's rows, the meat picker, and theme and steam in the settings. It lifts under a finger, bends and magnifies what it passes over, and settles on the choice it is let go over (`apps/mobile/shell/lens.ts`, `segments.ts`).
- **Glass buttons** grow, light up and lean under a finger (`press.ts`).
- **The kit is used as it was published.** The build no longer takes the edge line out of it.
- **The tabs are one bar for the whole visit.** They used to be made again for every page, so the glass faded in each time.
- **Marks on glass stand out from any food,** measured over five colours in both themes and every accent.
- **Fixed: a slow phone could show Explore on top of a recipe you had just opened.** A page change that was still waiting now finishes before the next one begins (`morph.ts`).
- The kit's types need a browser's module rules, so `npm run typecheck` checks the app and the tools as two projects (`tsconfig.web.json`).
- A web page cannot use Apple's own material, so this is a close likeness and not the same thing. The iPhone app uses Apple's, on iOS 26 and later. It has been seen here only in a browser that draws without a graphics chip, never on a phone.
- **Tests:** `tests/e2e/glass.spec.ts` (the lens by slide, tap and key, marks over five colours), and a slowed page change in `tests/e2e/pages.spec.ts`.

## 26 December, 120 more pictures, and everything sharper (Claude)

- **The owner's library grew from 224 to 344 pictures** (version 12). The first 25 dishes are complete, and folders 086 to 089 arrived: Palak Paneer, Hyderabadi Haleem, Pav Bhaji and Chapli Kebab. 56 dishes now have all five pictures. Another 56 have only their ingredients, and eight dishes with a recipe still have none we can use.
- **Pictures are kept at 1600 pixels instead of 1280,** the size they come in. `node tools/library.ts` also brings a picture in again when it was kept smaller than it could be, and keeps its marked best part. Small pictures are cut at 720 by 900 instead of 600 by 750.
- **3D stills are drawn at 1280 instead of 940,** and raw ingredients at 420 instead of 320. Their textures are also drawn with `anisotropy` (`tools/previews.ts`). The live view does without: it cost 30% more time for each frame here and could not be seen.
- **The live 3D dish is drawn with up to three pixels for each point of the screen,** before 2.5, and large screens get more too. A slow phone still drops to fewer while the dish moves.
- **Chef cards use the large portrait.** The small one was stretched to almost three times its size. Three portraits are small at the source and stay soft: Atala, Crenn and Martínez.
- **"Coming soon" opens with 24 finished dishes from many countries,** taking turns, instead of a long scroll of one region. "Show all dishes" brings the rest.
- **Tests:** a picture kept too small is brought in again, countries take turns (`tests/unit/menu.test.ts`), and the first eight dishes come from eight countries (`tests/e2e/menu.spec.ts`).
- **Android's larger touch size on the smallest phones.** At 320 pixels the round back button and "Saved" were under 48. `tests/e2e/phone.spec.ts` now checks every control on six pages.

## 26 December, the chat knows what you can and like to eat (Claude)

- **Allergies, favourites and balanced macros,** by typing or by tapping pictures. One line on the chat page shows them and opens one sheet: eight allergies, 23 foods and one switch (`apps/mobile/plan/food-sheet.ts`).
- **An allergy takes out every dish that has it or may have it,** and every dish with an ingredient nobody has looked at. An allergy Kucino has no list for stops the dishes until the person decides. No dish is ever called safe, and "Always read the label" stays in view.
- **Favourites come first** among the dishes the budget covers, and never bring back what an allergy leaves out. A favourite is no longer offered as something to leave out.
- **Balanced macros** puts dishes closest to published ranges for adults first and shows protein, carbs and fat for one adult. A whole day is added up. It is an estimate, and the page says so and links the source.
- **The chat reads more ways of saying things:** "no milk or eggs, I'm allergic to both", "I love chicken but not pork", in English, Filipino and Italian (`packages/domain/said.ts`).
- **They are kept on the device apart from the plan,** so "Start over" does not forget an allergy. They are not copied to iCloud.
- **With no connection,** an old plan is taken off the screen when it does not keep to an allergy that was just set. A typed line that was never read is said to be unread.
- **Asking for favourites or balance ends "cheapest first",** which pays no heed to them.
- 27 new texts in Filipino, Italian and the 71 machine-translated languages.
- **Tests:** `tests/unit/my-food.test.ts`, `tests/unit/food-profile.test.ts`, `tests/e2e/food.spec.ts`.

## 26 December, a natural voice and kitchen in the introduction (Claude)

- **A recorded mother's voice** in English, Filipino and Italian, instead of the device's own. It is synthetic: Kokoro-82M, Apache 2.0, run once by `tools/voice/say.py`. The model is not in the app.
- **A kitchen that follows the pictures:** a pot simmers under it all, and the door, rice, garlic, plates, tap water and a pan come with their moment (`apps/mobile/intro/cues.ts`). Cut from recordings in the public domain. It steps back while someone speaks.
- Nothing plays before "Come in". Pause holds every sound in place, and Skip ends it. Captions always stay.
- **If the recording is missing or late,** the device's voice reads, and after that the captions go on alone. Two voices are never heard at once (`apps/mobile/voice/recorded.ts`).
- One language and the kitchen are 350 to 398 KB, fetched while the door is shown and kept for offline use.
- **Fixed: Skip or Escape could seem not to work on a slow start.** The welcome waited for its fade, and a browser draws nothing while the first page is made ready. It now leaves by the clock.
- **Not heard by anyone yet.** A speech recogniser read back every English and Italian word, and Filipino with about 4% of its letters different, nearly all spelling. Not tried on an iPhone or an Android phone.
- **Tests:** `tests/unit/intro-sound.test.ts`, and the recorded voice and a slow page in `tests/e2e/intro.spec.ts`.

## 26 December, hearts and the dishes people love most (Claude)

- **One heart on every dish.** It replaces the bookmark: the dish is saved, and it counts for everyone. It fills at the touch and empties again if the server could not be told (`apps/mobile/hearts/heart.ts`).
- **"Everyone's favourites" on Home:** the three dishes most people love, most people cooked, and most people both cooked and love. The tabs are Most loved, Top cooked and Best choice.
- **Real numbers only.** They come from hearts and finished meals on the server. A number shows from three people up, and a list shows once it has three dishes. Before that there is no list and no zero. Equal numbers share a place.
- Versions of a dish count together, so sinigang with beef and with chicken are one dish, and one person counts once.
- **No names.** The settings say so in one line. "Erase my data" takes your hearts away.
- **The public site shows no totals yet.** It has no shared database, so each short-lived server would know only a few people. It answers with nothing instead of a wrong number.
- `GET /v1/popular` reads the two tables that were already there. No table and no migration was added.
- 12 new texts in Filipino, Italian and the 71 machine-translated languages, and four old ones removed.
- **Tests:** `tests/storage/popular.test.ts`, `tests/unit/hearts.test.ts`, `tests/e2e/hearts.spec.ts`, and new cases in both API suites.

## 26 December, no fill behind a heart, and a pause that was lost (Claude)

- **Only the heart and its number.** The owner wants nothing drawn behind them, here and from now on. The pill is gone on the dish page and on Home, at rest, pressed, and under a mouse. The dots beside it on the dish page went bare too. The place to touch is still 44 points. The rule is in the [UI kit](../design/ui-kit.md#no-fill-behind-small-marks).
- **Fixed: "Continue" could seem to do nothing.** When a pause was pressed just as a phrase ended, the voice told of the end during the pause and nobody listened. The introduction then stood still for almost nine seconds. While cooking on an iPhone, which pauses only at the end of a word, reading would not have gone on at all if that word was the last of the step. `voice/narrator.ts` now remembers the end and goes on with the next line. A unit test had the wrong behaviour written down and was corrected.
- **Fixed: a very quick pause and continue in the introduction** could be taken for a phone call and pause it again (`intro/room.ts`).
- How it was found: a browser test of the introduction failed now and then. It was first put down to a busy machine, and that was wrong for one of the two failures. The new browser test presses pause in the last 40 milliseconds of a phrase; it fails on the version before and passes now. The iPhone case follows from reading `Voice.swift` and was not tried on a device.
- **The pause was still lost in the welcome** when a phrase ended while the pause was fading in. Going on then moved to the next step at once, and the film's own safety timer was set after it and replaced it, so the film stood still for about nine seconds. The timer is now set before the voice is asked (`intro/director.ts`). Measured in a browser on a busy machine: 6 of 18 tries stood still before, 0 of 18 after.

## 26 December, chefs' specialties (Claude)

- **A chef's page now shows food.** "Known for" names the dishes the world knows them for, each linked to where it was published. "Specialties" shows large pictures of dishes on Kucino's menu that the chef has published a recipe for or cooked on television. A tap opens the recipe, or the page of a dish still to come.
- **The way back leads to the chef** from both, on the round button and with the picture moving back to its card. Anyone who came another way still goes back to Explore (`through` in `apps/mobile/main.ts`).
- **A small chef's hat marks those dishes** on every card: Home, Explore, coming soon and the chef's page. It stands beside the halal mark, with nothing behind either (`apps/mobile/shell/marks.ts`). On the dish's own page the hat is said in words: "Also cooked by Jamie Oliver", and the name leads to the chef.
- **Only what was found, and only in the file.** The facts are in `content/chefs/chefs.json` as `known` and `dishes`, each with a source. The build stops at a dish that is not on the menu or is named twice for one chef. Nine dishes still to come and one recipe have a chef. For Virgilio Martínez nothing certain was found, so his page shows neither list.
- **Massimo Bottura has no dish on the menu,** so his page shows Italy's dishes under "Italy", without the hat.
- **The hat is not "Chef's specials".** That filter holds Kucino's own picks. None of them has a chef today, so no hat appears on that page. In the other languages the hat's name says "a famous chef", because their word for the filter was the same.
- **On a wide screen the portrait stays** while the words and dishes beside it scroll. Before, it stretched with the text.
- The phone apps' list of allowed links has the 26 new sources (`node tools/links.ts`).
- Four new texts in Filipino, Italian and 71 machine-translated languages. No native speaker has read them.
- **Tests:** `tests/unit/chefs.test.ts`, `tests/e2e/chefs.spec.ts`.

## 26 December, the welcome made anew (Claude)

- **The owner's own pictures fill the screen.** The door is a mother pouring milk over halo-halo. A press on "Come in" walks into that picture, and from there every phrase has its own: rice and garlic while they are named, a slow pot for "patience", a bowl of bibimbap that opens onto what goes in it, a family at the table, a wall of twelve dishes, and a pan on the fire at the end. Before, three small cards stood on a plain fill.
- **One list says what is seen** (`apps/mobile/intro/scenes.ts`): the dish, the picture, where the camera starts and where it goes. The build stops if one of those pictures is missing. None shows pork.
- **Dark from the door to the end,** in every theme. A picture melts into the dark at its foot, where the words stand; on a phone on its side it melts towards the words. Nothing has a border.
- **Music, for the first time.** A slow waltz for guitar, strings and piano, written and played by `tools/voice/music.py`. It steps back while the mother speaks and closes on a chord after "Let us cook", over the first page of the app. Skip fades it out at once.
- **The sounds follow the new pictures:** a breath of air as a picture opens, a lid with the bowl, plates as the wall of dishes lands. The voice is the same as before.
- **Pictures wait their turn.** Only the door's picture is fetched before the press, then one line ahead. On slow data the words go on over the dark fill, and pictures join when they come.
- **Very large text** reaches up over the picture. The picture then steps back to a third, at the door too.
- With reduced motion the pictures only fade.
- The words on the pictures say they were made by AI, on the door and in every line.
- **Tests:** `tests/unit/intro.test.ts`, `tests/unit/intro-sound.test.ts`, `tests/unit/intro-room.test.ts`, `tests/e2e/intro.spec.ts`. The music was measured (pitch, loudness, its seam) but nobody has listened to it yet.

## 26 December, dishes in 3D from the owner's photos (Claude)

- **42 dishes still to come stand on their page in 3D.** Each is raised from the owner's own overhead photograph: the bowl or plate, what lies in it, and the larger pieces as shapes of their own. A sideways drag turns the dish, two fingers bring it closer, the arrow keys do both, and the page still scrolls under the finger. Hot food steams and cold food mists. The five photos stay below.
- **Layer by layer.** `tools/plated/see.py` measures depth and outlines on the photograph. `make.py` builds the vessel on a lathe, the bed of food, the liquid and each piece with Blender's geometry tools, takes the baked-in light out of the picture and adds fine grain and shine. The C++ forge (`tools/forge`) then rounds edges and works out how light gathers in the hollows. Three.js lights and draws it. How to add one is in [tools/plated/README.md](../../tools/plated/README.md).
- **The first picture is a finished one.** Every dish has a sharp still, made by the same renderer, that is there while the model loads and stays if it cannot. The model takes its place without a jump.
- A lighter model goes to phones with little memory. Both are only fetched on that dish's page.
- **What is guessed.** One photograph from above cannot show the outside of a bowl, its underside or the far side of a piece. Those are worked out from the kind of vessel and the edge colours.
- **If a photo is changed later,** the dish falls back to pictures until its model is made again. The build compares the two.
- Fourteen dishes are not round or have several plates (sushi, dim sum, dosa and others) and keep their photos for now.
- The dishes in 3D come first among those still to come in Explore.
- `tools/forge.ts` and `tools/previews.ts` now share their finishing and picture-taking with this (`tools/forge/finish.ts`, `tools/stills.ts`). `node tools/forge.ts cooked/adobo --verify` still matches byte for byte.
- **The server tells a file's length** for models, which the app checks before it unpacks one (`apps/api/server.ts`, `viewer/load.ts`).
- **Tests:** `tests/unit/plates.test.ts`, `tests/e2e/plated.spec.ts`.

## 26 December, answers a frozen app threw away (Claude)

- **Found by the full browser run.** The app gives the server ten seconds. That was one long timer, so when a phone froze the app and woke it later, the timer was already overdue and cut off an answer that had arrived. Home then stayed without its lists, and a refresh could end as "no connection".
- `apps/mobile/data.ts` now counts only the seconds the app was awake.
- **Tests:** `tests/e2e/hearts.spec.ts` jumps half a minute ahead in the middle of a request. It failed before the change. The "slow data" test in `intro.spec.ts` no longer waits for the browser to call the page loaded, which it cannot be while the test holds the pictures back.

## 26 December, a planner for the week (Claude)

- **A fifth place in the bottom bar.** The planner shows seven days from today. Each has four meals: breakfast, lunch, dinner and a snack. An empty meal is one tap from the dishes that suit it.
- **The chat can plan the whole week.** "Plan my whole week", typed or tapped, fills a small calendar of dish pictures. Any one can be changed. What is already in the planner stays as it is. Nothing is kept until "Save to planner".
- **One dish or one day from the chat** can be saved too. The app asks which day, and names what it would replace.
- **One shopping list for the week,** worked out by the server over all the meals together, so an opened pack is used up before another is bought.
- **More money gives more variety.** A week that is too dear as wished has one dish at a time swapped for the one that saves most (`packages/calculation/swap.ts`). A larger budget never gives fewer different dishes.
- **Allergies and wishes count.** A dish that no longer suits stays in its place with a warning and is not offered again. Its groceries are left off the list, and the list says so.
- **It stays on this device.** The planner is not in the iCloud copy, "Erase my data" empties it, and yesterday drops off at midnight.
- Offline, the last list stays and says how old it is. A changed plan gets no made-up list.
- New texts are in all 71 languages. They were translated by machine and no native speaker has read them.
- **Tests:** `tests/unit/week-plan.test.ts`, `tests/unit/week.test.ts`, `tests/e2e/planner.spec.ts`.

## 26 December, the mother's voice the owner chose (Claude)

- **The welcome is now read by "Kitchen Storyteller Mom",** a voice the owner designed in their own ElevenLabs account, in English, Filipino and Italian. It replaces the free computer voice.
- Each language was recorded once as a whole script, two takes each, for 1,890 of the 3,000 credits the owner had allowed. The take was chosen by measuring. Nobody has listened yet.
- `tools/voice/cut.py` cuts each recording into its ten phrases in the quiet between two words, checks that every word heard is the word of the script, and gives all three the same small room and loudness. It replaces `say.py`.
- What one person downloads for the welcome's sound stays under 800 KB.
- **Tests:** `tests/unit/intro-sound.test.ts`.

## 26 December, three questions before the first dish (Claude)

- **How do you eat? Any allergies? Which food do you love?** One tap each, with pictures, on the first visit and under the welcome. Each can be skipped. Nothing is kept until the last one.
- **A vegetarian is never shown meat or fish,** on any page, in any plan or by an old address. For halal, pork is never shown, and a dish that can be cooked with another meat is shown that way.
- **An allergy puts a yellow sign on a dish,** such as "Has milk", and dishes without a sign come first.
- **The countries they love come first** on Home and in Explore.
- "How you eat" in the settings asks again, with the answers given before. "Erase my data" forgets them.
- The answers stay on this device. A saved or planned dish that is hidden by them is kept, and comes back when the answer changes.
- The rules are in `packages/domain/diet.ts`, the facts of dishes without a recipe in `content/menu/diet.json`. They are estimates.
- **Tests:** `tests/unit/diet.test.ts`, `tests/unit/week-plan.test.ts`, `tests/e2e/ask.spec.ts`.

## 26 December, 180 dishes from Europe (Claude)

- **900 new pictures from the owner's Drive,** five for each of 180 dishes from 39 countries. They are "coming soon": they can be seen, searched and filtered, and have no recipe yet. The menu now lists 296 dishes.
- **Each picture is framed by eye** round its best part. They are kept in the format they came in (AVIF), which is sharper and half the size of packing them again.
- **Nuts are a new allergy** beside the eight others. "Shrimp" is now "Shellfish", because it always stood for crab, mussels and squid as well. "Allergic to nuts" leaves out peanuts and tree nuts.
- What each dish holds, for vegetarians, halal and allergies, is an estimate (`review-request.md` section 35).
- **Tests:** `tests/unit/menu.test.ts`, `tests/unit/diet.test.ts`, `tests/unit/my-food.test.ts`, `tests/e2e/menu.spec.ts`.

## 26 December, The Vegetarian Table (Claude)

- **The owner's vegetarian menu is in the app:** twenty dishes from twenty countries, one card on Home, one shelf in Explore, and a page of its own in the owner's order.
- **Each dish has a full recipe:** amounts for any number of people from 1 to 24, short steps, what to watch for, an allergy notice and the owner's drink. The menu held only names, two sentences and pictures. The amounts and steps were written for Kucino by five helpers after comparing published recipes, and nobody has cooked them yet. The page says so.
- **The server works out the amounts** with the same exact arithmetic as every recipe (`serveDraft` in `packages/calculation/scale.ts`, `GET /v1/menu/{id}`). Steps keep the numbers they were written with, so the page says who those are for as soon as someone changes the number of people.
- **"Vegetarian" is a filter** in Explore now, for dishes whose ingredients are known.
- **The pictures are small,** cut out of the pages of the menu, because the folder for the sharp ones is still empty. Palak Paneer, Ratatouille and Pierogi use the sharper pictures that were here already.
- **Fixed on every dish page:** the planner's styles for its row of days had also caught the row of photos and shrunk it. The two now have different names.
- **One picture taken out:** Colcannon's fifth shows ham beside the dish, and vegetarians are shown that dish. 40 crops of the European pictures follow their helpers' last look.
- **Building is faster:** a small picture that was cut before is used again.
- **Tests:** `tests/unit/drafts.test.ts`, `tests/e2e/table.spec.ts`, `tests/e2e/menu.spec.ts`.

## 27 December, The European Table (Claude)

- **200 recipes from the owner's own book.** The PDF was read by a script and compared with itself word for word. Each dish shows what one serving holds, one time ("2 h 15 min"), the ingredients for the number of people asked for, the steps, the book's nutrition and the book's name.
- **Twenty more dishes** from the Adriatic, the Balkans and Greece, so the menu has 332. Spanakopita has sharp pictures now. The larger pictures of the other 180 are the same photographs enlarged, so the lighter ones stay.
- **Read twice.** Ten helpers prepared the recipes in Filipino and Italian, two others checked all 200 and corrected 252 entries. 21 of those could have hurt someone: soy missing in six dishes, rabbit and reindeer with the wrong temperature, "keep chilled" read as "in a cool place".
- **What a dish holds now follows its recipe.** Milk in the bœuf bourguignon, wheat in the mici, lard in the gulyás. Celery, mustard, sulphites and gluten from rye or barley are named under the steps until people can choose them.
- **Three pictures left out**, because pork lies beside a dish without pork: colcannon, rømmegrøt and borshch.
- **Amounts for other numbers of people** are rounded to what a scale or a spoon can show (`packages/calculation/kitchen.ts`).
- **Compliance page** ([compliance.md](compliance.md)). The app now says where the answers about allergies and diet go while it asks for them, that voice and pictures of the welcome are made with AI, and that no chef made the recipes. 71 languages by machine.
- **Raw ingredients in 3D from one photograph:** tried on three dishes, not good enough. Chillies, jugs, glass and boards break. The trial is kept outside the app.

- **Checked by another helper:** "Erase my data" left the cooking history on the server. It now removes everything held for that person (`apps/api/store.ts`); only the append-only pantry ledger would stay, and no screen writes to it. On iPhone the web store, with allergies and diet, is kept out of the phone's iCloud backup. That part has not been tried on a phone.
- Tests: storage and integration 38, two of them new; native checks 19.

## 27 December, ready for the stores, hearts that stay (Claude)

- **Loved and cooked dishes stay on the device too** (`apps/mobile/kept.ts`). The web copy's server forgets when it restarts, which used to empty both lists. The app now reminds the server of a heart it has lost. "Erase my data" takes both lists away.
- **Store builds of the phone apps** open the live address over HTTPS and nothing else, with one name, id and version for both (`apps/native/store.json`). `python3 apps/native/android/build.py --store` made an unsigned Android package here. The iPhone one needs a Mac and has not been built.
- **Android aims at version 16**, as Google asks of new apps. Not tried on a phone.
- **A class name used twice** made an opened dish cover the recipe on the 3D page. Seen by the browser tests, renamed.
- **Store pack** ([store-listing.md](store-listing.md)): words for both stores, a draft privacy policy, the forms, and what only the owner can do.
- **Building:** two dishes with the same picture, cut at the same moment, could stop a build. Each now has a name of its own until it is in place.
- **Tests:** `tests/unit/kept.test.ts`, `TestStore` in `tests/native/check.py` (24 native checks pass).

## 27 December, faster and smoother (Claude)

- **The app opens with less code.** esbuild keeps every list in `define` in one file, so the list of 332 dishes came before the first page. It is now fetched after it, and the build stops if more than 420 KB of code would come first (`OPENING` in `tools/build.ts`).
- **Small places get small pictures.** Rows, circles and region covers show a cut of 288 px instead of the one of 720 px (`tools/crop.ts`, `apps/mobile/gallery/mini.ts`). Pictures further down wait until they are near.
- **Pictures are unpacked beside the page, not in it** (`apps/mobile/shell/decode.ts`). The glass used to unpack them in one go, which stopped the page for seconds.
- **A phone that cannot keep up gets the page's own simple glass** (`apps/mobile/shell/pace.ts`). It is judged while someone scrolls, and again after 14 days.
- **3D:** shaders and textures are ready before the first picture is drawn. Textures go up in slices of 6 ms. The soft resting light waits while the page scrolls.
- **Home does not jump:** the place of the menu cards is kept free until they come.
- **Measured here**, in Chromium with the processor slowed four times and no graphics chip, before and after. Pictures: Home 1,487 to 648 KB, Explore 2,016 to 568 KB. Longest stop: Home 3.9 to 0.8 s, Explore 7.7 to 0.9 s. Jump of Home: 0.119 to 0.061. The recipe page in 3D is not proven faster: without a graphics chip nearly all of its time is drawing. **No real phone was measured.**
- **Tests:** `tests/unit/pace.test.ts`, one more in `tests/unit/menu.test.ts`, `tests/e2e/speed.spec.ts`.

## 27 December, settings and "Me" as pages of their own (Claude)

- **Settings are a page** (`#/settings`, `apps/mobile/settings`) and no longer a pop-up. Everything is still there. Language, how you eat and the welcome are rows; meat, theme, steam and privacy stay open. A choice shows at once and the page stays where it is.
- **"Me" is new** (`#/profile`, `apps/mobile/profile`): how someone eats, their allergies and countries, the next three planned meals, and the dishes they love and cooked, with "Cook again" for as many people as last time. Each answer opens its own question. There is no account, so there is no name, picture, points or level.
- **It says where things are kept.** The answers and the planner are on this device. Hearts and cooked dishes are on Kucino's server too, under a random number.
- **The way in:** the round button with three dots is now a person and leads to "Me", with the settings one tap further. The five tabs did not change.
- **The way back** goes to the page and place someone came from. A recipe comes back for the same number of people, with the meat just chosen. Words typed to Kucino on the plan page are not kept, as with any change of tab; the plan itself is.
- "Erase my data" asks in a sheet that can be closed, and the app then starts again from Home.
- Eight new texts in all 74 languages. The 71 beside English, Filipino and Italian were translated by a helper; no native speaker has read them.
- **Tests:** `tests/e2e/settings.spec.ts`, `tests/e2e/profile-page.spec.ts`.

## 27 December, dishes stand among what they are made of (Claude)

- **Cards of the dishes in 3D** no longer stand on one flat colour. Behind each lies a picture of its own ingredients, out of focus, that melts into the colour of its table (`content/backdrops`, `tools/backdrop/make.py`). They are made from Kucino's own 3D ingredients, no photograph is used. A test keeps out anything the recipe does not ask for, and every meat version shares one picture without meat.
- **Steam or mist** moves slowly over the front card (`tools/air/steam.cpp`, `apps/mobile/viewer/airs.ts`). It rests when the page is not in view, with reduced motion, and when steam is turned off in the settings. It is a picture, not a sign that food is safe.
- **White words stay readable:** a table's colour is refused by the build below a contrast of 7 to 1.
- **Weight:** a picture behind a dish may be 25 KB at most. Stills now come in three sizes: 288, 480 and 760 px.
- **Not yet:** the dishes shown with the owner's photograph keep that photograph and need nothing behind it.
- **Tests:** `tests/unit/backdrops.test.ts`, `tests/e2e/air.spec.ts`.

## 28 December, ready to build for the stores (Claude)

The owner asked for the Android bundle and the iPhone app to be prepared and uploaded for review. From here that goes as far as the signature: keys, accounts and every upload are the owner's. **Nothing was signed or uploaded, no paid machine was started, and no build starts by itself.** Store builds are Codex's by AGENTS.md; the owner asked for them here, so they are listed for Codex in [the review request](review-request.md), section 46.

- **Android:** the unsigned bundle was built here twice with the same bytes: 48,593 bytes, `com.nasrinai.kucino`, version 1.0.0, code 1, Android 11 to 16, permissions for the internet and the microphone. The details are in [native-recipes.md](native-recipes.md#build-workflow). It was never on a phone.
- **One build number for both apps,** typed when a build is started. Use **1** the first time. It no longer comes from the count of runs, which each pipeline would count differently.
- **iPhone:** the Xcode project now builds only the app people install. Target, scheme and product were still called "KucinoDemo" and the bundle id was empty. The translated texts for Filipino and Italian were not in the project, so an archive would have shown English. The store Info.plist is now written by a small Python script that Linux can check. **Xcode has still never built it.**
- **Privacy file of the iPhone app** (`PrivacyInfo.xcprivacy`) said that nothing is collected. It now names what the server keeps: hearts and cooked dishes, the random number they are kept under, and the web host's record of requests. Allergies and diet only pass through, which Apple does not count and Google does. The reason for each answer is in [store/README.md](../../store/README.md#privacy-answers).
- **GitHub workflow:** Xcode 27.2 is named, as in the owner's other apps. A new box, off by default, lets Apple check a signed iPhone app and uploads it to TestFlight, from `main` only. It can never send anything to App Review. Android stays a file to download.
- **`codemagic.yaml`, new,** in the owner's pattern: an unsigned first build, a signed IPA, a signed AAB, and a TestFlight upload as a workflow of its own. Codemagic's pages could not be opened; the keys come from the source of those pages, and each gap is marked in the file.
- **A store folder, new** ([`store`](../../store/README.md)): one file for each store text, both privacy forms with reasons, the Health apps declaration, age rating, encryption, the review rules with "Missing" where something is not there, and notes for App Review. [OWNER.md](../../store/OWNER.md) has the owner's steps in order and the risks. `store-listing.md` now only points there, and its privacy draft gave way to the public pages.
- **Not done, and in the way:** no screenshots; the live site does not carry this release or the four public pages; no real database; Android asks for the microphone without a screen before it; Apple may refuse an app that shows a website (rule 4.2); the Apple team has no free distribution certificate. No lawyer has read anything.
- **After a second reader went through it, the same day:** on GitHub the two signing steps now refuse any branch but `main`, as the upload already did, and the keys move to a protected environment, `app-stores`, that the owner makes and approves each signed run from, as in Vayad. A failed Android signature now says what to check. The iPhone build reads the kind of certificate from the certificate. The glass corner is made the way Apple's page documents. The subtitle is "Every dish, down to the gram", because many pictures are AI-made. The owner's steps say what has to come first, name two more forms (Advertising ID, Content Rights), and ask for a look at the web host, where the AI reader is a setting and not part of a build.
- **Tests:** `tests/native/check.py` (28 checks, 4 of them new: Codemagic, the build number, the IPA check and the privacy file), `tests/unit/store.test.ts` (6).

## 28 December, Settings and Me again (Claude)

The owner asked for a separate page for settings and for the person, on the pattern of their other two apps, and for an easier app overall.

- **Two pages with clear jobs.** "Me" (`#/profile`) is about the person. Settings (`#/settings`) is about the app. The round person button is now on all five tabs (Explore and Chefs had none). "Me" has one gear at its top; the "Settings" row at the end of its list is gone.
- **Settings is one list of short rows** in six groups: Food, Look, Cooking, Privacy, Help, About (`apps/mobile/settings/yours.ts`, `papers.ts`, `row.ts`). A row is 48 px or more, with a small bare mark, its name, what it is set to on the far side, and one chevron or one switch, never both. Groups are a quiet heading over one soft surface, with no lines. One column on a phone, two from 834 px, three from 1200 px, and a group is never split.
- **A field to find a setting** (`settings/find.ts`). It reads a row's name, one hidden line about what the row does, and the heading of its group. Capitals and accents do not matter. The hidden line is also what a screen reader says after the name. What was typed is gone when the page is left.
- **The way back** leads to the page Settings was opened from and to the place that was scrolled to (`apps/mobile/shell/trail.ts`).
- **Appearance** (`#/settings/look`): the three themes, light or dark or auto, the colour, a small sample that changes with them, and "Reset look". No choice was taken away. The glass was never a choice in Settings and is not one now.
- **Meat in pork dishes** is a row that opens a sheet with the same picker. **Steam** is a switch. **Voice while cooking** opens a sheet that says what the code does: reading uses a voice of the device, only the phone apps listen, on the phone, after "Talk", and how to stop it. It is not a switch, because nothing there turns a microphone on.
- **Your data** (`#/settings/data`): what is on this device and what is on Kucino's server under a random number, in a few lines. Three lines that could mislead are gone with the old Privacy part: "Your answers stay on this device until you erase them" (they travel with each plan), "No location" (the hour and the country of the time zone are sent), and "Hearts and cooked dishes are counted" (not true on the hosted copy).
- **Download a copy** (`settings/copy.ts`, `save.ts`): one JSON file with everything Kucino keeps about the person on the device and what the server returns for them, under names that can be read, with the date and the version. No new server route. The phone apps cannot save a file, so there it is shared, and failing that shown with a button to copy it. The file says what is not in it: the cookie, the server's receipts, the iCloud copy, the web host.
- **Erase my data now works without a connection** (`settings/erase.ts`, `owed.ts`, `Kitchen.leave` in `apps/mobile/data.ts`). The device is cleared at once. If the server cannot be told, a note stays (`kucino-erase`, the random number and a time) and the server is told the next time it is reached, before anything else is sent. The sheet says which of the two happened. If the server no longer knows the device, because its key ended after seven days, the sheet says that too and gives the address to write to. "Keep it" is the safe choice and has the focus.
- **Version** shows the version from `apps/native/store.json` and the commit the app was built from, for example "1.0.0 (40a6e25)", and copies it when pressed (`tools/release.ts`). A plus after the commit means files had changed since.
- **First questions:** one quiet line "Terms · Privacy" under the first question. No box to tick, nothing waits for it.
- **Links only:** `#/legal/privacy`, `#/legal/terms`, `#/legal/licences` and `#/help` are built in another piece of work. Until that is merged these four rows lead nowhere.
- **Words:** every new text is in English, Filipino and Italian in the code. The other 71 languages show them in English until someone adds them.
- **Tests:** `tests/unit/settings-find.test.ts`, `settings-copy.test.ts`, `settings-owed.test.ts`, `trail.test.ts`; `tests/e2e/settings.spec.ts`, `settings-find.spec.ts`, `your-data.spec.ts`, and changes in `profile.spec.ts`, `ask.spec.ts` and six more.

## 28 December, legal pages (Claude)

- **Kucino has a privacy policy, terms of use, a page on erasing and help.** The words are in one file, `content/legal/documents.json`, each text with a version (`2026-12-28.1`). They are short sentences, in English. **No lawyer has read them.**
- **They say what the code does**, and what is not done: no account, what stays on the device, what a plan sends and that it is not kept, what the server keeps under a random number, the cookie of 7 days, allergies and diet as sensitive information, the offline copy, the iCloud copy, the microphone, YouTube, the web host, AI. No keeping period is promised, because none is set. [docs/legal/README.md](../legal/README.md) sets each sentence against file and line.
- **Four public pages in the web build:** `/privacy`, `/terms`, `/delete-data` and `/support` (`tools/legal.ts`). Plain documents with one stylesheet, no script and no style of their own, light and dark, readable at 320 px. They do not load the app. **Not on the live site: nothing was deployed.**
- **Five pages of the app:** `#/legal/privacy`, `#/legal/terms`, `#/legal/delete`, `#/legal/licences` and `#/help` (`apps/mobile/legal`). One round arrow, no tabs. The words are fetched only when such a page opens and are kept for use without a connection. The phone apps open no mail link, so an address is words with a "Copy" button.
- **Licences:** `tools/licences.ts` lists what really ships, from the build's own record: the code packages in the browser's files, two fonts, the icon set, and notices for the Wikibooks recipes, two recipes from old cookbooks, the chef portraits, the food values and the kitchen sounds. A package nobody has described stops the build.
- **Beside a video:** "YouTube gets your internet address." (`apps/mobile/videos/player.ts`).
- **Words cannot change unseen:** a test holds the SHA-256 of each version's words. New words need a new version.
- **Not done:** Settings does not lead to these pages yet (built with the new settings pages). The interface words are in three languages, not 74. Erasing still needs a connection. There is no export file. The store forms are untouched.
- **Tests:** `tests/unit/legal.test.ts`, `tests/e2e/legal.spec.ts`. `tests/unit/locales.test.ts` fails until the 16 new interface texts are in the other 71 languages.
- **After a review, the same day.** Someone who did not write the texts read them against the code. What changed:
  - **Erasing and the copy of the data** are now told as the app with the new settings pages does them (branch `work/ux`): Me, the gear, Settings, "Your data", "Erase my data", "Erase it" or "Keep it", "Start again", and "Download a copy". Erasing clears the device at once, with or without a connection. **These sentences are not true of this branch alone.** The two branches must be merged before anything is published.
  - **Two new parts in the policy:** "How your information is protected" (HTTPS only, the cookie, the number worked out from its key, nothing loaded from other addresses, and no promise that nothing ever goes wrong) and "Links to other sites".
  - **Said more exactly:** what a week sends, the line the server writes for each change to the cooking, that opening a recipe tells the server which dish, what else the device keeps, that a typed allergy would go to the AI reader with the line, "no advertising profile", the host's country.
  - **Promises taken back:** a complaint is confirmed within 30 days as an aim. Notices are given "on this page", because the app has no notice. The terms no longer say who owns each picture and mark.
  - **Help** carries "Kucino is not a medical device…" in its first answer.
  - **The version stays `2026-12-28.1`** and the four fingerprints were replaced, because nobody had been shown the texts.
  - **The unit test now also holds:** the 7 days and the cookie's name against `apps/api/http.ts`, the 24 hours against the offline clock, that no other period is in a text, that every button named in “ ” exists in the app under that name, that "encrypted" is said once and "account" only behind "no".
  - **Small:** in a language written from the right the day and the version stay whole. On the public pages every link is 44 px to press. In the app the address of the page being read is words, not a link to itself.
  - **Left for others:** the mailboxes, the live project's settings, the rights, the iPhone privacy file and the store forms. See [docs/legal/README.md](../legal/README.md), "What remains".

## 28 December, Settings after review (Claude)

- The legal and help pages are merged in. The one conflict in code was `apps/mobile/main.ts`.
- Erasing empties the iCloud copy first and keeps a note until iCloud has answered. The sheet says at once that the device is cleared, names the 7 day limit, and says that Kucino needs a connection to open again.
- A start that can no longer tell the server of an erasing says so once, with the number and dpo@nasrinai.com.
- Behind "This did not open" the page comes by itself when the connection returns.
- "Download a copy" is announced at once and waits 4 seconds for the server.
- Allergies are all shown under the name. More than two countries read "Philippines, Italy +2".
- Very large text: the theme tiles wrap, and the link to the privacy policy and a sheet's title wrap.
- Tests: `tests/e2e/settings-values.spec.ts` is new; `your-data`, `phone`, `ask` and `settings-owed` grew.
## 28 December, Settings and Me joined, and their words checked against the code (Claude)

- Main and the "Me" page are merged in. The review section of the settings repairs is now number 50, because main took 47.
- "Me": "Show all" never gets narrower than its words, goes under the heading where the text is very large, and has the colour of things to press. The number stays with the last word of its heading. Many countries read "Philippines, Italy +2", as in Settings. While the server is asked again after a lost connection the parts say "One moment…". The line about where things are kept is one line at 390 px in Filipino and Italian too.
- A second open tab is told "Your data was erased on this device." and offers "Start again".
- The hint in the search field of Settings is "Find", which is read to its end at very large text. A screen reader still hears "Search settings".
- "Your data" no longer says "the country of your device's time zone". `placeOf()` in `apps/mobile/plan/wish.ts` knows three time zones and otherwise takes the country of the browser's language, so the line says "a country taken from your time zone or language". The two lines about a plan are one.
- The voice sheet shows a browser two lines and a phone app three: nobody reads about a button they do not have.
- Tests: `tests/e2e/profile-fits.spec.ts` is new; `settings`, `settings-values`, `your-data`, `profile` and `profile-page` changed with what the app now says.

## 28 December, 110 more recipes (Claude)

- **Nearly every dish of the menu has a recipe now:** 327 written ones in `content/menu/recipes`, and four full ones. Only Khorkhog still says "coming soon": it needs stones at 230 °C in a closed pot, and nothing found shows that this is safe in a home kitchen.
- **How they came to be:** each was written for Kucino after comparing at least two published recipes, in English, Filipino and Italian, to match the owner's pictures. A second helper who had not written them read all of them and made 321 corrections, 61 for safety and 81 for allergens.
- **What nobody has done:** cooked them, or read more of the published recipes than a search shows. 46 of the dishes have only a picture of their ingredients, so the finished dish could not be compared.
- **Diet facts** in `content/menu/diet.json` now follow the written recipes. Where halal turns on a bought sauce, the dish is not marked.
- **Chilli crab:** the seller kills and cleans the crab, so that nobody has to do it at home.
- **Tests:** `tests/unit/drafts.test.ts` names the one dish that is still to come; the other rules for written recipes hold for all of them.
- **Explore:** the dishes that got a recipe have a shelf of their own. Only Khorkhog stands under "Coming soon".
- **Fixed, an old fault:** a page is drawn a moment before the browser shows it. What the server said in between was lost, so about one visit in twelve to Home had no favourites, and could have missed saved dishes. The page now catches up when it appears. `tests/e2e/hearts.spec.ts` holds the page back on purpose to prove it.

## 28 December, three vegetarian menus and two North American dishes (Claude)

- **The Vegetarian Table has 60 dishes instead of 20.** The owner sent two more menus. 31 dishes are new, nine were already in Kucino from another menu and now stand in both.
- **Sharper pictures:** the first menu's pictures were cut from small pages (358 to 544 px). 16 dishes now have the owner's 1200 by 1600 ones. Each picture has its best part chosen by eye.
- **Missing pictures found:** Chole Bhature and Adjarian Khachapuri had only a picture of their ingredients and now have all five. Colcannon has a fifth picture again, one without ham.
- **Poutine and Tacos al Pastor** are the first two from the owner's North American book. Its other 278 recipes wait for pictures. Tacos al Pastor has four pictures: the one of the cooking has not come.
- **Written and checked by different helpers:** five wrote the 33 recipes from the owner's pages, five others read them for food safety, allergens and equal numbers in three languages. Among what they changed: too much salt in the vegetable bibimbap, a filling that would have been left over, beans soaked before use, cassava water thrown away.
- **What nobody has done:** cooked them, or checked them as a food authority.
- **Large pictures:** `tools/library.ts` packs a picture that would be above 512 KB a little tighter, because the build takes none above that.
- **The menu says how many dishes it holds** by counting them.
- **Tests:** `tests/unit/{drafts,menu}.test.ts` and `tests/e2e/table.spec.ts` follow the new numbers.

## 28 December, clearer glass, and a swipe that went back (Claude)

- **React Bits' GlassSurface was tried and is not used.** The owner asked for it. Its version of today (reactbits.dev/r/GlassSurface-TS-CSS, 251 KB of source, 49 KB to download on top of React) paints the page a second time into a canvas in every frame that moves, like the kit that made Kucino lag. On Kucino's own pages with a finger scrolling, processor seconds for the page and for drawing: Explore 5.1 and 6.1, against 0.95 and 1.44 with the page's own glass and 1.85 and 5.25 with the old kit; Home 3.6 and 3.2 against 0.56 and 0.68. One run each, with software drawing, while tests ran on the same machine; no real phone. No licence was found on its site or in the file, and none of its code is in Kucino.
- **Its look is there without its engine:** small glass catches light in a fine line at its edge, and the bar at the foot is clearer (62 % instead of 72 % of the paper). The accent of the open tab is deeper there, so by calculation it stands out from food of any darkness better than before.
- **A sideways swipe while a page still fades in no longer leads back.** Until the fade ends a finger lies on nothing of ours, and the browser took the swipe for its own way back. It happened in 4 of 32 tries of a script, and in 0 of 48 since.
- **News is told once after a lost connection,** when the answer is known, so "Me" cannot stay at "One moment…".
- Tests: a new one for the swipe. All are counted in the pull request.

## 28 December, the lag (Claude)

- Owner: "the site is lagging", "make sure kucino is super optimized for ios and android".
- **The glass kit is off for everybody.** It copied the page and drew it again in every frame that moved: about three times the page's work and five to seven times the drawing while a finger scrolls, and 300 to 500 MB more memory. The page's own frosted glass is there instead and looks nearly the same. See [ui-kit.md](../design/ui-kit.md).
- **Earlier speed checks were wrong about scrolling.** Their made-up scroll gesture never moved the page. The new ones send real touches and check that the page went somewhere.
- **The browser tests now start as everybody does,** with the page's own glass. The tests of the kit turn it on themselves.
- Not measured on a real phone.
- **The 3D view, how it was measured:** in Chromium with software drawing, a window of 440 by 956 at 3x, old and new build by turns, three times each. Seconds are processor time, not time on a clock. A real phone draws with its own chip, so only the direction carries over.
- **Turning a dish costs about 40 percent less drawing** when the phone falls behind: 28.5, 25.1 and 25.9 s before, 15.6, 15.7 and 11.8 s after, for the same swipes over a recipe. The slowest twentieth of the frames went from 750, 617 and 417 ms to 283, 283 and 217 ms. The old rule judged only frames that came close together, so the slowest phones were never noticed and drew every moving picture at full sharpness. Now it counts how long a move of the finger waits (`viewer/effort.ts`). On such a phone the dish is softer while it moves, and sharp again at rest. That was always meant to be so.
- **A dish opens with half the shaders,** 15 instead of 31 for adobo. One set draws it turning, resting and refined. Opening on a processor four times slower kept the page busy 2522, 2044 and 2174 ms before and 2213, 1596 and 1708 ms after. The longest single stop went from 512, 657 and 742 ms to 305, 213 and 212 ms, because the page may answer a finger between the steps.
- **The model is fetched while the 3D code is still loading,** not after it (`viewer/bytes.ts`). The time won on a slow connection was not measured.
- **A finger comes first:** refining the resting picture stops at once when the page is touched or scrolled. A finished picture is kept behind a sheet and is not drawn again.
- **Memory:** the graphics side holds 283 MB instead of 361 after one recipe, and 311 instead of 414 after ten dishes, since the working pictures and those of replaced materials are let go. The highest point while a dish is made is the same as before. The page's own share still grows by about 25 MB a dish, as before. The browser gives most of it back when memory is short: 574 MB went to 402.
- **Scrolling a recipe past its dish** takes about a tenth less drawing (1.67, 1.82 and 1.72 s before, 1.57, 1.60 and 1.45 s after). The page's own work did not change measurably.
- **A resting dish costs the same as before.** The vapour wakes the page less often on a screen of 120 frames a second; that could not be measured here.
- **The still picture is the same:** adobo, adobo turned, sinigang and tonkotsu ramen at 3x, and adobo in the light version, differ by at most 1 of 255 in any dot.
- **Tests:** `tests/e2e/still.spec.ts` counts and does not time: one set of shaders, no drawing after a sheet, refining waits for a finger, fewer dots while a slow phone turns a dish. All four fail on the build before. `tests/unit/effort.test.ts` holds the rule itself.

- **The phone apps open the page again by themselves** when iOS or Android took its process away for memory, which happens mostly while the app is out of sight. Before, the person saw "Recipes unavailable" and a button. A second loss within a minute still asks. Android comes back to the page it was on.
- **No white between the launch screen and the page on iPhone:** the web view, what is under it and the cover over it have the launch colour, and the web view lets it through until the first page is there.
- **iPhones below iOS 26 get no boxes for Apple's glass.** The app said "no" to each after a quarter of a second; by then every bar, sheet and field had one more scrolling layer under it.
- **120 Hz for the app's own animations on iPhone** (`CADisableMinimumFrameDurationOnPhone`). How often WebKit draws a page is not changed by it.
- Checked with `tests/native/check.py` (24, Swift against stand-in SDKs) and `tests/native/host/run.py` (13, with a renderer taken away once and twice). None of it ran on a phone or was built with Xcode. Open questions for Codex: [review-request.md](review-request.md), section 51.
- **A page is made once.** Every page asks the server again when it opens, and each of its three or four answers made the whole page anew, although they mostly said what was known. Explore was built twice on every visit, and more often on the first. The kitchen now tells pages only what is new (`apps/mobile/data.ts`). Tap on Explore from Home, processor slowed four times: the page's own code 372 ms before and 40 ms after, layout 237 and 88 ms, style 143 and 49 ms, all work of the page in the 2.5 s after the tap 2.07 s and 1.10 s.
- **The names of countries** were made by building the device's whole list of names for each one: 142 ms of the 372 on Explore, which asks for several hundred. The list is built once for a language (`origin` in `apps/mobile/detail.ts`).
- **Scrolling no longer looks up what is under the eye in every frame** (`apps/mobile/shell/place.ts`). That look is for a phone that is turned, and was the largest single piece of the page's work in a scroll. It is done once the page rests for 120 ms. Six swipes on Explore: 581 ms of work on the page's thread before, 325 ms after; on a region of the European menu 371 and 286 ms. Home did not change (399 and 397 ms).
- **Opening takes two trips to the server less.** The letters and the five parts of the app that the first file needs are named in the page itself (`rel="preload"` and `rel="modulepreload"`, `tools/build.ts`). Before, the browser learned of the letters from the styles and of the parts from the first file. Explore, a dish and a menu opened by their address ask for the list of the menu at once and no longer after the collection has come. Plan, Planner and Explore opened by their address asked the server for the saved dishes twice, and ask once. Bytes did not change: 388 KiB of code before the app opens, 116 KB of styles, 67 KB of letters (not compressed).
- **Looked at and left alone, with numbers:** pictures on cards are of the right size already (1.05 to 1.33 times what a screen with three dots to a pixel shows, 12 to 24 MB decoded for a first screen); nothing is left behind after 99 changes of page (the same nodes, listeners and memory as after 9); at rest the pages use no processor; there are at most four pieces of glass on a screen, the largest 400 by 58 px; nothing jumps (CLS 0 on ten pages).
- **Not done:** the portraits on Chefs are up to twice the size their cards need (35 MB decoded for eight; their small copies are too small for a sharp phone, a middle size would have to be made). The two dishes beside a recipe are 1280 px pictures in places of 126 and 157 px (329 KB, 13 MB decoded): that is the 3D view's file. While one page fades into the next, about a quarter of a second and longer on a slow phone, a tap goes nowhere, as in a native app; letting it through is one line of CSS, but a second tap of an impatient finger would then land on the new page.
- **Tests:** `tests/e2e/speed.spec.ts` counts, without a clock: every part the first file needs is named in the page and fetched once; a page is not made again when the server says the same; a scroll looks under the eye at most four times in two swipes and a turned phone still keeps its place; a page opened by its address asks once. The first three fail on the version before. All 330 browser tests ran once on this branch: one failed, because its click came while Home was still fading in; it waits for that now.
- **Measured** in Chromium on a shared machine with drawing in software, so only counts, bytes and processor time are given. No WebKit and no phone: that the fewer trips show as time on a phone's network, and that the scroll is smoother there, is not shown.

## 28 December, the legal pages are joined (Claude)

- **Texts and layout are one now.** The top line of the public pages is the owner's picture: the way back at the left and the name of the page in the middle. "Delete account" and "Help" went to the end.
- **The policy names the host's records** instead of saying "not yet confirmed": Vercel records addresses with city and country, the log it shows us is kept one day, and no other period is known. Read in search results, since Vercel's pages could not be opened from here.
- **In another language** the list of button names is a card like the others.
- **Tests:** legal, settings, profile and profile-page in the browser (80), all unit tests.

## 28 December, legal pages (Claude)

- **Kucino has a privacy policy, terms of use, a page on erasing and help.** The words are in one file, `content/legal/documents.json`, each text with a version (`2026-12-28.1`). They are short sentences, in English. **No lawyer has read them.**
- **They say what the code does**, and what is not done: no account, what stays on the device, what a plan sends and that it is not kept, what the server keeps under a random number, the cookie of 7 days, allergies and diet as sensitive information, the offline copy, the iCloud copy, the microphone, YouTube, the web host, AI. No keeping period is promised, because none is set. [docs/legal/README.md](../legal/README.md) sets each sentence against file and line.
- **Four public pages in the web build:** `/privacy`, `/terms`, `/delete-data` and `/support` (`tools/legal.ts`). Plain documents with one stylesheet, no script and no style of their own, light and dark, readable at 320 px. They do not load the app. **Not on the live site: nothing was deployed.**
- **Five pages of the app:** `#/legal/privacy`, `#/legal/terms`, `#/legal/delete`, `#/legal/licences` and `#/help` (`apps/mobile/legal`). One round arrow, no tabs. The words are fetched only when such a page opens and are kept for use without a connection. The phone apps open no mail link, so an address is words with a "Copy" button.
- **Licences:** `tools/licences.ts` lists what really ships, from the build's own record: the code packages in the browser's files, two fonts, the icon set, and notices for the Wikibooks recipes, two recipes from old cookbooks, the chef portraits, the food values and the kitchen sounds. A package nobody has described stops the build.
- **Beside a video:** "YouTube gets your internet address." (`apps/mobile/videos/player.ts`).
- **Words cannot change unseen:** a test holds the SHA-256 of each version's words. New words need a new version.
- **Not done:** Settings does not lead to these pages yet (built with the new settings pages). The interface words are in three languages, not 74. Erasing still needs a connection. There is no export file. The store forms are untouched.
- **Tests:** `tests/unit/legal.test.ts`, `tests/e2e/legal.spec.ts`. `tests/unit/locales.test.ts` fails until the 16 new interface texts are in the other 71 languages.
- **After a review, the same day.** Someone who did not write the texts read them against the code. What changed:
  - **Erasing and the copy of the data** are now told as the app with the new settings pages does them (branch `work/ux`): Me, the gear, Settings, "Your data", "Erase my data", "Erase it" or "Keep it", "Start again", and "Download a copy". Erasing clears the device at once, with or without a connection. **These sentences are not true of this branch alone.** The two branches must be merged before anything is published.
  - **Two new parts in the policy:** "How your information is protected" (HTTPS only, the cookie, the number worked out from its key, nothing loaded from other addresses, and no promise that nothing ever goes wrong) and "Links to other sites".
  - **Said more exactly:** what a week sends, the line the server writes for each change to the cooking, that opening a recipe tells the server which dish, what else the device keeps, that a typed allergy would go to the AI reader with the line, "no advertising profile", the host's country.
  - **Promises taken back:** a complaint is confirmed within 30 days as an aim. Notices are given "on this page", because the app has no notice. The terms no longer say who owns each picture and mark.
  - **Help** carries "Kucino is not a medical device…" in its first answer.
  - **The version stays `2026-12-28.1`** and the four fingerprints were replaced, because nobody had been shown the texts.
  - **The unit test now also holds:** the 7 days and the cookie's name against `apps/api/http.ts`, the 24 hours against the offline clock, that no other period is in a text, that every button named in “ ” exists in the app under that name, that "encrypted" is said once and "account" only behind "no".
  - **Small:** in a language written from the right the day and the version stay whole. On the public pages every link is 44 px to press. In the app the address of the page being read is words, not a link to itself.
  - **Left for others:** the mailboxes, the live project's settings, the rights, the iPhone privacy file and the store forms. See [docs/legal/README.md](../legal/README.md), "What remains".
- **After a second check, the same day.** A reader tried the texts in a browser and found thirteen faults. What changed:
  - **Said truly now:** the country sent with a plan comes from the time zone or, where Kucino does not know it, from the language. YouTube learns which video plays and that it plays in Kucino. Balanced macros are in the lists. "Me", "AI Plan", "Planner" and "Settings" each show part of the answers. Nobody is said to have written or checked the Filipino and Italian.
  - **New in the texts:** what an e-mail to Kucino brings and how long it stays. What to do when the connection breaks off while erasing (tried in a browser: the server had erased, the device had not, and erasing once more after opening again cleared it). That the app and each browser have their own data.
  - **Settings** says what the policy says: "Kept only on this device. Sent to Kucino just to make your plan, never stored there." and "Hearts and cooked dishes are also on Kucino's server, under a random number."
  - **In another language** a text starts with the buttons it names, each beside the words the app shows (`apps/mobile/legal/names.ts`).
  - **Android** says "Kucino listens only while “Talk” is on. No sound leaves your phone." and waits for "Continue" before the phone asks for the microphone (`apps/mobile/voice/told.ts`). Not tried on a phone.
  - **The iPhone privacy file** declares a user ID, other user content and product interaction. Codex confirms.
  - **Not done, and why:** the sentence on providers' equal protection and a keeping period, because nobody has the host's agreement. Apple's labels and Google's Data safety form, which are filled in the stores.
  - **The version stays `2026-12-28.1`**, four fingerprints were replaced. The two new interface texts are in all 71 catalogues, written by machine.

## 28 December, the legal pages say what the app does today, and Settings leads to them (Claude)

- **The texts were ahead of the app.** They described settings pages that are not live: a page "Your data", a button "Download a copy", "Erase it", "Keep it", "Start again", erasing without a connection, and a random number shown to the person. Every such sentence was rewritten in `content/legal/documents.json`, in the policy, the erase page, the account page and help. The terms did not change.
- **Erasing, as it is:** Me, the gear, "Erase my data", "Yes, erase it". It needs a connection. The server is told first and the device is cleared only after its answer. Without a connection nothing is erased and Kucino says "No connection. Try again." Language, looks and a few notes of the app stay.
- **A copy:** there is no button for one. The texts say so, and that a request by e-mail may fail because Kucino knows no name. No text asks for a number a person cannot see.
- **The version stays `2026-12-28.1`**, because nobody has been shown the texts. Four fingerprints are new in `tests/unit/legal.test.ts` and `docs/legal/README.md`. The test awaits no name any more, and refuses the names of the pages that are not here.
- **Settings ends with five plain links:** Privacy policy, Terms of use, Erase your data, Licences, Help (`apps/mobile/settings/papers.ts`). Words only, 44 px to press, no frame and no fill. Both stores ask for the policy inside the app.
- **Languages:** the 17 interface texts of these pages are now in all 71 catalogues, written by machine. No native speaker has read them.
- **Tests:** `tests/e2e/legal.spec.ts` walks Home, Me, Settings, each link and back, and erases for real: with a saved dish and a cooking on the server, nothing goes without a connection, and with one the device and the server are empty and the look stays.
- **Not done:** no lawyer has read the texts. Nothing was put on the live site, so the five public addresses still answer 404 there until the owner says yes to a deployment. When the cookie ended while the app was open, erasing says "No connection" although there is one; the texts say so.

## 28 December, the legal pages in the layout the owner showed (Claude)

- **The owner sent a picture of the same kind of page in their other app and said: "follow exactly the layout here".** Only its layout was taken, no word of it. The pages in the app and the public pages now share it, from top to bottom:
  - A plain top line: an arrow and "Back", and the name of the page in the middle. No round button and no glass. On the public pages it is an arrow and "Kucino", with "Delete account" and "Help" at the right.
  - A card with "Kucino by NasrinAI", the title and the day, and Kucino's own mark at its end.
  - One bar with three equal tabs: Terms, Privacy, Erase data. In the app the fill glides by `transform`, the text changes in place, and one step back leaves all three.
  - "On this page", folded shut. Open it is a card with the name of every part. A name leads to its part and takes the focus along.
  - One flat card for every part. The page makes the numbers, so the texts and their fingerprints did not change, and a screen reader is not told them.
  - The version, "Delete account" and "Back to contents" ("Back to top" on the public pages).
- **"Delete your account" and Help** have no tabs and no list. Help is one card of questions that unfold. Licences has the same top line and heading card.
- **Colours:** Kucino's own. In dark the ground is `--night`, the darkest tone, and the cards are `--paper`. In light the ground is `--soft` and the cards are white, because white on `--paper` can hardly be seen. The open tab is `--action` with white in light and `--gold` with dark words in dark, over 4.5:1 in every theme and accent.
- **Sizes:** the picture is from a phone 440 px wide. The letters are measured against it there: "Back" is 14 px and the page's name 16 px, because Kucino's letters are wider than those of the other app. A text is never under 14 px and a label never under 13 px. Tabs stay 44 px high, so on a narrower phone they look a little taller than in the picture.
- **The same in the app and on the web:** the rest of the app grows a little with the screen (17 px on a 440 px phone). These pages do not. They start from the reader's own size, 16 px unless they changed it (`--letter` in `apps/mobile/style.css`), and still grow with it. On Apple devices that size comes from Dynamic Type; that part was not tried on an iPhone.
- **On paper:** both sheets have print rules. There is all of the text, dark on white, without tabs, lists, links of the frame or buttons, and the answers of Help stand open. That last part needs a browser of 2025 or later; in an older one, open the answers first.
- **Large text:** a name that does not fit in the top line is left out whole instead of cut, since the same words are in the card below. When the tabs go under each other the fill stays inside their bar.
- **The public pages still have no script** and no style written into them. The line that they are in English moved from the top to the foot, so the heading card is the one in the picture. The three contacts stay.
- **Code:** `apps/mobile/legal/frame.ts` (top line, card, tabs), `contents.ts` (list and foot), `apps/mobile/shell/mark.ts` (the mark as numbers, for the app and the build), `tools/legal.ts`, `content/legal/pages.css`.
- **Languages:** five new texts in all 71 catalogues, written by machine. No native speaker has read them.
- **Tests:** the tabs and their one step back, the glide and its absence with reduced motion, contrast in every theme and accent, "On this page", the public pages with scripts switched off, the mirrored frame in Arabic, and nothing wider than the screen at 320, 390, 834 and 1440 with text at 100 and 200 percent.

## 28 December, Me and Settings joined with the legal pages (Claude)

- **For a person:** Settings and "Me" are two pages, each with its own way in. "Your data" is two short lines, the policy, "Download a copy" and "Erase my data". The copy is a page that opens by a tap. Erasing works without a connection and says in two sentences what happened. Find in Settings knows everyday words ("delete", "dark mode", "nuts") in every language. "Me" shows what is cooking now, and says why dishes are hidden.
- **Joined:** the legal pages, their layout and the glass kit switched off came from `claude/wonderful-newton-7jushj`. Settings keeps its own rows and leads to the policy, help, the terms and the licences. "Erase your data" is on "Your data", beside the policy.
- **Legal texts:** the privacy policy, the erase page, the account page and help say what the joined app does, as version 2026-12-28.2. The terms did not change. See [docs/legal/README.md](../legal/README.md).
- **Opening:** the making of the copy is fetched behind the first page and kept, so the code before the app opens stays under its limit (416 of 420 KiB).
- **Languages:** twelve new texts, six of them lists of everyday words for Find, in all 71 catalogues, written by machine. No native speaker has read them.
- **Not done:** nothing was tried on a phone or in WebKit. The voice sheet keeps its wording.

## 28 December, seven more vegetarian menus (Claude)

- **The Vegetarian Table has 200 dishes instead of 60.** The owner sent menus 4 to 10 of the book: 140 dishes, five pictures each, all 700 there. 127 are new to Kucino (library numbers v060 to v186, in the book's order). 13 were already in Kucino without meat and keep their recipe, their 3D and their pictures: pav bhaji, ema datshi, rømmegrøt, karjalanpiirakat, æbleskiver, Kaiserschmarrn, shopska salata, fërgesë, varenyky with cherries, šaltibarščiai, Eton mess, gulab jamun and mango sticky rice.
- **A dish of its own where Kucino's has meat or fish:** Poutine with Mushroom Gravy, Vegetarian Welsh Rarebit, Bryndzové Halušky with Smoked Tofu, Vegetable Momo, Three-Cup Mushrooms and Som Tam Jay.
- **Rømmegrøt has five pictures again.** Its fifth showed cured ham and was hidden; the new one shows the same porridge on the table without it.
- **Pictures:** 636 new ones, 1200 by 1600, made by `tools/library.ts` as before. Each has its best part chosen by eye, and the cut cards were looked at on sheets.
- **126 dishes say "Coming soon"** until their recipes are written; they show their pictures and their country. Humita en Cazuela is written, from the owner's page, doubled to four.
- **What each dish holds** (`diet.json`) is read from the book's line of ingredients only: all vegetarian, as the book means its cheeses; halal is undecided for 35 where a bought thing decides (soy sauce, stock, vinegar, vanilla, ice cream, bought sauces) and no for Three-Cup Mushrooms, which names rice wine.
- **41 countries are new to Kucino.** Their names come from the phone itself, as for the others; Kucino keeps no list of names or flags.
- **The menu page is long:** 100 rows of two cards on a phone, about 33 screens. It scrolls as before and loads each picture only when it comes near. It has no parts and no search of its own; nothing was redesigned.
- **Tests:** `tests/unit/{drafts,menu}.test.ts` and `tests/e2e/table.spec.ts` follow the new numbers. The test of dishes still to come allows the new vegetarian ones and nothing else.

## 28 December, the 126 recipes of menus 4 to 10 (Claude)

- **Every dish of The Vegetarian Table has its recipe:** 126 new ones, in English, Filipino and Italian. The ingredients, origin, drink and steps are the owner's book, doubled from two to four; water, salt, frying oil and bought parts are added and named in `unsure`. Helpers wrote them from the book and search extracts; nobody has cooked one.
- **A second reader went through all 126** against the book, the pictures and the safety list, and changed 42. The main ones: Gallo Pinto's safety note now says how dried beans are made safe; Rice and Peas says why its beans are tinned; Num Ansom Chek soaks its rice in the fridge; Luqaimat fills the pan a third with oil, not half; poha, Som Tam Jay and bisi bele bath warn about whole nuts and small children; crema and sour cream ask for one without gelatine; herbs written in millilitres are in grams; Italian ranges said "25 o 30" and now say "25-30".
- **What each dish holds:** the writers' facts are in `diet.json`. Halal is undecided for 40 of the 127 (was 35): pistachio baklava, knafeh, krompiruša (bought pastry), klepon (pandan paste) and Shwe Yin Aye (bought jelly and bread) are no longer called halal. Fifteen rows changed; `tools/allergy-facts.ts` then added sulphites to Three-Cup Mushrooms and changed no other dish.
- **A Worcestershire sauce called vegetarian** no longer counts as fish in `tools/allergy-facts.ts` (Codex's domain: section 55 of the review request).
- **Tests:** `tests/unit/drafts.test.ts` asks for a recipe for every vegetarian dish again and allows only khorkhog to be missing. 403 unit tests pass.

## 29 December, the vegetarian menu by part of the world (Claude)

- **For a person:** 200 dishes in one list were 33 screens. They now stand in eight parts, chosen by picture as in the European menu: East, Southeast, South and West Asia, Africa, Europe, the Americas, and the sweets of everywhere.
- **How:** `content/menu/menus.json` keeps the dishes in that order and says where each part ends. The names of the parts are in all 71 catalogues, from the Unicode language data (CLDR).
- **Waiting:** vakalolo, isombe, matapa and kondowole show their pictures and "coming soon". Their recipes are in `content/menu/held` until a food expert has read them: raw cassava is poisonous.
- **Tests:** every dish is in one part, each part has the picture of its own dish, and only sweets stand under sweets.

## 29 December, glass that bends and a drop that magnifies (Claude)

- **For a person:** the bar and the round buttons bend the food behind them at the edge, as on iOS 27. A finger on the tabs lifts a drop of clear glass that stands proud of the bar, magnifies the mark under it, follows, and opens the tab it is let go over. Switches have the wide iOS knob, clear while pressed.
- **How:** `apps/mobile/shell/{bend,curve,drop,spring}.ts`, all fetched behind the first page. See "The glass that bends" in [ui-kit.md](../design/ui-kit.md). React Bits' GlassSurface was the model for look, sizes and springs. No code of it is in the repository.
- **Speed:** the first version cost twice the page work of a scroll, because the map of the shape was three times as fine as it had to be and went along with every frame. Now it costs what frosted glass costs.
- **Not done:** Safari cannot bend this way and keeps frosted glass, with the drop. Measured with software drawing only, never on a phone.
- **Tests:** the shape, the springs on a slow and a fast screen, the drop with a finger, a tap and the keyboard, less motion, more contrast, and a browser that cannot bend.

## 29 December, what is stored and what is not (Claude)

- **Legal texts:** the privacy policy says it in two short lists after "In short", and help points there. Version 2026-12-28.3 of both. How Kucino works did not change. The lists for signed-in people are named in the version that opens signing in.
- **Less code before the app opens:** the part that splits a large menu by region is fetched when such a menu is opened (418 KiB, limit 420). Without it the menu is one long list.
- **Tests:** the fingerprints of both texts, all 200 vegetarian dishes counted over eight parts, and the menu without the code that splits it.

## 29 December, one warning triangle (Claude)

- **Owner:** "make this the triangle warning icon", with a picture of the round mark in the allergy notice.
- **Every allergy mark** is now the soft triangle that already stood on the cards with a warning: the notice on a dish, the list under Safety, Me, Settings and the line in the plan chat. The round one left the icon file.
- **Tests:** see the pull request.

## 28 December, six rebuilt dishes in 3D (Claude)

- **Six dishes built anew from their photographs** passed the check of a second reader, who scored each 8 of 10: galbi, tteokbokki, masala dosa, dongpo pork, pav bhaji and karimeen pollichathu. The first two replace their old models. The other four had photographs only and now stand on their page in 3D, so 46 dishes to come do. Meat, bones, rice cakes, onion and sesame are bodies of their own, not a raised picture.
- **How wet each spot is** is painted into these six by the forge, and the viewer follows it: sauce shines, bread does not (`viewer/moist.ts`). Parts the eye passes through are drawn from the lowest face up (`viewer/clear.ts`). A plate of brushed metal mirrors the lamp as a streak (`viewer/metal.ts`). Only a model that carries these marks gets them. Two of the 40 older dishes were drawn before and after, and not one dot changed.
- **Lighter files** (`tools/slim.ts`, run by `tools/plated.ts`). It takes out triangles that move a surface by less than a tenth of a millimetre, about half a dot on a phone, and is stricter with polished vessels, whose mirrored lines broke at first. Pictures become 1024 dots wide, their bumps 720. In KB, the rebuilt model before and after:

| Dish | Full | Light | Triangles, full |
| --- | --- | --- | --- |
| Galbi | 6,727 to 1,905 | 2,079 to 1,220 | 291,726 to 121,909 |
| Tteokbokki | 6,593 to 2,266 | 2,072 to 1,463 | 252,143 to 137,252 |
| Masala dosa | 3,071 to 1,576 | 1,119 to 1,051 | 131,213 to 60,359 |
| Dongpo pork | 2,582 to 1,293 | 1,080 to 955 | 112,047 to 48,613 |
| Pav bhaji | 2,205 to 1,170 | 822 to 990 | 135,266 to 71,464 |
| Karimeen pollichathu | 2,572 to 1,248 | 1,007 to 838 | 109,304 to 37,441 |

- **Heavier than what they replace.** The old galbi was 1,135 KB in full and 461 light, the old tteokbokki 1,125 and 478. The new ones are up to three times that and have about twice the triangles in full. Tteokbokki is now the heaviest dish. `content/plated` grows from 78 to 91 MB.
- **Found by looking:** the first slimmed dongpo pork had dark tears in its skin. A fine fold has corners that look down, and once the fold was flat they lit whole triangles from the wrong side. `tools/mend.ts` turns such a corner when the surface around it has grown.
- The limits of `tools/validate.ts` did not change. The light model of pav bhaji grew, because one photograph that many pieces wear now keeps its full size there too.
- **Looked at** in this version's viewer, full and light, from the front, the back, low and close, beside the pictures of the check. No dish looks worse in the end, so none stayed out.
- **What the check left open,** none of it stopped a dish:
  - Galbi: from behind, a smooth orange-brown band along the cut edge. The plate is yellower and flatter than in the photograph.
  - Tteokbokki: a raised pale ring round the yolk. The rice cakes have round ends and a dull tan surface, not slanting cuts.
  - Masala dosa: the potato is smooth and waxy, the tear a clean cut. A thin seam runs along the side, and the pattern inside the open end is mirrored.
  - Dongpo pork: one band of fat and one of meat, where the photograph has several with fibres. The skin is lighter and less wet.
  - Pav bhaji: the sides of the buns are smooth and shine like wax. The coriander is wet and lumpy, the lemons have no peel.
  - Karimeen pollichathu: tail and fins are thick and ribbed like shells. From above, dark notches in the rim beside the leaf.
- **The builder and the forge that made these six are not in this branch.** The scripts here cannot make them again. See [tools/plated/README.md](../../tools/plated/README.md).
- **Not done:** nothing was tried on a phone. The other rebuilt dishes did not pass the check and stay out.
- **Tests:** `tests/unit/moist.test.ts`, `tests/unit/slim.test.ts`, `tests/unit/mend.test.ts`, and two of the six in `tests/e2e/plated.spec.ts`.

## 29 December, how healthy a dish is (Claude)

- The owner asked for a percentage on every dish, in a red, yellow or green ring. The ring closes the line of marks on every dish card and stands beside the name on a dish's page; pressing it opens the nutrition facts with a line on what the score comes from. No ring is shown where there is no number. The words and the number say it as well as the colour. Calculations and food claims are Codex's domain: [section 56 of the review request](review-request.md) is open and nobody has reviewed this.
- The rule is the UK nutrient profiling model of 2004/2005 for 100 g as eaten, turned into 70 less 2 a point (`packages/calculation/health.ts`). Its table was confirmed from search extracts; the official PDF could not be opened. [How it works](health.md).
- `content/menu/foods.json`: 1,660 food names of the 483 menu recipes mapped to 473 foods of the USDA table, values copied by `tools/nutrition.ts`, and 498 decisions about single lines and whole dishes. `content/nutrition.json` gained water as a weight, `produce` marks and the boiled spaghetti of aglio e olio.
- Result: 314 green, 77 yellow, 79 red, 13 without a percentage and a reason for each. Of the 12 priced recipes four have one (see below). Against the owner's book the energy of a serving is within 10 % for 149 of 200 recipes and within 20 % for 184.
- The server sends it on the recipe, the card and the packed menu, and a serving from the food tables where the book gives none. `eaten` now measures a spoon of a food whose density is known.
- Checks: `npm test` 524 tests, 521 pass; the three that fail need `build/library/index.json`, which this worktree does not build, and fail the same way without this change. Typecheck clean, Biome without errors. Not run: the menu pack with pictures, a browser, the hosted build.
- Known to be rough: cooking losses are applied to a hand-picked 81 lines and dishes only; water that boils off is counted; about 60 dishes were read line by line, not all 483.
- Later the same day, the priced recipes: their decisions stand in `priced` of `content/menu/foods.json`, and a line without an amount can be weighed at a fewest and a most (`between`): the dish gets a percentage only if no point moves between the two. Aglio e olio 72, lemon gelato 54, pears 74 and tinola 68 have one; adobo, the four sinigang, kare-kare, pancit and halo-halo have none, each with its reason in [the table](health.md). The serving shown on their pages is unchanged, and so are `content/recipes` and the pins in `content/bindings.json`. `npm test`: 538 tests, 535 pass, the same three need the built library.
- Later again, a decision of the session that draws the ring: where the two ends of a priced recipe lie at most 6 percentage points apart the lower end is its percentage (`CLOSE` in `packages/calculation/health.ts`), so that an estimate never flatters. Pork sinigang 62, beef 68, chicken 68, lamb 66, kare-kare 66 and pancit 62 now have one; adobo (48 to 64) and halo-halo (three foods not in the table) still have none. Ten of the twelve have a percentage. Codex is asked to confirm the 6 in section 56. The menu's 483 recipes are untouched.
- **Tests, everything together:** 540 of 540 unit tests. In the browser 448 of 451, and the three were cards whose spoken name now ends with the score; the tests now ask for it, and their three files pass (29 of 29). New: `tests/e2e/health.spec.ts` and `tests/unit/ring.test.ts`. Not tried on a phone or in WebKit.

## 29 December, a gear for the settings (Claude)

- The owner sent a picture of a gear: six teeth and a round hole. It was drawn anew after that picture (`Settings` in `tools/icons.ts`) and takes the place of the softer wheel wherever the settings are named.
- **Tests:** looked at beside the picture and in the app, light and dark. The browser tests of the settings and of "Me" ran again.

## 29 December, the pages for signing in (Claude)

- The owner asked for a guest button, for the admin's address or "Not now", and for limited use without signing in. **Built and switched off:** the live site offers it only once the database's address, its public key and the admin's address stand in Vercel and an e-mail sender is chosen.
- **Signing in** is two short steps, the address and the code from the mail. "Continue as guest" asks once for the admin's address and has "Not now". The answer is the same for every address. A first visit to Home is asked once, after the first questions.
- **An account** shows its address, signs out, and is deleted for good after one more question. For the admin it says that everything is open and that there are no paid plans yet.
- **Guests** keep 20 hearts and plan 3 days. What they had before stays, and what they keep comes along when they sign in.
- **On every device:** hearts, the week and cooked dishes. Two devices that change the same week both keep their change. Allergies and how somebody eats stay on the device. A dish on the stove does not move.
- **Behind the first page:** the account, the settings and the erasing are fetched after it, which took 14 KiB off the opening.
- **Not done:** the legal texts for accounts (they change on the day it is switched on), Apple's and Google's own sign-in, a check against bots. No real e-mail was ever sent. Nothing was reviewed by Codex: [section 48](review-request.md).
- **Tests:** `tests/e2e/account.spec.ts` (12, with a stand-in for the database), `tests/unit/account-door.test.ts`, `tests/unit/week-sync.test.ts`.

## 29 December, three-cup chicken in 3D (Claude)

- **A new dish in 3D,** built piece by piece from the owner's picture: iron pot with its handles, eight pieces of chicken with their bones, garlic, ginger, chilli, basil and the bubbling sauce. The C++ forge was the last step.
- **Checked beside its photograph** by a separate reviewer: 8 of 10. **Inferred:** the outside and underside of the pot and the undersides of the pieces, because the picture shows them from above only. The bamboo mat, the rice and the tea are not part of the model.
- **137,176 triangles in full,** 2.7 MB; 1.6 MB for lighter phones; one still of 0.2 MB.

## 29 December, the same glass in Safari, off by default (Claude)

- **For a person:** nothing changes. Safari keeps its frosted glass. With `?glass=try` in the address it has glass that bends the food behind the bar and the round buttons, and a drop whose rim shows the page above and below the bar in fine colours. Without the word it is off again.
- **Why it is off:** it costs more than was agreed, and it has never run in a real Safari. The owner tries it on an iPhone first.
- **How:** Safari cannot bend a page as it draws it, so the strips of the page near the glass are drawn a second time, small and beforehand, and the graphics chip bends those. `apps/mobile/shell/{pane,view,watch,tiles,squares,easel,sketch,brush,behind,shrink,chip,shaders,optics,rim}.ts`, one file of 28 KB that is fetched only with the switch on. The opening grew by about 100 bytes (405 KiB, limit 420). See "Glass in Safari" in [ui-kit.md](../design/ui-kit.md).

| On Explore | Frosted | With the switch on | Agreed |
| --- | --- | --- | --- |
| Six swipes, work of the page | 0.51 to 0.56 s | 1.16 to 1.19 s, 120 % more | 25 % more, **missed** |
| A stop of a scroll, main thread | 6 to 15 ms | 19 to 60 ms | 60 ms, met |
| Longest task, processor four times slower | under 50 ms | 51 to 66 ms | 50 ms, **missed** |
| At rest | nothing | nothing | nothing, met |
| Memory of the browser | 960 MB | 1050 MB | |

- **Measured** in Chromium that called itself an iPhone, with the graphics chip done in software, on a busy machine. On a phone that falls behind the glass gives itself up.
- **On the device:** nothing is stored, so the privacy policy stays complete.
- **Tests:** Safari fetches nothing of it by default, `?glass=try` turns it on, stays in the address through tabs, dishes, regions, another language, a reload and an erasing, and is stored nowhere, and Chromium does not mind it. The arithmetic of strips, crops and gradients. With the switch on: the glass appears, lasts through a scroll and rests, the rim of the drop, a dish in 3D stays frosted, and none of it on a slow phone or with more contrast.
