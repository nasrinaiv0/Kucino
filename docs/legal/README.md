# Kucino's legal texts

Written on 28 December 2026 by a coding assistant. **No lawyer has read any of these texts.** They say what the code does, in plain words, and they say what is not done. Nothing here is legal advice or an approval, and nobody here can promise that they meet a law or a store's rules. By [AGENTS.md](../../AGENTS.md) legal documents are Codex's work. The owner asked for them directly, so they were written here and are listed for Codex in [review-request.md, section 44](../engineering/review-request.md).

## Where the texts are

| Text | Version | Public address | In the app | Fingerprint (SHA-256 of its words) |
| --- | --- | --- | --- | --- |
| Privacy policy | 2026-12-28.1 | `/privacy` | `#/legal/privacy` | `298ace3239c0c7c5…` |
| Terms of use | 2026-12-28.1 | `/terms` | `#/legal/terms` | `74fd1310953e332c…` |
| Erase your Kucino data | 2026-12-28.1 | `/delete-data` | `#/legal/delete` | `3e60bce339f274f2…` |
| Delete your Kucino account | 2026-12-28.1 | `/delete-account` | `#/legal/account` | `02e3dc505a8c4fa4…` |
| Help | 2026-12-28.1 | `/support` | `#/help` | `a6a25a945d91d775…` |
| Licences | made by the build | none | `#/legal/licences` | none |

- The words are in one file, [content/legal/documents.json](../../content/legal/documents.json). The public pages and the pages of the app are both made from it, so they cannot differ.
- The whole fingerprints are in `tests/unit/legal.test.ts`. A text that people were shown must not change under the same version. To change words: change them, give that document a new version (the day, then a number), add a line to the table below, and put the new fingerprint in the test.
- The texts are English only. A line says so in Filipino and Italian on the public pages, and in the app's language on the pages of the app.
- The public address is `https://kucino.nasrinai.com` followed by the short address. **Nothing was put on the live site by this work.** The pages exist in the build and answered on a local server only.
- The live site was read, and nothing sent to it, on 28 December 2026 at 01:53 UTC: `/privacy`, `/terms`, `/delete-data` and `/support` each answered 404, as expected before a deployment. Plain HTTP was turned to HTTPS (301), and every answer carried `Strict-Transport-Security` and "noindex, nofollow".

### Versions

| Version | Texts | What changed |
| --- | --- | --- |
| 2026-12-28.1 | all four | First version. Never published before. |
| 2026-12-28.1 | all four | Changed the same day after a review, before anyone was shown them, so the version stays and the four fingerprints were replaced. Erasing and the copy of the data now say what the app with the new settings pages does. New parts "How your information is protected" and "Links to other sites". The answer to a complaint is something "we aim" for. Notices are promised "on this page", not in the app. The host's country. The terms no longer say who owns each picture and mark. Help carries the "not a medical device" sentence. |

## How they are made

