# Kucino's legal texts

Written on 28 December 2026 by a coding assistant. **No lawyer has read any of these texts.** They say what the code does, in plain words, and they say what is not done. Nothing here is legal advice or an approval, and nobody here can promise that they meet a law or a store's rules. By [AGENTS.md](../../AGENTS.md) legal documents are Codex's work. The owner asked for them directly, so they were written here and are listed for Codex in [review-request.md, section 44](../engineering/review-request.md).

## Where the texts are

| Text | Version | Public address | In the app | Fingerprint (SHA-256 of its words) |
| --- | --- | --- | --- | --- |
| Privacy policy | 2026-12-28.1 | `/privacy` | `#/legal/privacy` | `fe64522055a0f483…` |
| Terms of use | 2026-12-28.1 | `/terms` | `#/legal/terms` | `9647363102060cc3…` |
| Erase your Kucino data | 2026-12-28.1 | `/delete-data` | `#/legal/delete` | `0967b985edf15197…` |
| Help | 2026-12-28.1 | `/support` | `#/help` | `65f741ec8120fdec…` |
| Licences | made by the build | none | `#/legal/licences` | none |

- The words are in one file, [content/legal/documents.json](../../content/legal/documents.json). The public pages and the pages of the app are both made from it, so they cannot differ.
- The whole fingerprints are in `tests/unit/legal.test.ts`. A text that people were shown must not change under the same version. To change words: change them, give that document a new version (the day, then a number), add a line to the table below, and put the new fingerprint in the test.
- The texts are English only. A line says so in Filipino and Italian on the public pages, and in the app's language on the pages of the app.
- The public address is `https://kucino.nasrinai.com` followed by the short address. **Nothing was put on the live site by this work.** The pages exist in the build and answered on a local server only.

### Versions

| Version | Texts | What changed |
| --- | --- | --- |
| 2026-12-28.1 | all four | First version. Never published before. |

## How they are made

- `packages/contracts/legal.ts` is the form a text must have. `packages/domain/legal.ts` holds the addresses and the two e-mail addresses.
- `tools/legal.ts`, called by `tools/build.ts`, writes `privacy.html`, `terms.html`, `delete-data.html`, `support.html` and one stylesheet, `legal-<hash>.css`, into `build/web`. They carry no script and no style of their own, because the site's security policy allows neither. They do not load the app.
- The short addresses answer on the local server (`apps/api/server.ts`, `publicFile`) and are routed on the hosted copy (`tools/host.ts`). All files are in `build/files.json`.
- In the app, `apps/mobile/legal` shows the same words. They are in a part of the code that is fetched only when such a page opens, and the build stops if they ever became part of the first load. The offline worker keeps that part and `licences.json`, so the pages open without a connection once the app has been used with one.
- `tools/licences.ts` reads from the build's own record which code packages are really in the browser's files, adds the two fonts, the icon set and the notices in `content/legal/notices.json`, and stops the build at a package nobody has described. Build tools and packages that run only on the server (`zod`, the AI company's kit) are left out, because they do not ship. The phone apps add no package of their own.
- The phone apps open no mail link and no outside address. So in the app an e-mail address is words with a "Copy" button, and Kucino's own public pages named in a text open as pages of the app.

## Every claim of the privacy policy, against the code

Read on 28 December 2026 in this branch. "Code only" means it was read in the file and not tried on a phone or on the live site.

| The policy says | Seen in | State |
| --- | --- | --- |
| No account, no name, e-mail or phone number asked | `apps/api/server.ts:109-121` (a profile is opened with an empty request), `apps/api/http.ts:109` | Confirmed in code |
| No camera, location, contacts or photos | `apps/api/http.ts:19` (the page's permissions), `apps/native/android/AndroidManifest.xml:5-7` (internet and microphone only) | Confirmed in code |
| No notifications | No file asks for the permission (searched for `UNUserNotification`, `POST_NOTIFICATIONS`, `Notification.requestPermission` and `PushManager`) | Confirmed in code |
| Allergies, foods left out, favourites on the device | `apps/mobile/plan/wish.ts:37` | Confirmed in code |
| How you eat and countries on the device | `apps/mobile/diet/choice.ts:8` | Confirmed in code |
| Chosen meat on the device | `apps/mobile/meats/choice.ts:5` | Confirmed in code |
| Budget, people, meal, foods at home, own prices on the device | `apps/mobile/plan/wish.ts:36` | Confirmed in code |
| The week plan on the device | `apps/mobile/week/store.ts:8` | Confirmed in code |
| Saved and cooked dishes on the device | `apps/mobile/data.ts:86-87` | Confirmed in code |
| Language and looks on the device | `apps/mobile/ui.ts:9-11`, `apps/mobile/shell/palette.ts:11`, `apps/mobile/shell/accent.ts:11` | Confirmed in code |
| "Welcome seen" and "this device was slow" | `apps/mobile/intro/seen.ts:2`, `apps/mobile/shell/pace.ts:6`, `apps/mobile/shell/engine.ts:18` | Confirmed in code |
| The phone apps keep it out of phone backups | `apps/native/android/AndroidManifest.xml:18`, `apps/native/ios/App.swift:101` | **Code only. Not tried on a phone.** The policy says "are built to". |
| What a plan sends: allergies, foods left out, favourites, diet, meat, budget, people, meal, country wish, order, foods at home, prices, chosen dishes, language | `packages/contracts/plan.ts:23-59`, `apps/mobile/data.ts:426` | Confirmed in code |
| The hour, and the country of the time zone, never a position | `packages/contracts/plan.ts:31-34` | Confirmed in code |
| Typed words | `packages/contracts/plan.ts:56` | Confirmed in code |
| A week sends the same without hour, country and typed words, and no dates | `packages/contracts/plan.ts:202-223`, `apps/mobile/data.ts:443` | Confirmed in code |
| The server does not store a plan request and writes none to a log | `apps/api/server.ts:154-158`. The only log lines are the start line (`server.ts:214`) and one fixed word from the AI reader, which is off (`apps/api/model-reader.ts:135`) | Confirmed in code. **What the web host logs was not checked.** |
| A random key in a cookie named "kucino", made when the app first opens | `apps/api/http.ts:170-174`, `apps/api/server.ts:112`, `apps/mobile/data.ts:214` | Confirmed in code |
| The cookie lasts 7 days, scripts cannot read it, it goes only to Kucino | `apps/api/http.ts:106-107`, `172` (`HttpOnly`, `SameSite=Strict`, `Secure`, `Max-Age`) | Confirmed in code |
| No other cookie | The only `Set-Cookie` lines are `apps/api/http.ts:144`, `153`, `172`. No file writes `document.cookie` | Confirmed in code |
| The number belongs to the key (a hash of it) | `apps/api/http.ts:166-181` | Confirmed in code |
| The server keeps saved dishes, and when | `db/migrations/001-sessions.sql:9-15` | Confirmed in code |
| Cooking in progress: recipe for that many people, language, step, finished steps, timers, how far the reading has got | `db/migrations/001-sessions.sql:18-35`, `apps/api/server.ts:180-187` | Confirmed in code |
| Cooked dishes: when and for how many | `db/migrations/001-sessions.sql:50-62`. A note field exists and the app always sends none (`apps/mobile/guide.ts:410`) | Confirmed in code |
| A record of each cooking action | `db/migrations/001-sessions.sql:73-96` | Confirmed in code |
| After the cookie ends, a new number, and the device sends its saved dishes again | `apps/api/http.ts:132`, `apps/mobile/data.ts:325-338` | Confirmed in code |
| The server's own code does not read or store the internet address | No file under `apps/api` reads the remote address or a forwarding header. The request limit counts everyone together (`apps/api/server.ts:71-75`) | Confirmed in code |
| Counting saved and cooked dishes is off on the public site | `apps/api/server.ts:160-161` | Confirmed in code |
| Allergies and diet are optional | `apps/mobile/diet/steps.ts:65` ("Skip") and `86-89` ("No allergies") | Confirmed in code |
| An answer is changed on "Me" | `apps/mobile/profile/answers.ts:14-45` | Confirmed in code |
| Offline copy: dish list, saved, opened recipes, last plan and week, cooking in progress | `apps/mobile/offline/vault.ts:19`, `apps/mobile/offline/` | Confirmed in code |
| The copy is scrambled with a key beside it | `apps/mobile/offline/vault.ts:59-66` | Confirmed in code. The policy does not call this protection. |
| Usable for 24 hours, not deleted then | `apps/mobile/offline/clock.ts:3`, `17-24`. No code removes the copy when the time is up | Confirmed in code |
| iCloud: saved dishes, language, light or dark, theme, colour, nothing else | `apps/native/ios/CloudOrder.swift:4`, `apps/mobile/shell/cloud.ts:18-25` | **Code only. Not tried on a phone.** |
| Only in a build made with iCloud | `apps/native/ios/archive.sh:61` | Code only |
| Erasing empties the saved list in iCloud, looks stay | `apps/mobile/shell/cloud.ts:222-229` | Code only |
| Only the phone apps listen, after "Talk", and the phone asks first | `apps/mobile/voice/controls.ts:42`, `apps/native/android/Voice.java:256-259`, `apps/native/ios/Info.plist:60` | **Code only. Not tried on a phone.** |
| Speech is understood on the phone, and not offered where it cannot be | `apps/native/ios/Voice.swift:226`, `283`, `apps/native/android/Voice.java:301` | **Code only. Not tried on a phone.** |
| The website never listens | `apps/api/http.ts:19` (`microphone=()`) | Confirmed in code |
| Reading aloud uses a voice on the device | `apps/mobile/voice/driver.ts:101-106` | Confirmed in code for browsers. Phones: code only |
| A video plays in YouTube's player, nothing is asked of it before play | `apps/mobile/videos/videos.ts:32`, `apps/mobile/videos/player.ts`, `tests/e2e/experience.spec.ts:219` | Confirmed by a browser test |
| The "privacy-enhanced" player | `apps/mobile/videos/videos.ts:32` (`youtube-nocookie.com`), `apps/api/http.ts:27` | Confirmed in code |
| After play, YouTube may keep its own information and load Google's advertising services | `apps/native/ios/Network.json:55`, `apps/native/android/Navigation.java:18` (two advertising addresses are let through inside the video frame) | The policy says "may". **What YouTube really does was not measured.** |
| Hosted by Vercel, the plan server in Singapore | `tools/host.ts:17`, `80`, `vercel.json` | Confirmed in code. **The live project's settings were not looked at.** |
| The host sees internet addresses, what it records is not confirmed | Not in the code | **Open.** Said as open in the policy. |
| Fonts come from Kucino's own address, no outside service is loaded | `apps/api/http.ts:22` (`default-src 'self'`), `tools/build.ts` (fonts copied into the build) | Confirmed in code |
| Pictures and the welcome voice were made with AI beforehand | `docs/engineering/credits.md`, `apps/mobile/gallery/made.ts:5`, `apps/mobile/intro/film.ts:22` | By the owner's word and the credits |
| Plans are made by fixed rules, no AI model reads the answers | `apps/api/reader.ts:23-26` (rules unless three settings are set) | Confirmed in code. **Whether the live site has those settings was not checked.** |
| The AI reader would ask first, name the company, and send only the typed line and the list of foods | `apps/api/reader.ts:70-85`, `apps/mobile/plan/consent.ts` | Confirmed in code |
| Other languages are machine translated | `apps/mobile/shell/language.ts:52` | Confirmed |
| No ads, no sale, no tracking code of Kucino's own | `apps/api/http.ts:21-36` (nothing outside may load, except the video frame) | Confirmed in code |
| On the device until erased, cleared or the app is removed | Browser and web view storage | Confirmed in code |
| The public server keeps things in its working memory, a restart clears it, several servers may run | `apps/api/hosted/index.ts:18`, `apps/api/server.ts:172-174` | Confirmed in code |
| No fixed period is set for the server | No code deletes old rows | True, and said so |
| "Erase my data" erases device and server, needs a connection, language and looks stay | `apps/mobile/settings/privacy.ts:21-39`, `apps/mobile/data.ts:368-374`, `apps/api/server.ts:123-127`, `apps/api/store.ts:113-125` | Confirmed in code. The path "Settings, Your data" is the new settings page, built in another branch. |
| Erasing reaches the server that answers | `apps/api/hosted/index.ts:18` | Confirmed in code |
| A copy of your data: "Me" shows it, and we usually cannot tell which rows are yours | `apps/mobile/profile`, `apps/api/http.ts:166-181` | True. **There is no export file.** |

The erase page adds two claims. Cooking tied to a pantry record is never deleted, and no screen makes one: `apps/api/store.ts:108-124`, `db/migrations/002-pantry.sql`. After 7 days nobody can reach the old rows from the app: `apps/api/http.ts:132`, `166-169`.

## What is confirmed

- Each text has its version and is pinned to its words (`tests/unit/legal.test.ts`).
- No text holds a blank, a bracket or a placeholder word, and none holds a word of selling, signing in or "encrypted" and "secure" promises (same test).
- Both e-mail addresses are in every text, and no other.
- The four public pages are plain documents: one heading, date and version, one stylesheet, no script, no inline style, readable at 320 px, light and dark (`tests/e2e/legal.spec.ts`).
- The five pages of the app open, have one heading, one round arrow, no tabs, pass the accessibility check, and open without a connection after one visit with one (same spec).
- The video part of a dish says "YouTube gets your internet address." before play is pressed (`apps/mobile/videos/player.ts`).
- The licences page lists only what ships: six code packages, the 3D decoder inside `three`, two fonts, the icon set, and five notices (Wikibooks recipes, two recipes from old cookbooks, chef portraits, food values, kitchen sounds).

## What remains

Nothing below is done. Each line names who has to do it.

### Owner

- **Say yes to these words, or change them.** Above all: "Kucino is a product of NasrinAI", the Philippines, the two e-mail addresses, and the age line.
- **Make both mailboxes work** (`dpo@nasrinai.com`, `support@nasrinai.com`) and decide who answers them, and how fast. The policy says "we aim to answer within 30 days".
- **The legal name, a postal address and any registration number** behind "NasrinAI". The texts give none. Some laws and both stores' developer pages ask for them.
- **Say yes before the pages go on the live site.** Nothing was deployed. The stores need the four addresses to answer.
- **A real database, yes or no.** The policy says the public server forgets at a restart. The day that changes, the policy needs a new version with real keeping periods first.
- **Rights** to the logo, the four tab pictures, the halal mark, the dish pictures, the recipe book and the voice ([credits.md](../engineering/credits.md)). The terms say they belong to NasrinAI "or to those who license them to us".
- **The age.** The texts say adults, with a parent under 18, not directed to children under 13. The store age answers must agree.

### Lawyer

- **Read all four texts.** Nobody qualified has.
- **Allergies and diet.** The policy treats choosing an answer as permission. Is a separate, explicit "yes" needed (European Union, Philippines)? If so the first questions need one more step.
- **Governing law, place of disputes and limits of liability.** The terms say honestly that these are not set.
- **Philippine registration with the National Privacy Commission**, and whether a data protection officer must be named.
- **European Union and United Kingdom:** a representative, the legal ground for sending data to Singapore, and the agreements with the web host.
- **"Rights where you live".** The list is a summary taken from the owner's other app and was not checked against each law.
- **The 30 days** promised for answers and complaints.
- **The chefs' names and faces**, and whether "not affiliated" is enough.
- **Consumer law** for a free app: is the responsibility section enough where it will be offered?

### Codex (legal, store and release are its domain)

- **Check every row of the table above**, and try the "code only" rows on real phones: backup, iCloud, microphone, speech.
- **The web host:** what it logs, for how long, where, and under which agreement. Then the policy's two "not yet confirmed" sentences can be replaced, with a new version.
- **Erasing still needs a connection.** Offline, nothing is erased, on the device either (`apps/mobile/data.ts:369`). The texts say so. It should be fixed ([compliance.md](../engineering/compliance.md), item 9).
- **Old rows.** When the cookie ends after 7 days, rows of the old number can no longer be erased by anyone. With the memory-only server they go at a restart. With a real database they would stay for ever. A keeping period and a clean-up job are needed before that database.
- **No export.** "A copy of your data" points to "Me". A file to download does not exist.
- **Store forms must say the same as the policy:** Apple's privacy labels and `PrivacyInfo.xcprivacy` (it declares nothing today, while the server keeps saved and cooked dishes), Google's Data safety form and its health declaration. Draft answers are in [store-listing.md](../engineering/store-listing.md); the policy draft in that file is replaced by these texts.
- **"No tracking" and YouTube.** The phone apps let the video frame reach two of Google's advertising addresses. The policy says what YouTube may do. Whether the store answers may still say "no tracking" is open.
- **The hosted route was not tried on the host.** `tools/host.ts` now sends `/privacy`, `/terms`, `/delete-data` and `/support` to their files. The layout was made on this machine and the four routes and files were there. Nothing was sent to the host. Every page there still carries "noindex", as the whole preview does.
- **A link from another site.** The local server refuses a page other than `/` when the browser says the visit comes from another site (`apps/api/http.ts:56`). On the hosted copy the web host serves these pages itself, so that guard is not in the way. Not tried on the host.
- **The phone apps:** the four public addresses are on Kucino's own address, so they need no new line in `apps/native/assets/sources.txt`. Inside the apps the texts are pages of the app. Not tried on a phone.
- **A way to report a wrong recipe or picture** is an e-mail address today. A button inside the app is not built. It becomes necessary if the AI reader is ever switched on.
- **AI labels** on cards, the first questions and the top picture of a dish page are still missing ([compliance.md](../engineering/compliance.md), item 10).

### Whoever builds Settings

- Rows to `#/legal/privacy`, `#/legal/terms`, `#/legal/delete`, `#/legal/licences` and `#/help`. `readingName` in `apps/mobile/legal/page.ts` gives each its name in the app's language. The arrow on these pages leads back to where the person came from, or to Settings when the address was opened by itself.
- The erase page says "Settings, then Your data, then Erase my data". The settings page must offer exactly that path.
- The interface words of these pages exist in English, Filipino and Italian. The other 71 languages are still to be added, so `tests/unit/locales.test.ts` fails on these 16 texts and on nothing else: "Copy", "Copied", "{address} copied", "Press and hold the address to copy it.", "Copy {address}", "Work by others that is in Kucino. Thank you.", "Privacy policy", "Terms of use", "Erase your data", "Licences", "Help", "This text is in English.", "Updated {day}", "Version {version}", "Write to us" and "YouTube gets your internet address."