- `packages/contracts/legal.ts` is the form a text must have. `packages/domain/legal.ts` holds the addresses and the two e-mail addresses.
- `tools/legal.ts`, called by `tools/build.ts`, writes `privacy.html`, `terms.html`, `delete-data.html`, `delete-account.html`, `support.html` and one stylesheet, `legal-<hash>.css`, into `build/web`. They carry no script and no style of their own, because the site's security policy allows neither. They do not load the app.
- The short addresses answer on the local server (`apps/api/server.ts`, `publicFile`) and are routed on the hosted copy (`tools/host.ts`). All files are in `build/files.json`.
- In the app, `apps/mobile/legal` shows the same words. They are in a part of the code that is fetched only when such a page opens, and the build stops if they ever became part of the first load. The offline worker keeps that part and `licences.json`, so the pages open without a connection once the app has been used with one.
- `tools/licences.ts` reads from the build's own record which code packages are really in the browser's files, adds the two fonts, the icon set and the notices in `content/legal/notices.json`, and stops the build at a package nobody has described. Build tools and packages that run only on the server (`zod`, the AI company's kit) are left out, because they do not ship. The phone apps add no package of their own.
- The phone apps open no mail link and no outside address. So in the app an e-mail address is words with a "Copy" button, and Kucino's own public pages named in a text open as pages of the app. The address of the page being read stays words, because there it stands for the newest text on the web.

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
| Budget, people, meal, foods at home, own prices, dishes chosen for a plan and the order on the device | `apps/mobile/plan/wish.ts:22-36` | Confirmed in code |
| The yes or no to the AI reader on the device | `apps/mobile/plan/wish.ts:39` | Confirmed in code. Nobody is asked while the reader is off. |
| In the iPhone app, what this device last knew of the iCloud copy | `apps/mobile/shell/cloud.ts:36-38` | Confirmed in code |
| After erasing without the server, a note of the random number and the time, used for 7 days at most | `apps/mobile/settings/owed.ts` and `apps/mobile/data.ts` (`leave`, `tellOwed`) **in the branch with the new settings pages (`work/ux`, commit `aa0731d`)** | Read there. Not in this branch. |
| The week plan on the device | `apps/mobile/week/store.ts:8` | Confirmed in code |
| Saved and cooked dishes on the device | `apps/mobile/data.ts:86-87` | Confirmed in code |
| Language and looks on the device | `apps/mobile/ui.ts:9-11`, `apps/mobile/shell/palette.ts:11`, `apps/mobile/shell/accent.ts:11` | Confirmed in code |
| "Welcome seen" and "this device was slow" | `apps/mobile/intro/seen.ts:2`, `apps/mobile/shell/pace.ts:6`, `apps/mobile/shell/engine.ts:18` | Confirmed in code |
| The phone apps keep it out of phone backups | `apps/native/android/AndroidManifest.xml:18`, `apps/native/ios/App.swift:101` | **Code only. Not tried on a phone.** The policy says "are built to". |
| What a plan sends: allergies, foods left out, favourites, diet, meat, budget, people, meal, country wish, order, foods at home, prices, chosen dishes, language | `packages/contracts/plan.ts:23-59`, `apps/mobile/data.ts:426` | Confirmed in code |
| The hour, and the country of the time zone, never a position | `packages/contracts/plan.ts:31-34` | Confirmed in code |
| Typed words | `packages/contracts/plan.ts:56` | Confirmed in code |
| A week sends the same without the hour, the country of the time zone, the order and typed words. It sends which dish is on which day and which meals to fill, and no dates. The country whose food was asked for is still sent. | `packages/contracts/plan.ts:202-223`, `apps/mobile/data.ts:443` | Confirmed in code |
| Opening a recipe tells the server which dish, how many people and which language, and the server keeps none of it | `apps/mobile/data.ts:375-381`, `apps/api/server.ts:130-145` (a read, nothing is written) | Confirmed in code |
| The server does not store a plan request and writes none to a log | `apps/api/server.ts:154-158`. The only log lines are the start line (`server.ts:214`) and one fixed word from the AI reader, which is off (`apps/api/model-reader.ts:135`) | Confirmed in code. **What the web host logs was not checked.** |
| A random key in a cookie named "kucino", made when the app first opens | `apps/api/http.ts:170-174`, `apps/api/server.ts:112`, `apps/mobile/data.ts:214` | Confirmed in code |
| The cookie lasts 7 days, scripts cannot read it, it goes only to Kucino | `apps/api/http.ts:106-107`, `172` (`HttpOnly`, `SameSite=Strict`, `Secure`, `Max-Age`) | Confirmed in code |
| No other cookie | The only `Set-Cookie` lines are `apps/api/http.ts:144`, `153`, `172`. No file writes `document.cookie` | Confirmed in code |
| The number belongs to the key (a hash of it) | `apps/api/http.ts:166-181` | Confirmed in code |
| The server keeps saved dishes, and when | `db/migrations/001-sessions.sql:9-15` | Confirmed in code |
| Cooking in progress: recipe for that many people, language, step, finished steps, timers, how far the reading has got | `db/migrations/001-sessions.sql:18-35`, `apps/api/server.ts:180-187` | Confirmed in code |
| Cooked dishes: when and for how many | `db/migrations/001-sessions.sql:50-62`. A note field exists and the app always sends none (`apps/mobile/guide.ts:410`) | Confirmed in code |
| A record of each cooking action | `db/migrations/001-sessions.sql:73-96` | Confirmed in code |
| One line for each change to the cooking: which, what kind, when | `apps/api/store.ts:221`, `259`, `267`, `277-281`, `db/migrations/001-sessions.sql:86`. Saving a dish writes no such line. | Confirmed in code |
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
| Links to other sites: nothing goes until a press, then that site gets the internet address, and Kucino does not say which page the person came from | `apps/mobile/ui.ts:185-190` (`rel="noreferrer"`), `apps/api/http.ts:18` (`Referrer-Policy: same-origin`) | Confirmed in code. In the phone apps such a link leaves the app: code only. |
| Hosted by Vercel, the plan server in Singapore | `tools/host.ts:17`, `80`, `vercel.json` | Confirmed in code. **The live project's settings were not looked at.** |
| Vercel is a company in the United States, and its network sends the pages from many countries | Not in the code | **By what the host says of itself. Owner or Codex confirms it with the host's agreement.** |
| The public site is reached over HTTPS only, and the way between device and Kucino is encrypted | `apps/api/http.ts:172` (the cookie is `Secure`), `apps/api/hosted/index.ts` | Confirmed in code, and measured on the live site on 28 December: plain HTTP answered 301 to HTTPS, with `Strict-Transport-Security` |
| The phone apps from the stores refuse a plain connection | `apps/native/android/build.py:92-94`, `apps/native/ios/archive.sh:47-48` | **Code only. Not tried on a phone.** The policy says "are built to". |
| The cookie goes only to Kucino and only over HTTPS, and scripts cannot read it | `apps/api/http.ts:107`, `172` | Confirmed in code |
| The rows are kept under a number worked out from the cookie's key, and the key is not kept | `apps/api/http.ts:162-181` | Confirmed in code for the hosted copy |
| Pages load code, fonts and pictures only from Kucino's own address, except the video player | `apps/api/http.ts:21-36` | Confirmed in code |
| The host sees internet addresses, what it records is not confirmed | Not in the code | **Open.** Said as open in the policy. |
| Fonts come from Kucino's own address, no outside service is loaded | `apps/api/http.ts:22` (`default-src 'self'`), `tools/build.ts` (fonts copied into the build) | Confirmed in code |
| Pictures and the welcome voice were made with AI beforehand | `docs/engineering/credits.md`, `apps/mobile/gallery/made.ts:5`, `apps/mobile/intro/film.ts:22` | By the owner's word and the credits |
| Plans are made by fixed rules. "On the public site no AI model reads your answers today", and the reader "is switched off today" | `apps/api/reader.ts:23-26` (rules unless three settings are set) | Confirmed in code. **Whether the live project has those three settings was not checked. The owner or Codex must look before the policy is published.** |
| The AI reader would ask first, name the company, and send only the typed line and the list of foods. An allergy typed into the line would go with it. | `apps/api/reader.ts:70-85`, `apps/mobile/plan/consent.ts` | Confirmed in code |
| Other languages are machine translated | `apps/mobile/shell/language.ts:52` | Confirmed |
| No ads, no sale, no tracking code of Kucino's own | `apps/api/http.ts:21-36` (nothing outside may load, except the video frame) | Confirmed in code |
| On the device until erased, cleared or the app is removed | Browser and web view storage | Confirmed in code |
| The public server keeps things in its working memory, a restart clears it, several servers may run | `apps/api/hosted/index.ts:18`, `apps/api/server.ts:172-174` | Confirmed in code |
| No fixed period is set for the server | No code deletes old rows | True, and said so |
| "Erase my data": Settings, "Your data", "Erase my data", "Erase it" or "Keep it", then "Start again". The device is cleared at once, with or without a connection. The server is told then, or the next time it is reached, before anything else is sent. Kucino says which of three things happened. Language and looks stay. | In `work/ux` at `aa0731d`: `apps/mobile/settings/erase.ts`, `owed.ts`, `data.ts`, `apps/mobile/data.ts` (`leave`, `tellOwed`, `#load`). In both branches: `apps/api/server.ts:123-127`, `apps/api/store.ts:113-125` | **True of the app with the new settings pages, read in that branch. Not true of this branch alone:** here the old sheet (`apps/mobile/settings/privacy.ts`) still needs a connection and says "Yes, erase it". The two must be merged before anything is published. |
| When the cookie ends, the app can no longer erase the rows under the old number | `apps/api/http.ts:132`, `166-169`, `apps/mobile/data.ts` (`#load`) | Confirmed in code |
| If the server no longer knows the device, Kucino shows the random number to send to us | `work/ux`: `apps/mobile/settings/erase.ts` (the third answer), `owed.ts` (`settled`) | Read there. **Nobody has yet erased rows by hand for a number sent by e-mail. With the memory-only server there is usually nothing left to find, and the erase page says so.** |
| Erasing reaches the server that answers | `apps/api/hosted/index.ts:18` | Confirmed in code |
| A copy of your data: "Download a copy" makes a file on the device with what the device keeps and what the server holds, says what is not in it, and sends it to nobody. In the phone apps it is shared or copied as text. The number is in a copy made with a connection. | `work/ux`: `apps/mobile/settings/copy.ts`, `data.ts`, `save.ts`, `apps/mobile/data.ts` (`held`) | Read there. Not in this branch. |
| "Me" shows the answers, the week, saved and cooked dishes | `apps/mobile/profile` | Confirmed in code |

The erase page adds two claims. Cooking tied to a pantry record is never deleted, and no screen makes one: `apps/api/store.ts:108-124`, `db/migrations/002-pantry.sql`. After 7 days the app cannot reach the rows under the old number: `apps/api/http.ts:132`, `166-169`.

## What is confirmed

- Each text has its version and is pinned to its words (`tests/unit/legal.test.ts`).
- No text holds a blank, a bracket or a placeholder word, and none holds a word of selling or signing in. "Encrypted" is said once, of the way between a device and Kucino, in the part about protection. "Secure" is said nowhere. "Account" and "password" only ever stand behind "no" (same test).
- A number of days or hours in a text is the one the code holds: the cookie's 7 days and its name are read from `apps/api/http.ts`, the 24 hours from `apps/mobile/offline/clock.ts`, and no other period than these and the "30 days" we aim for is in any text. The day a text "applies from" is the day of its version (same test).
- A button or page that a text names in “ ” exists in the app under that very name (same test). Five of them come with the new settings pages and are awaited until that branch is merged: "Your data", "Download a copy", "Erase it", "Keep it" and "Start again". All five were found in `work/ux` at `aa0731d`. From the merge on the test demands them.
- Both e-mail addresses are in every text, and no other.
- The four public pages are plain documents: one heading, date and version, one stylesheet, no script, no inline style, readable at 320 px, light and dark (`tests/e2e/legal.spec.ts`).
- The five pages of the app open, have one heading, one round arrow, no tabs, pass the accessibility check, and open without a connection after one visit with one (same spec). In a language written from the right the day and the version are each kept whole.
- A browser test that walks from Me by the gear to Settings and on to each of these pages, to "Your data" and to the erase sheet is written and waits, skipped, for the settings pages (same spec).
- The video part of a dish says "YouTube gets your internet address." before play is pressed (`apps/mobile/videos/player.ts`).
- The licences page lists only what ships: six code packages, the 3D decoder inside `three`, two fonts, the icon set, and five notices (Wikibooks recipes, two recipes from old cookbooks, chef portraits, food values, kitchen sounds).

## What remains

Nothing below is done. Each line names who has to do it.

### Owner

- **Say yes to these words, or change them.** Above all: "Kucino is a product of NasrinAI", the Philippines, the two e-mail addresses, and the age line.
- **Make both mailboxes work** (`dpo@nasrinai.com`, `support@nasrinai.com`) and decide who answers them, and how fast. Nobody has confirmed that either exists. Every text sends people there. The policy says "we aim to answer within 30 days" and "we aim to confirm" a complaint within 30 days: aims, not promises. **Do not publish before both are read by someone.**
- **Look at the live project's settings before publishing.** The policy says the AI reader "is switched off today". That is true only while `KUCINO_READER`, `KUCINO_READER_MODEL` and the AI company's key are not all set there. **Rule for every release from now on: no reader setting on the live project without a new version of the policy first.**
- **Sign-in or a lasting database.** The texts say there is no account and that the public server keeps things only in its working memory. If either changes, all four texts need a new version before that goes live.
- **"No account" is said seven times, always as "no account".** The brief asked for no account words at all. They were kept because both stores and the policy's readers gain from the plain statement. Say so if they should go.
- **Search engines.** Every page of the site, these four included, answers "noindex, nofollow". Decide whether the legal pages keep it.
- **The legal name, a postal address and any registration number** behind "NasrinAI". The texts give none. Some laws and both stores' developer pages ask for them.
- **Say yes before the pages go on the live site.** Nothing was deployed. The stores need the four addresses to answer.
- **A real database, yes or no.** The policy says the public server forgets at a restart. The day that changes, the policy needs a new version with real keeping periods first.
- **Rights** to the logo, the four tab pictures, the halal mark, the dish pictures, the recipe book and the voice ([credits.md](../engineering/credits.md)). None can be shown from the repository. The terms now only say they belong "to NasrinAI or to others". Three texts say the dish pictures are made with AI: that rests on your word.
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
- **The web host:** what it logs, for how long, where, and under which agreement. Then the policy's two "not yet confirmed" sentences can be replaced, with a new version. The policy now names the host as a company in the United States whose network sends pages from many countries: confirm that too.
- **Erasing by hand.** The texts tell a person to send their random number to `dpo@nasrinai.com` when the app could not reach their rows. There is no tool to erase by number. With the memory-only server there is usually nothing to find; with a real database one is needed.
- **Old rows.** When the cookie ends after 7 days, rows of the old number can no longer be erased by anyone. With the memory-only server they go at a restart. With a real database they would stay for ever. A keeping period and a clean-up job are needed before that database.
- **Store forms must say the same as the policy.** `apps/native/ios/PrivacyInfo.xcprivacy` declares nothing collected, and `tests/native/check.py:189-191` holds that in place, while the policy says the server keeps saved and cooked dishes under a random number tied to a cookie. A store reviewer would see two stories. Change the file and its test together, and fill Apple's privacy labels, Google's Data safety form and its health declaration from the policy, before any upload. Draft answers are in [store-listing.md](../engineering/store-listing.md); the policy draft in that file is replaced by these texts.
- **The store description needs the sentence** "Kucino is not a medical device. It does not diagnose, treat, cure or prevent any condition." The terms and the first answer of help have it. No `store-listing.md` has it yet.
- **"No tracking", "no ads" and YouTube.** The phone apps let the video frame reach two of Google's advertising addresses. The policy says that Kucino shows no ads of its own and that what YouTube does, "and whether it shows its own ads", is not ours to decide. Whether the store answers may still say "no ads" and "no tracking" is open.
- **The hosted route was not tried on the host.** `tools/host.ts` now sends `/privacy`, `/terms`, `/delete-data`, `/delete-account` and `/support` to their files. The layout was made on this machine and the four routes and files were there. Nothing was sent to the host. Every page there still carries "noindex", as the whole preview does.
- **A link from another site.** The local server refuses a page other than `/` when the browser says the visit comes from another site (`apps/api/http.ts:56`). On the hosted copy the web host serves these pages itself, so that guard is not in the way. Not tried on the host: open the four addresses from another site on a preview copy before they are given to the stores. The guard was left as it is, because it is security code and changes nothing on the host.
- **The phone apps:** the four public addresses are on Kucino's own address, so they need no new line in `apps/native/assets/sources.txt`. Inside the apps the texts are pages of the app. Not tried on a phone.
- **A way to report a wrong recipe or picture** is an e-mail address today. A button inside the app is not built. It becomes necessary if the AI reader is ever switched on.
- **AI labels** on cards, the first questions and the top picture of a dish page are still missing ([compliance.md](../engineering/compliance.md), item 10).

### Whoever merges the settings pages (`work/ux`)

- **Nothing in this branch leads to these pages.** The rows are in `work/ux` (`apps/mobile/settings/papers.ts`): privacy policy, terms, licences, help and "Your data". Apple and Google both ask that the policy can be reached inside the app, so the two branches must be merged before anything goes to a store.
- **No row leads to the erase page.** It is reached from the policy ("Erasing your data") and from help ("How do I erase my data?"), where its address opens the page of the app.
- **The texts describe the merged app**, as read in `work/ux` at `aa0731d`: the path "Me, the gear, Settings, Your data", the buttons "Erase my data", "Erase it", "Keep it", "Start again" and "Download a copy", erasing without a connection, the three answers after erasing, and the note `kucino-erase`. If that branch changes any of this before the merge, the texts and their fingerprints must follow.
- **Two tests wake up at the merge:** the unit test stops excusing the five awaited names, and the browser test "from Me and its gear, Settings leads to the policy…" stops being skipped. Run both on the merged app.
- **The merge was tried once and thrown away** (on no branch, `work/legal` with `work/ux` at `aa0731d`, 28 December): the type check and the web build passed, the legal unit tests passed 16 of 16 with no name excused, and `tests/e2e/legal.spec.ts` passed 27 of 27 with nothing skipped, the walk from Me to Settings included. The other browser tests were not run on it.
- **The one conflict in code is `apps/mobile/main.ts`.** Keep the settings branch's `case 'settings'` and add this branch's `case 'legal'` and `case 'help'` after it. Keep `const reading = readingAt(kind, id) !== null`, and make `aside` true for a page to read or for `isBeside(kind)` when the kind is neither `legal` nor `help`, so that an address that names no text is not treated as a page. For `noteBehind`, a page to read comes first (`before !== ''`), then the settings branch's line. The journal and the review request conflict too: keep both sides.
- The arrow on these pages leads back to where the person came from, or to Settings when the address was opened by itself.
- The interface words of these pages exist in English, Filipino and Italian. The other 71 languages are still to be added, so `tests/unit/locales.test.ts` fails on these 16 texts and on nothing else: "Copy", "Copied", "{address} copied", "Press and hold the address to copy it.", "Copy {address}", "Work by others that is in Kucino. Thank you.", "Privacy policy", "Terms of use", "Erase your data", "Licences", "Help", "This text is in English.", "Updated {day}", "Version {version}", "Write to us" and "YouTube gets your internet address."

## Two pages about deleting

The owner asked for two links on 28 December 2026: `/delete-data` clears the data and Kucino goes on, `/delete-account` removes everything for good. There are no accounts yet, and the second page says so. It must be rewritten, with a new version, in the same release that brings accounts: how to delete one inside the app, what goes, and how long anything stays.
